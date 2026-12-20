// Lesson 9 · Two jobs at once
const int LED_PIN = 13;
const int BUZZER_PIN = 4;
const int TRIG_PIN = 7, ECHO_PIN = 8;

unsigned long lastBlink = 0;      // millis() values always go in unsigned long
unsigned long lastBeep = 0;
bool ledOn = false;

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

void setup() {
  pinMode(LED_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
}

void loop() {
  unsigned long now = millis();   // milliseconds since the Uno started

  // job 1: blink the LED every 500 ms
  if (now - lastBlink >= 500) {
    lastBlink = now;
    ledOn = !ledOn;
    digitalWrite(LED_PIN, ledOn);
  }

  // job 2: beep faster when something is closer (a parking sensor)
  int cm = distanceCm();
  if (cm > 0 && cm < 60) {
    unsigned long gap = cm * 10;  // 10 cm → a beep every 100 ms, 50 cm → every 500 ms
    if (now - lastBeep >= gap) {
      lastBeep = now;
      tone(BUZZER_PIN, 1000, 40);
    }
  }
}
