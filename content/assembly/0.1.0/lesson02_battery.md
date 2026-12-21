# Lesson 2 · Battery level 🪫

## 🎯 Goal
Let the Mega read the battery's voltage, with two resistors that bring 8.4 V down to a safe 2.7 V on **A15**.

## 🧰 Parts
| Part | Where |
|---|---|
| 10 kΩ resistor (brown, black, orange) | breadboard 1: from the VBAT rail to column 55 |
| 4.7 kΩ resistor (yellow, violet, red) | breadboard 1: from column 55 to the GND rail |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Voltage divider** | Two resistors in a row between VBAT and GND. The middle sits at a fixed share of VBAT: 4.7 / (10 + 4.7) = 0.32, so 8.4 V → 2.7 V. |
| **Why divide** | An analog pin takes at most 5 V. The battery gives up to 8.4 V, so it never goes straight to a pin. |
| `analogRead(A15)` | 0 … 1023 for 0 … 5 V. The sketch turns it back into the battery's volts: × 5000 / 1023 × 14700 / 4700. |

## 🧩 Step by step
<!-- sketch:mega_battery -->

## ▶ Try it
Press **Run**. Every second the Serial Monitor prints `Battery: 7.80 V  OK`.
- Move the **Battery** slider: the reading follows. Below 6.4 V it says `(LOW: charge the pack)`.
- Turn the power switch off (the battery pack stays on): `(no battery: switch off or divider not wired)`.

**Pass (real robot):** the printed voltage is within 0.15 V of a meter across VBAT and GND. If it is a little off, measure the Mega's 5V pin and put that value in `VREF_MV`.

## 🔍 If it fails
- **Always 0.00 V:** the A15 wire is not in column 55, or the 10 kΩ does not reach the VBAT rail.
- **Far too high:** the two resistors are swapped (4.7 kΩ on top).

## 🌟 What you learned
- A divider makes a big voltage small enough to measure.
- The sketch undoes the divider with the same two resistor values.
