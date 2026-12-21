# Lesson 10 · A tiny screen 🖥️

## 🎯 Goal
Show the distance on a 128 × 64 pixel **OLED** screen, in big numbers with a bar, using two wires: **I²C**.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **GND** | OLED **GND** | |
| **5V** | OLED **VCC** | power |
| **A5** | OLED **SCL** | I²C clock |
| **A4** | OLED **SDA** | I²C data |
| **5V / D7 / D8 / GND** | HC-SR04 **VCC / TRIG / ECHO / GND** | the distance, like lesson 7 |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| **I²C** | A bus: many devices share 2 wires (SDA, SCL). Each has an **address**; this screen is `0x3C`. |
| `Adafruit_SSD1306 screen(128, 64, &Wire, -1);` | An object for the screen: size, the I²C bus, no reset pin. |
| `screen.begin(…)` | Start the screen. It sets aside 1 KB of the Uno's memory for the picture and returns `false` only if that memory is not free, so **always check it**. It does **not** notice a screen that is missing or wired wrong. |
| `clearDisplay()`, `setCursor()`, `print()`, `fillRect()` | Draw into a picture in the Uno's memory… |
| `display()` | …then send the whole picture to the screen at once. |
| `F("text")` | Keep fixed text in flash memory, not in the Uno's tiny 2 KB of RAM. |

## 🧩 Step by step

<!-- sketch:lesson10_oled -->
```cpp
// Lesson 10 · A tiny screen
#include <Wire.h>                 // I²C: the two-wire bus on A4 (SDA) and A5 (SCL)
#include <Adafruit_GFX.h>         // drawing: text, lines, rectangles
#include <Adafruit_SSD1306.h>     // the screen's own chip

const int TRIG_PIN = 7, ECHO_PIN = 8;
Adafruit_SSD1306 screen(128, 64, &Wire, -1);   // 128 × 64 pixels, on I²C, no reset pin

// distance in cm; 0 means "no echo" (nothing in range)
int distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);
  return us / 58;
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  Serial.begin(9600);

  if (!screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {   // 0x3C: the screen's I²C address
    Serial.println(F("Screen failed to start: not enough memory"));
    while (true) { }                                  // stop here
  }
  screen.setTextColor(SSD1306_WHITE);
}

void loop() {
  int cm = distanceCm();

  screen.clearDisplay();          // clear the picture in the Uno's memory
  screen.setTextSize(1);
  screen.setCursor(0, 0);
  screen.print(F("Distance"));

  screen.setTextSize(3);          // 3 × bigger letters
  screen.setCursor(0, 20);
  screen.print(cm);
  screen.print(F(" cm"));

  int bar = map(constrain(cm, 0, 100), 0, 100, 0, 128);
  screen.fillRect(0, 56, bar, 8, SSD1306_WHITE);   // a bar along the bottom: longer = further

  screen.display();               // send the finished picture to the screen
  delay(100);
}
```
<!-- /sketch -->

- The screen's picture takes **1 KB**: half of the Uno's RAM! That is why we use `F("…")` for fixed text.
- `constrain(cm, 0, 100)` keeps the number between 0 and 100 before `map` turns it into a bar of 0–128 pixels.

## ▶ Try it
The screen shows "Distance", the number in big letters and a bar that grows as your hand moves away.

**Screen stays dark?** The sketch cannot tell: `begin()` still says yes. Check SDA → A4 and SCL → A5 (swapped is the usual mistake), and VCC and GND. (Some screens use address `0x3D`.) "Screen failed to start" on the Serial Monitor means the Uno ran out of memory: shorten long `Serial.print("…")` texts or wrap them in `F()`.

## 🔍 Read the error
Remove `screen.display();`. **No error**, but the screen stays black: you drew the picture in memory and never sent it. When nothing happens, ask: "did I send it?"

## 🏆 Challenges
1. ⭐ Show the distance in **mm** instead of cm.
2. ⭐⭐ Draw a frame around the screen with `screen.drawRect(0, 0, 128, 64, SSD1306_WHITE)`.
3. ⭐⭐⭐ Show the knob's percent (lesson 4) on the top line and the distance below.

## 🌟 What you learned
- I²C: two wires, many devices, each with an address.
- Draw in memory, then `display()`.
- RAM is precious on the Uno: `F("…")`.
