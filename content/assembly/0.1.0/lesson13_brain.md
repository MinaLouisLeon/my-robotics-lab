# Lesson 13 · Brain check 🧠

## 🎯 Goal
Meet the robot's brain, the **ELEGOO ESP32-S3 module**, and check that it has the chip, flash and PSRAM the robot needs.

## 🧰 Parts
| Part | Where |
|---|---|
| ELEGOO ESP32-S3 camera module | on the mat (on the robot: the camera holder above the sonar) |
| USB-A → USB-C data cable | from the computer to the module (a C-to-C cable may not power it) |

The module's 4-wire cable stays **unplugged** in this lesson: USB-C gives it power and data.

## 💡 New ideas
| Idea | What it means |
|---|---|
| **ESP32-S3** | A fast chip with two cores, WiFi and a camera port: it does the thinking, the Mega does the moving. |
| **Flash** | Where the program lives: 8 MB, like a small disk. |
| **PSRAM** | Extra memory (8 MB) for camera pictures. Without it the camera only gets one small buffer. |
| **Board settings** | In the Arduino IDE: **ESP32S3 Dev Module**, USB CDC On Boot **Enabled**, Flash **8MB**, Partition **8M with spiffs**, PSRAM **OPI PSRAM**. |
| `Serial.printf()` | Prints text with values filled in: `%d` a number, `%s` text, `%.1f` one decimal. |

## 🧩 Step by step
Put the module on the mat and plug the USB-C cable in. To upload: hold **BOOT**, tap **RST**, let go of BOOT; after the upload press **RST**.

<!-- sketch:esp_identity -->

## ▶ Try it
Press **Run** and open the **ESP32-S3** Serial Monitor. The module prints its chip, flash, PSRAM, free memory, MAC address and SDK version, then `PASS`. Every 5 s it says it is still alive.

**Pass (real robot):** chip ESP32-S3, flash 8 MB, PSRAM found (about 8 MB). **Write the values in wiring.md 4.10a.**

## 🔍 If it fails
- **It keeps restarting, or says PSRAM NOT found:** set PSRAM to **QSPI PSRAM**, upload again, and tell us.
- **Nothing in the Serial Monitor:** USB CDC On Boot must be **Enabled**, and use a USB-A → USB-C data cable.
- **The upload fails:** put it in download mode (hold BOOT, tap RST, let go of BOOT) and try again.

## 🌟 What you learned
- The robot has three boards, each with its own job.
- Check what a board really has before you rely on it.
