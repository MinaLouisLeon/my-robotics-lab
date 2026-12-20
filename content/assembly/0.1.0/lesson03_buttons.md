# Lesson 3 · Buttons, light, speaker 🔘

## 🎯 Goal
Add the robot's three buttons ◀ ● ▶, its **WS2812** status light and its speaker, then test all of them with one sketch.

## 🧰 Parts
| Part | Where |
|---|---|
| 3 push buttons | breadboard 2, across the middle channel at columns 20–22, 25–27, 30–32 |
| 330 Ω resistor (orange, orange, brown) | breadboard 2: D39's data on its way to the light |
| WS2812 light | breadboard 2, legs DIN · VDD · GND · DOUT in columns 40–43 |
| 100 nF capacitor | breadboard 2, between the light's VDD and GND |
| 2N2222 transistor | breadboard 2, legs E · B · C in columns 50–52 (flat side towards you) |
| 1 kΩ resistor (brown, black, red) | breadboard 2: D41 to the transistor's base |
| 100 Ω resistor (brown, black, brown) | breadboard 2: body 5 V to the speaker's + |
| Speaker | on the mat, on its two wires |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **INPUT_PULLUP** | The Mega holds the button pin HIGH with its own resistor. Pressing the button joins the pin to GND: LOW = pressed. No resistors needed. |
| **WS2812** | A light with its own chip: one data wire carries the colour. The 330 Ω protects its input, the 100 nF keeps its power clean. |
| **Transistor as a switch** | D41 can't drive a speaker by itself. Through 1 kΩ it switches the 2N2222, and the transistor switches the speaker's current. |
| **Debounce** | A button's contacts bounce for a few ms. The sketch ignores changes within 30 ms, so each press is printed once. |

## 🧩 Step by step
<!-- sketch:mega_buttons_led_speaker -->

## ▶ Try it
Press **Run**. The light shows red, green, blue, white (0.5 s each) and the speaker plays 3 rising notes. Then press the buttons on the bench:
- ◀ = red + low beep, ● = green + middle beep, ▶ = blue + high beep.

**Pass (real robot):** every colour is right (red and green swapped → the LED is RGB, not GRB: tell us), every press is printed once, even while you hold it, and every beep is heard.

## 🔍 If it fails
- **A press is printed many times:** a loose button leg on the breadboard.
- **The light stays dark:** DIN and VDD are swapped (5 mm LEDs and small modules have different pin orders), or the 330 Ω isn't in the data path.
- **No sound:** check the transistor's legs (E · B · C) and its emitter wire to GND.

## 🌟 What you learned
- Buttons to GND with the board's own pull-ups.
- One data wire sets a WS2812's colour.
- A transistor lets a small pin switch a bigger load.
