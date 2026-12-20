# Lesson 11 · Project: servo radar 📡

## 🎯 Goal
Build a radar that **sleeps**, **scans** left and right, and raises an **alarm** when something comes close, organised as a **state machine** with `enum` and `switch`.

## 🔌 Wiring
Everything from the standard bench except the LEDs:

| From (Uno) | To |
|---|---|
| **5V / GND / D2** | button **VCC / GND / OUT** |
| **D4 / GND** | buzzer **SIG / GND** |
| **5V / D7 / D8 / GND** | HC-SR04 **VCC / TRIG / ECHO / GND** (mount it on the servo arm) |
| **GND / 5V / D10** | servo **brown / red / orange** |
| **GND / 5V / A5 / A4** | OLED **GND / VCC / SCL / SDA** |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| `enum Mode { SLEEP, SCAN, ALARM };` | Your own type with named values: the radar's **states**. |
| `Mode mode = SLEEP;` | A variable that remembers the **current** state. |
| `switch (mode) { case SCAN: … break; }` | Run only the code of the current state. |
| **transition** | `mode = ALARM;`: moving to another state when something happens. |
| `case ALARM: { … }` | A case that makes its own variables needs `{ }`. |

## 🧩 Plan first
Draw the states before you code them:

```
          button                       something < 30 cm
SLEEP ─────────────▶ SCAN ─────────────────────────────▶ ALARM
  ▲                   ▲  │                                 │
  │      button       │  └──────── gone for 2 s ◀──────────┘
  └───────────────────┴──────────────────────── button (any state)
```

## 🧩 Step by step

<!-- sketch:lesson11_radar -->
```cpp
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
```
<!-- /sketch -->

- **Everything from the course:** debounced button (3), `map` / `constrain` (4), functions (5–7), distance (7), `Servo` (8), `millis()` (9), screen (10).
- **SCAN** moves 3° every 30 ms with `millis()`, never `delay()`, so the button always answers.
- **ALARM** keeps the servo still (pointing at the intruder), beeps every 200 ms and goes back to SCAN after 2 s with nothing there.

## ▶ Try it
1. The screen says **SLEEP**. Press the button: **SCAN**, and the servo sweeps.
2. Put your hand in front of the sensor: **ALARM!**, beeps, and the angle and distance on the screen.
3. Take your hand away: after 2 s it scans again. Press the button any time to sleep.

## 🔍 Read the error
Remove the `break;` at the end of `case SCAN`. With warnings on: **"this statement may fall through"**. It compiles, but after SCAN the code **falls through** into ALARM's code: a classic bug. Every `case` ends with `break;`.

## 🏆 Challenges
1. ⭐ Change the alarm distance and the sweep speed.
2. ⭐⭐ Add a **COUNT** on the screen: how many alarms since waking up.
3. ⭐⭐⭐ Add a fourth state, **LOCKED**: after 3 alarms, the radar stops and beeps a melody (lesson 6) until the button is pressed.

## 🌟 What you learned
- State machines make complex behaviour clear: draw them first.
- `enum` + `switch` in C++.
- Combining sensors, outputs, timing and a screen in one program.

🎉 **Well done: you finished the Arduino Uno course!**
