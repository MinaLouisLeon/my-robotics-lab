# Lesson 15 · Brain ↔ body link 🔗

## 🎯 Goal
Join the brain to the body with the module's **4-wire cable**, and prove that 1000 packets go there and back without one error.

## 🧰 Parts
| Part | Where |
|---|---|
| 1 kΩ resistor (brown, black, red) | breadboard 2, columns 58 → 61 (row C) |
| 2 kΩ resistor (red, black, red) | breadboard 2, column 61 → the top − rail |
| The module's 4-wire cable | 1 RX · 2 TX · 3 GND · 4 VCC 5 V |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **UART** | Two wires, one each way: TX (talk) of one board goes to RX (listen) of the other. Both sides agree on the speed. |
| **250000 baud** | 250 000 bits a second: about 25 000 bytes. The robot's link runs at this speed. |
| **3.3 V vs 5 V** | The Mega talks in 5 V, the ESP32-S3's pins take only 3.3 V. The **1 kΩ / 2 kΩ divider** turns 5 V into 3.3 V. The other way, 3.3 V is already a HIGH for the Mega. |
| **Echo test** | The module sends back every byte. The Mega compares: any difference is an error, a missing answer a timeout. |
| **Brain 5 V** | The module gets its own 5 V converter (MINI560 #1). The camera and WiFi pull up to 0.5 A. |

## 🧩 Step by step
1. Upload `link_brain_esp` to the module **by USB-C**, then **unplug USB-C**.
2. Plug in the two resistors and the 4-wire cable.
3. Upload `link_brain_mega` to the Mega, turn the power switch on, and open the Mega's Serial Monitor.

<!-- sketch:link_brain_esp -->

<!-- sketch:link_brain_mega -->

## ▶ Try it
Press **Run**. The module starts first; 1.5 s later the Mega asks `?ID` and prints the answer (`ID ESP32-S3 rev0 flash=8MB psram=8MB`), sends 1000 packets of 32 bytes and prints `1000 packets, 0 errors, 0 timeouts` and `PASS`. Type `r` and Send to run it again.

**Pass (real robot):** an `ID ESP32-S3 …` line, then 0 errors and 0 timeouts. Run `r` 3 times with the battery on and the motors off. **This confirms the link speed, 250000.**

## 🔍 If it fails
- **Nothing back:** check cable pins 1 and 2 (the module's RX and TX), GND, and the 1 kΩ / 2 kΩ divider on D14.
- **The ID line is right but there are some errors:** the module's 3.3 V is close to the Mega's HIGH limit. Tell us the count.
- **Errors only while the motors run:** shorten the cable, twist TX and RX with GND, keep them away from the motor wires.
- **Still errors at 250000:** set `LINK_BAUD = 115200` in **both** sketches, upload both, test again, and tell us the result.

## 🌟 What you learned
- TX goes to RX, and both sides use the same speed.
- A divider protects a 3.3 V pin from a 5 V signal.
- Count errors before you trust a link.
