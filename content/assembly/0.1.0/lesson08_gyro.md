# Lesson 8 · Gyro 🧭

## 🎯 Goal
Add the **GY-521 gyro** (MPU-6050), which feels tilt and turning, so the robot knows which way it faces.

## 🧰 Parts
| Part | Where |
|---|---|
| GY-521 gyro | breadboard 2, its 8 legs in row J, columns 5–12 (INT in 5 … VCC in 12); the board lies flat over the bottom rails (X arrow forward) |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **I²C** | Two wires (SDA data on D20, SCL clock on D21) that let the Mega talk to chips by address. The gyro is **0x68** with AD0 on GND. |
| **Registers** | The chip's numbered boxes. The sketch writes a few to wake it up and reads 14 bytes of measurements. |
| **Gyro zero** | Every gyro reads a little off zero when still. The sketch measures it for 1 s and takes it away. |
| **Yaw** | Which way the robot faces. Turning speed × time, added up. A right turn is + . |

## 🧩 Step by step
<!-- sketch:mega_gyro -->

## ▶ Try it
Press **Run** and don't touch anything for 2 s: the Mega prints `WHO_AM_I = 0x68` and the gyro zero. Then it prints the tilt (`z:1.00` flat on the table), the yaw and the chip's temperature 4 times a second. Move the **Turn (gyro)** slider: the yaw counts up while it turns right, down while it turns left.

**Pass (real robot):** WHO_AM_I is printed, accel Z is about +1.00 lying flat, and the yaw is about +90 after a quarter turn to the right.

## 🔍 If it fails
- **It says FAIL, no answer at 0x68:** check VCC and GND, SDA on D20, SCL on D21, and AD0 to GND.
- **WHO_AM_I is 0x70, 0x72 or 0x98:** a clone chip. Fine if the numbers move.
- **The yaw creeps when still:** the robot moved during the 2 s zero. Run it again and keep still.

## 🌟 What you learned
- I²C: many chips, two wires, one address each.
- Adding up speed × time gives the angle turned.
