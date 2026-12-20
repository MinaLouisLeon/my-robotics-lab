# Lesson 5 · Sonar 🦇

## 🎯 Goal
Add the **HC-SR04 sonar**, the robot's eyes for distance, and read how far your hand is.

## 🧰 Parts
| Part | Where |
|---|---|
| HC-SR04 sonar | on the mat (on the robot: on the servo, looking forward) |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Echo** | The sonar sends a click of sound you can't hear. **TRIG** starts it, **ECHO** stays HIGH until the click comes back. |
| `pulseIn()` | Measures how long a pin stays HIGH, in microseconds. |
| **58 µs per cm** | Sound goes there and back: 58 µs of echo is 1 cm away. |
| **ECHO on A10** | Only A8–A14 can wake the Mega the moment the echo ends, so the robot's firmware never waits for it. |

## 🧩 Step by step
<!-- sketch:mega_sonar -->

## ▶ Try it
Press **Run**. Move the **Hand (sonar)** slider: the Mega prints the distance 5 times a second, like `40 cm`. Slide it all the way to the end (*nothing*, past 4 m): it prints `no echo`.

**Pass (real robot):** a hand at 10 cm reads 9–11 cm, a wall at 50 cm reads 47–53 cm.

## 🔍 If it fails
- **It always says no echo:** check the ECHO wire on A10 and VCC on the body 5 V rail.
- **Jumping numbers:** soft things (a jumper, a cushion) swallow sound. Test with a book or a wall.

## 🌟 What you learned
- Distance is time: the sonar times its own echo.
- `pulseIn()` measures a pulse in microseconds.
