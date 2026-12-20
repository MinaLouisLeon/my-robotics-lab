# Lesson 3 · Buttons and decisions 🔘

## 🎯 Goal
Read a button and let the program **decide**: each press switches the LED on or off.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **D13** | LED module **SIG** | the LED, like lesson 1 |
| **GND** | LED module **GND** | |
| **5V** | button module **VCC** | the button module needs power |
| **GND** | button module **GND** | |
| **D2** | button module **OUT** | HIGH when pressed, LOW when not |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

## 💡 New ideas
| Code | What it means |
|---|---|
| `pinMode(pin, INPUT)` | This pin **reads** a voltage instead of giving one. |
| `digitalRead(pin)` | `HIGH` (about 5 V) or `LOW` (about 0 V). |
| `if (…) { } else { }` | Do one thing or the other. |
| `==`, `!=` and `&&` | "is equal to", "is not equal to" and "and". |
| `!ledOn` | "not": turns `true` into `false` and back. |
| `lastButton` | Remembering the **last** reading lets us spot the moment of a press. |

## 🧩 Step by step

<!-- sketch:lesson03_buttons -->
```cpp
// Lesson 3 · Buttons and decisions
const int BUTTON_PIN = 2;        // the button module's OUT wire goes to D2
const int LED_PIN = 13;

bool ledOn = false;              // what the LED is doing now
int lastButton = LOW;            // what the button was doing last time

void setup() {
  pinMode(BUTTON_PIN, INPUT);    // the module gives HIGH when pressed, LOW when not
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int button = digitalRead(BUTTON_PIN);

  // only when the button has JUST been pressed: now HIGH, last time LOW
  if (button == HIGH && lastButton == LOW) {
    ledOn = !ledOn;              // ! flips true <-> false
    if (ledOn) {
      digitalWrite(LED_PIN, HIGH);
      Serial.println("LED on");
    } else {
      digitalWrite(LED_PIN, LOW);
      Serial.println("LED off");
    }
  }

  if (button != lastButton) {
    delay(50);                   // pressed or released: let the contacts stop bouncing
  }
  lastButton = button;
}
```
<!-- /sketch -->

- `button == HIGH && lastButton == LOW` is true **only once per press**: at the moment the button goes down. Holding the button does nothing more.
- Real buttons **bounce**: the metal contacts touch and let go a few times in the first milliseconds, both when the button goes down and when it comes up. Whenever the reading changes (`button != lastButton`), `delay(50)` waits until the contacts settle, so one press counts once.

## ▶ Try it
Press the button: the LED switches on and the Serial Monitor says `LED on`. Press again: off. Hold it down: nothing changes until you press again.

## 🔍 Read the error
Write `if (button = HIGH)` (one `=`). It **compiles**, and it is a classic C++ bug: one `=` **sets** `button` to HIGH, so the condition is always true. With warnings on, the compiler says **"suggest parentheses around assignment used as truth value"**. Always use `==` to compare, and read your warnings.

## 🏆 Challenges
1. ⭐ Make the LED light **only while** the button is held (no `lastButton` needed).
2. ⭐⭐ Count the presses and print the number on the Serial Monitor.
3. ⭐⭐⭐ Remove `delay(50)` and press quickly many times. Do you ever see a press counted twice? That is **bouncing**.

## 🌟 What you learned
- Input pins read HIGH or LOW.
- `if / else`, `==`, `&&` and `!`.
- To react to a **press** (not a hold), compare with the last reading.
