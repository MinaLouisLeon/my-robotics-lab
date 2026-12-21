# Lesson 10 · Screen 🖥️

## 🎯 Goal
Press the **2.4" TFT shield** onto the Uno, the robot's face, and check its colours and its way up.

## 🧰 Parts
| Part | Where |
|---|---|
| 2.4" TFT shield (touch + microSD) | pressed onto the Uno, every pin in its socket |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Shield** | A board that plugs straight onto the Arduino's sockets: no jumper wires. |
| **Controller ID** | The chip behind the screen says its name, like `0x9341`. The MCUFRIEND_kbv library picks the right driver from it. |
| **Rotation** | `setRotation(1)` turns the picture to landscape: 320 wide, 240 high. |
| **RGB565** | Colours as one 16-bit number: 5 bits red, 6 green, 5 blue. `0xF800` is red. |

## 🧩 Step by step
Line the shield up with the Uno's sockets (the screen over the USB plug side) and press it down evenly until every pin is in. Then open the Uno's sketch:

<!-- sketch:uno_tft -->

## ▶ Try it
Press **Run**. The Uno prints the screen's ID and size, then the screen fills red, green, blue, white and black, then shows the test card: three colour blocks, *iCodeJuniors*, the ID and the size.

**Pass (real robot):** the ID is printed and shown on the screen, the fills come in that order, and the test card text reads the right way up in landscape. **Write the ID down** (wiring.md check C6): the bench's screen says `0x9341`, yours may say another.

## 🔍 If it fails
- **The screen stays white:** the ID is 0x0000, 0xFFFF or 0xD3D3: the shield isn't pressed fully onto the Uno.
- **Blue looks red:** tell us the ID: the driver needs a different setting.
- **The text is upside down or mirrored:** tell us the ID too.

## 🌟 What you learned
- A shield needs no wires: the sockets are the wires.
- One number per pixel: RGB565 colours.
