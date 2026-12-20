# Lesson 2 · Talk to the computer 🔢

## 🎯 Goal
Send numbers from the Uno to the computer and use C++ variables of different **types**.

## 🔌 Wiring
Nothing to wire: just the Uno and its USB cable. The USB cable carries the messages.

## 💡 New ideas
| Type | Holds | Example |
|---|---|---|
| `int` | whole numbers, **−32768 … 32767** on the Uno | `int count = 0;` |
| `long` | big whole numbers | `long total = 0;` |
| `float` | numbers with a decimal point | `float half = 0.0;` |
| `bool` | `true` or `false` | `bool isEven = false;` |

| Code | What it means |
|---|---|
| `Serial.begin(9600);` | Start talking to the computer at 9600 baud (bits per second). |
| `Serial.print(x)` / `Serial.println(x)` | Send a value (`println` also starts a new line). |
| `count / 2.0` | Divide **with** decimals. `count / 2` divides whole numbers and drops the decimals! |
| `count % 2` | The remainder after dividing by 2: 0 for even numbers. |

## 🧩 Step by step

<!-- sketch:lesson02_serial -->
```cpp
// Lesson 2 · Talk to the computer
int count = 0;          // whole numbers (-32768 … 32767 on the Uno)
long total = 0;         // big whole numbers
float half = 0.0;       // numbers with a decimal point
bool isEven = false;    // true or false

void setup() {
  Serial.begin(9600);   // open the Serial Monitor at 9600 baud
  Serial.println("Hello from the Uno!");
}

void loop() {
  count = count + 1;
  total = total + count;
  half = count / 2.0;             // 2.0 keeps the decimals; count / 2 would drop them
  isEven = (count % 2 == 0);      // % is the remainder after dividing

  Serial.print("count=");
  Serial.print(count);
  Serial.print(" total=");
  Serial.print(total);
  Serial.print(" half=");
  Serial.print(half);
  Serial.print(" even=");
  Serial.println(isEven);         // println = print, then start a new line

  delay(1000);
}
```
<!-- /sketch -->

1. Press **Run**.
2. Open the **Serial** tab: the Serial Monitor (9600 baud).

## ▶ Try it
A new line every second:
```
Hello from the Uno!
count=1 total=1 half=0.50 even=0
count=2 total=3 half=1.00 even=1
count=3 total=6 half=1.50 even=0
```
`true` and `false` are printed as `1` and `0`.

## 🔍 Read the error
Write `Serial.printn(isEven)` → **"'class HardwareSerial' has no member named 'printn'; did you mean 'print'?"** The compiler often suggests the right name.

Change `count / 2.0` to `count / 2`. There is **no** error, but `half` is now 0.00, 1.00, 1.00, 2.00… The decimals are lost because both numbers are whole numbers. This kind of bug only shows up when you **check your output**.

## 🏆 Challenges
1. ⭐ Also print `count * count` (the square).
2. ⭐⭐ Start `count` at 32760. What happens after 32767? (This is called **overflow**.) How does changing `int` to `long` fix it?
3. ⭐⭐⭐ Print the **average** of all counts so far as a `float`: `total / (float)count`.

## 🌟 What you learned
- C++ variables have a **type**, and every type has limits.
- Whole-number vs decimal division.
- The Serial Monitor is your window into the program: use it to debug.
