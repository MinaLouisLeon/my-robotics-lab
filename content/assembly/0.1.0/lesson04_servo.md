# Lesson 4 · Servo 🦾

## 🎯 Goal
Add the **SG90 servo** that turns the sonar, powered from the body 5 V with its own 470 µF capacitor.

## 🧰 Parts
| Part | Where |
|---|---|
| SG90 servo | on the mat (on the robot: under the sonar) |
| 470 µF capacitor | breadboard 2, across the body 5 V and GND rails (**+ leg on the + rail**) |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Servo power** | A servo pulls up to 0.7 A when it starts to move. It takes power from the body 5 V rail, never from the Mega's 5V pin. |
| **470 µF near the servo** | Holds the rail steady while the servo starts, so the sensors on the same rail don't see a dip. |
| `Serial.parseInt()` | Reads a number typed in the Serial Monitor, like `45`. |

## 🧩 Step by step
<!-- sketch:mega_servo -->

## ▶ Try it
Press **Run**. The servo sweeps 0 → 180 → 0 once, then stops at 90. Type an angle (0–180) in the Mega's Serial Monitor and press Send: the arm goes there and the Mega prints `-> 45`.

**Pass (real robot):** a smooth sweep, no buzzing at rest, and at 90 the sonar looks straight ahead. If it doesn't, loosen the horn screw and fit the horn again at 90.

## 🔍 If it fails
- **The servo doesn't move:** check the orange wire on D31 and the red wire on the body 5 V rail.
- **The Mega restarts when the servo moves:** the servo is on the Mega's 5V pin instead of the body 5 V rail.

## 🌟 What you learned
- Motors get their own supply, with a capacitor close by.
- The Servo library: one pin, one angle.
