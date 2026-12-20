# Lesson 9 · Motors (wheels lifted) 🛞

## 🎯 Goal
Add the **two MX1508 motor drivers** and the **four TT motors**, and check that each wheel turns the right way.

**Lift the wheels off the table** before you switch the battery on: put the robot on a box.

## 🧰 Parts
| Part | Where |
|---|---|
| 2 MX1508 motor drivers | breadboard 1, row A: #1 in columns 10–15, #2 in columns 20–25 |
| 4 TT motors | on the mat: front-left and rear-left on #1, front-right and rear-right on #2 |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Motor driver** | A Mega pin gives 20 mA; a motor wants 200 mA or more. The MX1508 switches the battery's power to the motor on the Mega's command. |
| **Speed + direction** | Each motor has 2 pins: **PWM** (D4, D6, D8, D12) sets the speed, **DIR** (D22, D24, D26, D28) the direction. |
| **6 V limit** | TT motors are 3–6 V motors and the battery gives up to 8.4 V. The sketch reads the battery and caps the power near 6 V. |
| **VBAT, not 5 V** | The drivers take power straight from the battery rail, next to the 470 µF capacitor. |

## 🧩 Step by step
<!-- sketch:mega_motors -->

## ▶ Try it
Press **Run**. The Mega reads the battery and prints the power limit. In the Mega's Serial Monitor type a command and press Send:
- `1`…`4` picks a motor, then `f` turns it forward 1 s and `b` backward 1 s.
- `a` runs all four: forward, backward, spin left, spin right.
- `s` stops.

Watch the wheels on the bench turn.

**Pass (real robot):** every motor turns, and forward = the way the robot would drive forward.

## 🔍 If it fails
- **It says too low or switched off:** the battery switch is off or the pack is empty. The sketch won't run the motors below 5 V.
- **A wheel turns the wrong way:** swap that motor's two wires on its MX1508.
- **A motor doesn't turn:** check its PWM and DIR wires, and the driver's + and − on the VBAT rails.

## 🌟 What you learned
- A driver lets a small pin control a big motor.
- PWM sets the speed, a second pin the direction.
