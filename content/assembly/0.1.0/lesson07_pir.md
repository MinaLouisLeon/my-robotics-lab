# Lesson 7 · Motion sensor (PIR) 👋

## 🎯 Goal
Add the **HC-SR501 PIR**, which sees warm things move, like a hand or a cat.

## 🧰 Parts
| Part | Where |
|---|---|
| HC-SR501 PIR | on the mat (on the robot: on top, looking forward) |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **PIR** | *Passive infrared*: it doesn't send anything, it feels the heat of moving bodies. |
| **3.3 V output** | OUT goes to 3.3 V on movement. The Mega reads that as HIGH (above 3 V); `analogRead` shows about 675. |
| **Settling** | After power-on the PIR needs about 1 minute to learn the room. Keep still meanwhile. |
| **Changes only** | The sketch prints only when the output changes, not on every loop. |

## 🧩 Step by step
<!-- sketch:mega_pir -->

## ▶ Try it
Press **Run**, then click **Still** next to *PIR*: it changes to *Waving a hand* and the Mega prints `MOTION   (analog 675)`. Click it again to stop: a few seconds later it prints `quiet`.

**Pass (real robot):** wait 1 minute after power-on, keep still, then wave a hand: `MOTION` when you move, `quiet` a few seconds after you stop.

Before you start, set the PIR: jumper on **H** (repeat trigger), time knob at minimum, sensitivity knob in the middle.

## 🔍 If it fails
- **Never MOTION:** measure OUT with the meter while you move. About 3.3 V is right; if the analog value stays below 600, tell us.
- **MOTION all the time:** wait the full minute, and keep it away from heaters and sunny windows.

## 🌟 What you learned
- Some sensors give 3.3 V, and the Mega still reads it as HIGH.
- Print on a change, not on every loop.
