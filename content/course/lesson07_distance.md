# Lesson 7 · Measure distance 📏

## 🎯 Goal
Measure distance with the **HC-SR04** ultrasonic sensor, in your own function that **returns** a value, and show green / orange / red zones on the RGB LED.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **5V** | HC-SR04 **VCC** | power |
| **D7** | HC-SR04 **TRIG** | the Uno says "measure now" |
| **D8** | HC-SR04 **ECHO** | the sensor answers with a pulse |
| **GND** | HC-SR04 **GND** | |
| **D5 / D6 / D3 / GND** | RGB LED **R / G / B / GND** | the zones, like lesson 5 |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| **How it works** | The sensor sends a click of ultrasound and waits for the echo. Long wait = far away. |
| `delayMicroseconds(10)` | Wait 10 **micro**seconds (millionths of a second). |
| `pulseIn(pin, HIGH, 30000)` | How long the pin stays HIGH, in µs. Gives 0 if nothing comes back within 30 ms. |
| `int distanceCm() { … return …; }` | A function that **returns** an `int`: you can write `int cm = distanceCm();`. |
| `else if` | A third (fourth, …) choice. |

Sound travels about 343 metres per second, so it needs about 29 µs per cm. **There and back** makes it about **58 µs per cm**.

## 🧩 Step by step

<!-- sketch:lesson07_distance -->
```cpp
// Lesson 7 · Measure distance
const int TRIG_PIN = 7;           // HC-SR04 TRIG → D7
const int ECHO_PIN = 8;           // HC-SR04 ECHO → D8
const int RED_PIN = 5, GREEN_PIN = 6, BLUE_PIN = 3;

void setColour(int red, int green, int blue) {
  analogWrite(RED_PIN, red);
  analogWrite(GREEN_PIN, green);
  analogWrite(BLUE_PIN, blue);
}

// distance in cm; 0 means "no echo" (nothing in range)
int distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);   // a 10 µs pulse starts one measurement
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);   // echo time in µs; give up after 30 ms
  return us / 58;                 // sound goes there and back: about 58 µs per cm
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int cm = distanceCm();
  Serial.print(cm);
  Serial.println(" cm");

  if (cm == 0 || cm > 50) {
    setColour(0, 255, 0);         // nothing close: green
  } else if (cm > 20) {
    setColour(255, 120, 0);       // getting close: orange
  } else {
    setColour(255, 0, 0);         // too close: red
  }
  delay(100);
}
```
<!-- /sketch -->

## ▶ Try it
Move your hand (on the bench: the hand slider) in front of the sensor. Far away: green. Closer than 50 cm: orange. Closer than 20 cm: red. The Serial Monitor shows the distance.

## 🔍 Read the error
Forget the word `return` (write `us / 58;` alone). With warnings on you get **"statement has no effect"** and **"no return statement in function returning non-void"**. It still compiles, but `distanceCm()` gives **garbage**. A function that promises an `int` must `return` one.

## 🏆 Challenges
1. ⭐ Change the zones to 10 cm and 30 cm.
2. ⭐⭐ Add a fourth zone: closer than 5 cm blinks red.
3. ⭐⭐⭐ The sensor sometimes reads a wrong number. Write `int averageCm()` that measures 5 times and returns the average.

## 🌟 What you learned
- Ultrasonic sensors measure time; we calculate distance.
- Functions can **return** values.
- `if / else if / else` for zones.
