# Lesson 16 · Body ↔ screen link 🔗

## 🎯 Goal
Join the body (Mega) to the screen (Uno) with **three wires**, and prove that the Mega can restart the screen and talk to it at 500000 baud.

## 🧰 Parts
| Part | Where |
|---|---|
| 3 jumper wires | into the Uno's D0, D1 and RESET sockets, through the gap under the shield |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Serial2** | The Mega has four UARTs. Serial2 (TX2 D16, RX2 D17) is the screen's. The Uno uses its only one, D0/D1. |
| **D0 and uploads** | The Uno's USB uses D0/D1 too. **Unplug the D0 wire to upload to the Uno**, then plug it back. |
| **Reset wire** | D40 pulls the Uno's RESET low for a moment: the screen restarts and says `SCREEN BOOT`. The robot uses this to update the screen's firmware. |
| **500000 baud** | Twice the brain link's speed: pictures go to the screen fast. |

## 🧩 Step by step
1. Upload `link_screen_uno` to the Uno (D0 wire out, then back in).
2. Upload `link_screen_mega` to the Mega and open its Serial Monitor.

<!-- sketch:link_screen_uno -->

<!-- sketch:link_screen_mega -->

## ▶ Try it
Press **Run**. The Mega resets the Uno through D40, waits for `SCREEN BOOT` and `SCREEN READY`, then sends 1000 packets of 32 bytes and checks every echo. The Uno's screen counts the bytes. Type `x` and Send to test only the reset wire.

**Pass (real robot):** SCREEN BOOT seen, 1000 packets, 0 errors. **This confirms the screen link speed, 500000.**

## 🔍 If it fails
- **No SCREEN BOOT:** a wiring fault, not speed. Check D40 → Uno RESET, Uno D1 → D17, and GND.
- **Errors:** set the speed to **250000** in both sketches, test again and tell us.
- **The Uno won't take an upload:** the D0 wire is still in.

## 🌟 What you learned
- One board can restart another.
- A board's USB and its UART can share pins: unplug one to use the other.
