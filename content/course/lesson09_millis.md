# Lesson 9 · Two jobs at once ⏱️

## 🎯 Goal
Blink an LED **and** beep like a car's parking sensor at the same time, without `delay()`.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **D13 / GND** | LED **SIG / GND** | job 1: blink |
| **D4 / GND** | buzzer **SIG / GND** | job 2: beep |
| **5V / D7 / D8 / GND** | HC-SR04 **VCC / TRIG / ECHO / GND** | how close? |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| `delay(500)` | The program **stops** for 500 ms: nothing else can happen. |
| `millis()` | Milliseconds since the Uno started. It keeps counting while your program runs. |
| `unsigned long` | A big, never-negative whole number: the only safe type for `millis()` values. |
| `if (now - last >= 500) { last = now; … }` | "Every 500 ms", **without** stopping the loop. |

## 🧩 Step by step

<!-- sketch:lesson09_millis -->
```cpp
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
```
<!-- /sketch -->

- `loop()` now runs thousands of times a second. Each job checks the clock: "is it my time yet?"
- Job 2's gap is the distance × 10 ms: closer means faster beeps.
- `distanceCm()` can wait up to 30 ms for an echo. That is short enough not to disturb a 500 ms blink.

## ▶ Try it
The LED blinks steadily. Move your hand towards the sensor: the beeps get faster, and the LED keeps blinking at the same speed.

## 🔍 Read the error
Make `lastBlink` an `int` instead of `unsigned long`. **No error and no warning!** But after about 33 seconds, `millis()` is too big for an `int`, and the LED starts flickering wildly. Always store `millis()` in `unsigned long`.

## 🏆 Challenges
1. ⭐ Add job 3: print `millis() / 1000` (seconds) on the Serial Monitor once per second.
2. ⭐⭐ Blink faster when something is close.
3. ⭐⭐⭐ Rewrite lesson 1's blink **and** lesson 3's button toggle in one sketch, without `delay()` for the blink.

## 🌟 What you learned
- Why `delay()` blocks everything.
- The `millis()` pattern for timed jobs.
- Several jobs can share one `loop()`.
