# Lesson 6 · Line board 🛤️

## 🎯 Goal
Add the **line board** under the robot's nose, and see its three sensors tell white from black.

## 🧰 Parts
| Part | Where |
|---|---|
| LTI line board (3 sensors) | on the mat (on the robot: under the front, looking down) |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Reflected light** | Each sensor shines infrared down. White paper sends it back (low reading), black tape swallows it (high reading). |
| `analogRead()` | Reads a voltage as a number 0–1023. |
| **Threshold** | The middle between your white and black readings. Above it = black. |

## 🧩 Step by step
<!-- sketch:mega_line -->

## ▶ Try it
Press **Run**. The Mega prints `L:… M:… R:…` about 7 times a second. Click **L**, **M** or **R** next to *Line board over black* to put black tape under that sensor: its number jumps up.

**Pass (real robot):** over white paper all three read low; over black tape (or lifted in the air) they read high. Move black tape left → right under the robot: L, then M, then R go high in that order. **Write down the white and black values** of each sensor: the firmware uses the middle.

## 🔍 If it fails
- **All three always read high:** the board has no power (VCC, GND) or it is too far from the floor.
- **The order is R, M, L:** the L and R wires are swapped. ELEGOO's own cable is wired end-to-end reversed: read the order from the shield-side plug.

## 🌟 What you learned
- An analog pin reads a number, not just HIGH or LOW.
- One threshold turns numbers into "line" / "no line".
