# Lesson 1 · Power: battery, switch, both 5 V converters 🔋

## 🎯 Goal
Give the robot its power: the battery through a switch to the **VBAT rail**, two **MINI560** converters that make two separate 5 V supplies, and the Mega and the Uno running from the battery.

## 🧰 Parts
| Part | Where |
|---|---|
| ELEGOO 7.4 V pack + power switch | on the mat, next to breadboard 1 |
| Breadboard 1 (power) and breadboard 2 (signals) | side by side |
| 470 µF capacitor | breadboard 1, across the VBAT and GND rails (**+ leg on the + rail**) |
| MINI560 #1 (brain 5 V) and MINI560 #2 (body 5 V) | on the mat above breadboard 1, each with 4 short wires soldered to its outer pads (IN+, IN−, OUT+, OUT−). Its pads do not fit the breadboard's holes. |
| Arduino Mega and Arduino Uno | on the mat, next to the breadboards |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **VBAT rail** | Breadboard 1's top + rail: the battery's voltage after the switch, 7.4 V (8.4 V when full). The motors, the Mega, the Uno and both converters take power from it. |
| **MINI560** | A step-down converter: 5–20 V in, a steady 5.0 V out. The side with the EN pad and 2 capacitors is the input; each side has a − pair of pads and a + pair. |
| **Two 5 V supplies** | The **brain 5 V** feeds only the ESP32 module. The **body 5 V** (breadboard 2's + rail) feeds the servo, sensors, light and speaker. **Never join the Mega's 5V, the Uno's 5V, the brain 5 V and the body 5 V**: each makes its own. Only GND is shared. |
| **VIN** | A board's battery input. It has **no reverse-polarity protection**: check + and − before you switch on. |
| **470 µF** | Smooths the spikes the motors make. An electrolytic capacitor has a + and a − leg: the long leg is +. |

## 🧩 Step by step
1. Plug the 470 µF capacitor into breadboard 1. Solder 4 wires to each MINI560 and lay both on the mat.
2. Wire the battery, the switch and the rails, then each converter's input.
3. **Switch on and measure** before anything else is connected to the outputs (Run shows the meter).
4. Switch off. Wire breadboard 2's rails from MINI560 #2, then the Mega's and the Uno's VIN and GND.

## ▶ Try it
Press **Run**: the meter shows the three points to measure, each against GND.
- **VBAT:** 7.0–8.4 V.
- **MINI560 #1 OUT+** and **MINI560 #2 OUT+**: each 4.9–5.2 V. Not in range → don't connect anything to it.

Switch off with the power switch on the bench (or the Power switch button): all three drop to 0. The battery pack stays on: the switch only cuts its power from the circuit. Turn the battery slider down: below about 6 V the converters can no longer make 5 V.

## 🔍 If it fails
- **VBAT is 0:** the switch is off, or a wire from the battery or the switch is not on the + rail.
- **A converter shows 0:** its input wires are on the wrong side (the EN-pad side is the input), or its IN− has no GND.
- **Something gets warm:** switch off at once and check every + and − again.

## 🌟 What you learned
- One battery, one switch, one VBAT rail.
- Two separate 5 V supplies, and only GND is shared.
- Measure every supply before you connect anything to it.
