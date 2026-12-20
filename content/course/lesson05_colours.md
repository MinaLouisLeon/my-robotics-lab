# Lesson 5 · Dimmer and colours 🌈

## 🎯 Goal
Make an LED **dim**, not just on or off, and mix any colour with an RGB LED, controlled by the knob.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **D5** | RGB LED **R** | red (pin with **~**) |
| **D6** | RGB LED **G** | green (pin with **~**) |
| **D3** | RGB LED **B** | blue (pin with **~**) |
| **GND** | RGB LED **GND** | the shared minus (common cathode) |
| **5V / A0 / GND** | potentiometer **VCC / OUT / GND** | the knob, like lesson 4 |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| **PWM** | The pin switches on and off very fast (about 500–1000 times a second). More "on" time looks brighter. |
| `~` | The pins marked **~** on the Uno can do PWM: 3, 5, 6, 9, 10, 11. |
| `analogWrite(pin, 0 … 255)` | 0 = always off, 127 = half the time on, 255 = always on. |
| `void setColour(int red, int green, int blue) { … }` | Your **first own function**: a name for a few lines of code, with three **parameters**. |
| red + green = yellow, red + blue = purple, all three = white | Mixing light. |

## 🧩 Step by step

<!-- sketch:lesson05_colours -->
```cpp
// Lesson 5 · Dimmer and colours
const int RED_PIN = 5;            // R → D5 (a ~ PWM pin)
const int GREEN_PIN = 6;          // G → D6 (a ~ PWM pin)
const int BLUE_PIN = 3;           // B → D3 (a ~ PWM pin)
const int KNOB_PIN = A0;

// our first own function: set all three colours at once (0 = off … 255 = full)
void setColour(int red, int green, int blue) {
  analogWrite(RED_PIN, red);
  analogWrite(GREEN_PIN, green);
  analogWrite(BLUE_PIN, blue);
}

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);

  setColour(255, 0, 0);           // red
  delay(500);
  setColour(0, 255, 0);           // green
  delay(500);
  setColour(0, 0, 255);           // blue
  delay(500);
  setColour(255, 255, 255);       // all three together: white
  delay(500);
}

void loop() {
  int raw = analogRead(KNOB_PIN);                // 0 … 1023
  int amount = map(raw, 0, 1023, 0, 255);        // 0 … 255
  setColour(amount, 0, 255 - amount);            // knob left: blue, knob right: red
}
```
<!-- /sketch -->

- `setup()` shows red, green, blue and white once, so you can check the wiring.
- In `loop()`, the knob slides the colour from blue to red. `255 - amount` goes **down** while `amount` goes **up**.

## ▶ Try it
After the colour test, turn the knob: the LED fades from blue through purple to red.

## 🔍 Read the error
Change the function to `void setColour(int red, int green)` but keep calling it with 3 numbers. You get two errors: **"'blue' was not declared in this scope"** (inside the function) and **"too many arguments to function 'void setColour(int, int)'"** (where it is called). Fix the **first** error first: later errors are often caused by earlier ones.

Wire R to **D4** (no ~) and change `RED_PIN` to 4. No error, but red is now only fully on or fully off: a pin without ~ cannot dim.

## 🏆 Challenges
1. ⭐ Show yellow, cyan (green + blue) and purple in `setup()`.
2. ⭐⭐ Make the knob control **brightness** of white: all three colours the same amount.
3. ⭐⭐⭐ A "breathing" LED: fade red from 0 to 255 and back again, using `delay(5)` between steps.

## 🌟 What you learned
- PWM fakes "half on" by switching very fast.
- Only `~` pins can do `analogWrite`.
- Functions give a name to code and take parameters.
