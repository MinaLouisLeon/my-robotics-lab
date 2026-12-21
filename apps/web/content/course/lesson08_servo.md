# Lesson 8 · Move a servo 🦾

## 🎯 Goal
Use a **library** to control a servo motor, and point it at any angle with the knob.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **GND** | servo **brown** wire | minus |
| **5V** | servo **red** wire | power |
| **D10** | servo **orange** wire | the signal: which angle |
| **5V / A0 / GND** | potentiometer **VCC / OUT / GND** | the knob, like lesson 4 |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| **Servo** | A motor with a built-in controller: you ask for an **angle** (0–180°), it goes there and holds it. |
| `#include <Servo.h>` | Use a **library**: ready-made code someone else wrote and tested. |
| `Servo arm;` | Make an **object** called `arm` of the type `Servo`. |
| `arm.attach(10)` / `arm.write(90)` | Call the object's functions with a dot: "arm, attach to pin 10", "arm, go to 90°". |

## 🧩 Step by step

<!-- sketch:lesson08_servo -->
```cpp
// Lesson 8 · Move a servo
#include <Servo.h>                // the Servo library comes with the Arduino software

const int SERVO_PIN = 10;         // the servo's orange signal wire goes to D10
const int KNOB_PIN = A0;

Servo arm;                        // an object: everything about our servo lives in "arm"

void setup() {
  arm.attach(SERVO_PIN);          // arm, your signal is on D10
  Serial.begin(9600);

  arm.write(0);                   // wave hello: 0° → 180° → 90°
  delay(500);
  arm.write(180);
  delay(500);
  arm.write(90);
  delay(500);
}

void loop() {
  int raw = analogRead(KNOB_PIN);
  int angle = map(raw, 0, 1023, 0, 180);   // knob 0 … 1023 → angle 0 … 180°
  arm.write(angle);
  Serial.println(angle);
  delay(15);                      // give the servo time to get there
}
```
<!-- /sketch -->

## ▶ Try it
The servo waves 0° → 180° → 90° when it starts. Then it follows the knob: turn the knob, and the arm turns the same way.

## 🔍 Read the error
Remove `#include <Servo.h>` → **"'Servo' does not name a type; did you mean 'Serial'?"** and then **"'arm' was not declared in this scope"**. Without the library, C++ does not know what a `Servo` is, so every line that uses `arm` fails too. Fix the **first** error.

## 🏆 Challenges
1. ⭐ Make the wave slower: 0° → 180° in steps of 10° with a `for` loop.
2. ⭐⭐ A **gauge**: the servo shows the distance from lesson 7 (close = 0°, 50 cm = 180°).
3. ⭐⭐⭐ Add a second `Servo` object on D9. Then try dimming an LED on D9 or D10 with `analogWrite`: why does it no longer work while a servo is attached? (Hint: the Servo library borrows the Uno's **Timer 1**.)

## 🌟 What you learned
- Libraries add new types and functions.
- Objects bundle data and functions: `arm.write(…)`.
- Servos go to an angle and hold it.
