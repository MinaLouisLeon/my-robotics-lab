# Lesson 11 · Touch 👆

## 🎯 Goal
Find the screen's **touch pins** and read where a finger presses.

## 🧰 Parts
Nothing new: the touch layer is part of the TFT shield.

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Resistive touch** | Two clear plates over the screen, each a resistor of a few hundred Ω. A press makes them touch. |
| **Shared pins** | The plates use 4 of the screen's own pins (2 of A1–A3, 2 of D6–D9). The sketch borrows them, then gives them back to the screen. |
| **Finding the plates** | A plate joins one analog pin to one digital pin. With the digital pin LOW and the analog pin pulled up, a joined pair reads very low. |
| **Raw values** | x and y come out as 100–920, not pixels. The corner values turn them into pixels later. |

## 🧩 Step by step
<!-- sketch:uno_touch -->

## ▶ Try it
Press **Run** and **don't touch the screen while it starts**. The Uno finds the two plates and prints the pins to use, like `Use: XP=D8 XM=A2 YP=A3 YM=D9`. Then click and hold on the bench's screen: it prints `raw x:… y:… pressure:…` and draws a green dot. Press the 4 corners: each gives different numbers.

**Pass (real robot):** two plates are found, pressure shows only while you press, and the 4 corners give 4 clearly different x / y pairs. **Write down the 4 pins and the corner values** (top-left, top-right, bottom-left, bottom-right): the screen firmware uses them. Your shield may report other pins than the bench's: write yours. The dot doesn't have to land under your finger yet.

## 🔍 If it fails
- **It did not find 2 touch plates, or the pins look strange:** you touched the screen while it started (the plates joined). Run it again without touching. If it still fails, check the shield is pressed fully on.
- **Still no plates:** run the library's own examples (File → Examples → MCUFRIEND_kbv) **diagnose_Touchpins**, then **TouchScreen_Calibr_native**, and send us what they print.

## 🌟 What you learned
- A touch screen is two resistors that meet where you press.
- Pins can be shared: borrow them, then give them back.
