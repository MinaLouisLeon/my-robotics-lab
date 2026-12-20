// Lesson 11 · Project: servo radar
#include <Servo.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const int BUTTON_PIN = 2, BUZZER_PIN = 4, TRIG_PIN = 7, ECHO_PIN = 8, SERVO_PIN = 10;
const int ALARM_CM = 30;          // closer than this: alarm

enum Mode { SLEEP, SCAN, ALARM }; // the radar's three states
Mode mode = SLEEP;

Servo radar;
Adafruit_SSD1306 screen(128, 64, &Wire, -1);

int angle = 90;                   // where the radar points
int step = 3;                     // degrees per move: + = one way, - = the other
unsigned long lastMove = 0;
unsigned long lastBeep = 0;
unsigned long clearSince = 0;     // last time the intruder was still there
int lastButton = LOW;

// distance in cm; 0 means "no echo" (nothing in range)
int distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);
  return us / 58;
}

// true only at the moment of a press (lesson 3)
bool buttonPressed() {
  int button = digitalRead(BUTTON_PIN);
  bool pressed = (button == HIGH && lastButton == LOW);
  if (button != lastButton) {
    delay(50);                    // debounce
  }
  lastButton = button;
  return pressed;
}

// the state's name in big letters; angle and distance when we have one
void show(const char* title, int cm) {
  screen.clearDisplay();
  screen.setTextSize(2);
  screen.setCursor(0, 0);
  screen.print(title);
  if (cm > 0) {
    screen.setTextSize(1);
    screen.setCursor(0, 30);
    screen.print(F("angle    "));
    screen.print(angle);
    screen.setCursor(0, 45);
    screen.print(F("distance "));
    screen.print(cm);
    screen.print(F(" cm"));
  }
  screen.display();
}

void setup() {
  pinMode(BUTTON_PIN, INPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  radar.attach(SERVO_PIN);
  radar.write(angle);
  Serial.begin(9600);

  if (!screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("Screen not found: check SDA -> A4 and SCL -> A5"));
    while (true) { }
  }
  screen.setTextColor(SSD1306_WHITE);
  show("SLEEP", 0);
}

void loop() {
  unsigned long now = millis();

  // in every state, the button wakes the radar up or puts it to sleep
  if (buttonPressed()) {
    if (mode == SLEEP) {
      mode = SCAN;
      show("SCAN", 0);
    } else {
      mode = SLEEP;
      show("SLEEP", 0);
    }
  }

  switch (mode) {
    case SLEEP:                   // wait for the button
      break;

    case SCAN:                    // sweep left and right, one small step every 30 ms
      if (now - lastMove >= 30) {
        lastMove = now;
        angle = angle + step;
        if (angle >= 180 || angle <= 0) {
          angle = constrain(angle, 0, 180);
          step = -step;           // reached the end: turn around
        }
        radar.write(angle);

        int cm = distanceCm();
        if (cm > 0 && cm < ALARM_CM) {
          mode = ALARM;           // transition: something is close
          clearSince = now;
          show("ALARM!", cm);
        }
      }
      break;

    case ALARM: {                 // stay pointed at it, beep, and show where it is
      int cm = distanceCm();
      if (cm > 0 && cm < ALARM_CM) {
        clearSince = now;         // still there
      }
      if (now - lastBeep >= 200) {
        lastBeep = now;
        tone(BUZZER_PIN, 1500, 80);
        show("ALARM!", cm);
      }
      if (now - clearSince > 2000) {
        mode = SCAN;              // transition: gone for 2 seconds
        show("SCAN", 0);
      }
      break;
    }
  }
}
