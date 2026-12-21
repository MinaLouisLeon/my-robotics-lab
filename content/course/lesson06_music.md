# Lesson 6 · Music box 🎵

## 🎯 Goal
Play a melody stored in **arrays**, with a `for` loop and your own functions. Press the button to play it again.

## 🔌 Wiring
| From (Uno) | To | Why |
|---|---|---|
| **D4** | buzzer **SIG** | the tone comes out of this pin |
| **GND** | buzzer **GND** | |
| **5V / GND / D2** | button **VCC / GND / OUT** | the button, like lesson 3 |

**Sharing 5V and GND:** each Uno pin takes only one jumper wire. Run one wire from the Uno's **5V** to the breadboard's **+ rail** (red line) and one from **GND** to the **− rail** (blue line). Then wire each part's VCC and GND to holes on those rails: every hole along a rail is connected.

The bench uses a **passive** buzzer: it plays whatever frequency the Uno sends.

## 💡 New ideas
| Code | What it means |
|---|---|
| `tone(pin, frequency, ms)` | Play a note: 440 Hz is the note A. Higher number = higher note. |
| `int melody[] = { … };` | An **array**: many values under one name. `melody[0]` is the first, `melody[13]` the last of 14. |
| `sizeof(melody) / sizeof(melody[0])` | How many values the array holds: the program counts for you. |
| `for (int i = 0; i < NOTES; i++) { … }` | Start at 0 · keep going while `i < NOTES` · add 1 each time. |
| `void playNote(int frequency, int beatCount)` | A function with two parameters. |

## 🧩 Step by step

<!-- sketch:lesson06_music -->
```cpp
// Lesson 6 · Music box
const int BUZZER_PIN = 4;         // the buzzer's SIG wire goes to D4
const int BUTTON_PIN = 2;

// note frequencies in Hz
const int NOTE_C = 262, NOTE_D = 294, NOTE_E = 330, NOTE_F = 349, NOTE_G = 392, NOTE_A = 440;

// "Twinkle, Twinkle, Little Star": two arrays, one value per note
int melody[] = { NOTE_C, NOTE_C, NOTE_G, NOTE_G, NOTE_A, NOTE_A, NOTE_G,
                 NOTE_F, NOTE_F, NOTE_E, NOTE_E, NOTE_D, NOTE_D, NOTE_C };
int beats[]  = { 1, 1, 1, 1, 1, 1, 2,
                 1, 1, 1, 1, 1, 1, 2 };
const int NOTES = sizeof(melody) / sizeof(melody[0]);   // how many notes: 14
const int BEAT_MS = 300;

// play one note for a number of beats
void playNote(int frequency, int beatCount) {
  int ms = beatCount * BEAT_MS;
  tone(BUZZER_PIN, frequency, ms * 9 / 10);   // sound for 90 %: a tiny gap between notes
  delay(ms);
}

void playMelody() {
  for (int i = 0; i < NOTES; i++) {           // i = 0, 1, 2 … 13
    playNote(melody[i], beats[i]);
  }
}

void setup() {
  pinMode(BUTTON_PIN, INPUT);
  playMelody();
}

void loop() {
  if (digitalRead(BUTTON_PIN) == HIGH) {      // press the button to play it again
    playMelody();
  }
}
```
<!-- /sketch -->

- `melody[i]` and `beats[i]` belong together: note number `i` and how long it lasts.
- `playMelody()` uses `playNote()`: small functions build bigger ones.

## ▶ Try it
The Uno plays *Twinkle, Twinkle, Little Star* (a traditional tune) when it starts. Press the button to hear it again.

## 🔍 Read the error
Call `playNote(melody[i])` (one parameter missing) → **"too few arguments to function 'void playNote(int, int)'"**.

Change `i < NOTES` to `i <= NOTES`. With warnings on, the compiler says **"iteration 14 invokes undefined behavior"**: the loop would read `melody[14]`, a 15th note that does not exist. C++ does **not** check array bounds for you. Indexes go from 0 to size − 1.

## 🏆 Challenges
1. ⭐ Change `BEAT_MS` to play faster or slower.
2. ⭐⭐ Write your own short melody (add `NOTE_B = 494` and a high `NOTE_C2 = 523`).
3. ⭐⭐⭐ Write `void playBackwards()` that plays the melody from the last note to the first.

## 🌟 What you learned
- Arrays hold many values; indexes start at 0.
- `for` loops walk through an array.
- Functions can call other functions.
