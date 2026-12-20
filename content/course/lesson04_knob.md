# Lesson 4 · Turn the knob 🎛️

## 🎯 Goal
Read a **potentiometer** (a knob) as a number, turn it into volts and percent, and watch it change on the Serial Monitor.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **5V** | potentiometer **VCC** | one end of the knob's track |
| **GND** | potentiometer **GND** | the other end |
| **A0** | potentiometer **OUT** | the middle: anything between 0 V and 5 V |

## 💡 New ideas
| Code | What it means |
|---|---|
| `A0` … `A5` | The Uno's **analog** input pins: they measure a voltage, not just HIGH or LOW. |
| `analogRead(pin)` | 0 V → **0**, 5 V → **1023**, and every step in between. |
| `raw * 5.0 / 1023.0` | Turn the raw number back into volts (a `float`). |
| `map(x, 0, 1023, 0, 100)` | Rescale a number from one range to another: here, to percent. |

## 🧩 Step by step

<!-- sketch:lesson04_knob -->
```cpp
// Lesson 4 · Turn the knob
const int KNOB_PIN = A0;          // the potentiometer's OUT wire goes to A0

void setup() {
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(KNOB_PIN);              // 0 … 1023
  float volts = raw * 5.0 / 1023.0;            // 0.00 … 5.00 V
  int percent = map(raw, 0, 1023, 0, 100);     // 0 … 100 %

  Serial.print("raw=");
  Serial.print(raw);
  Serial.print(" volts=");
  Serial.print(volts);
  Serial.print(" percent=");
  Serial.println(percent);

  delay(200);
}
```
<!-- /sketch -->

1. Wire the potentiometer, press **Run**, open the **Serial** tab.
2. Turn the knob slowly from one end to the other.

## ▶ Try it
```
raw=0 volts=0.00 percent=0
raw=512 volts=2.50 percent=50
raw=1023 volts=5.00 percent=100
```
The knob is a **voltage divider**: its middle pin slides along a track between 0 V and 5 V.

## 🔍 Read the error
Write `map(raw, 0, 1023)` → **"too few arguments to function 'long int map(long int, long int, long int, long int, long int)'"**. The message shows the function's full **signature**: `map` needs 5 numbers.

Change `5.0 / 1023.0` to `5 / 1023`. No error, but `volts` is always 0.00 (or 5.00 at the very end). Whole-number division again, like lesson 2!

## 🏆 Challenges
1. ⭐ Print `percent` only, and turn the knob to exactly 50.
2. ⭐⭐ Print `LOW`, `MEDIUM` or `HIGH` depending on the knob (use `if / else if / else`).
3. ⭐⭐⭐ Print a bar: as many `#` characters as `percent / 5` (hint: a `for` loop is in lesson 6, but you can try).

## 🌟 What you learned
- Analog pins measure voltages: `analogRead` gives 0 … 1023.
- `map()` converts between ranges.
- A potentiometer is a voltage divider.
