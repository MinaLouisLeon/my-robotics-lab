# Lesson 1 · Blink 💡

## 🎯 Goal
Write your first Arduino program and make an LED blink: on for half a second, off for half a second, forever.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **D13** | LED module **SIG** | the pin our program switches on and off |
| **GND** | LED module **GND** | current needs a way back: a closed loop |

The LED module has its own resistor, so it is safe to connect straight to a pin.

## 💡 New ideas
| Code | What it means |
|---|---|
| `void setup() { … }` | Runs **once** when the Uno starts. |
| `void loop() { … }` | Runs **again and again**, forever. |
| `const int LED_PIN = 13;` | A **constant**: a name for a number that never changes. |
| `pinMode(pin, OUTPUT)` | This pin will **drive** something (give 0 V or 5 V). |
| `digitalWrite(pin, HIGH)` / `LOW` | Put 5 V / 0 V on the pin. |
| `delay(ms)` | Wait some milliseconds (1000 ms = 1 second). |
| `;` and `//` | Every command ends with `;`. Text after `//` is a comment for humans. |

## 🧩 Step by step

<!-- sketch:lesson01_blink -->
```cpp
// Lesson 1 · Blink
const int LED_PIN = 13;          // the LED module's SIG wire goes to D13

// setup() runs once, when the Uno starts
void setup() {
  pinMode(LED_PIN, OUTPUT);      // D13 is an output: the Uno drives it
}

// loop() runs again and again, forever
void loop() {
  digitalWrite(LED_PIN, HIGH);   // 5 V on D13: the LED lights up
  delay(500);                    // wait 500 milliseconds
  digitalWrite(LED_PIN, LOW);    // 0 V on D13: the LED goes dark
  delay(500);
}
```
<!-- /sketch -->

1. Wire D13 → SIG and GND → GND.
2. Read the program from top to bottom: setup once, then loop forever.
3. Press **Run**.

## ▶ Try it
The LED blinks once per second. The tiny **L** LED on the Uno blinks too: it is also connected to D13.

## 🔍 Read the error
Remove the `;` after `digitalWrite(LED_PIN, HIGH)`. The compiler says **"expected ';' before 'delay'"** and points at the **next** line. When the error makes no sense, look one line up.

Write `pinmode` with a small m: **"'pinmode' was not declared in this scope"**. C++ cares about capital letters.

## 🏆 Challenges
1. ⭐ Blink faster: 100 ms on, 100 ms off.
2. ⭐⭐ A heartbeat: two short blinks, then a long pause.
3. ⭐⭐⭐ Send **SOS** in Morse code: 3 short, 3 long, 3 short blinks.

## 🌟 What you learned
- An Arduino program has `setup()` and `loop()`.
- An output pin gives 5 V (`HIGH`) or 0 V (`LOW`).
- Current only flows in a closed loop: out of the pin, through the LED, back to GND.
