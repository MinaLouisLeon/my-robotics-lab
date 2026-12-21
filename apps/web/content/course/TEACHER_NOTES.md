# Arduino Uno course · teacher notes

Ages 14+. About **45–60 minutes** per lesson on the workbench. On real hardware, add time for wiring.

**Standard bench pin map:** see `../../workbench-plan.md`, W3. The pins never change between lessons.

## Lesson 1 · Blink
**Challenge answers:** 1. `delay(100)` twice · 2. on 100, off 100, on 100, off 700 · 3. a `for` loop is not taught yet: write the 9 blinks out, short = 200 ms, long = 600 ms, 200 ms gap.
**Common mistakes:** `pinmode` / `digitalwrite` (capital letters); a missing `;`; forgetting the GND wire.

## Lesson 2 · Talk to the computer
**Challenge answers:** 1. `Serial.print(" square="); Serial.print(count * count);` (note: it overflows after count 181!) · 2. after 32767 comes −32768; `long` goes up to 2 147 483 647 · 3. `Serial.print(total / (float)count);`
**Common mistakes:** Serial Monitor at the wrong baud rate (garbage characters); `count / 2` instead of `count / 2.0`.

## Lesson 3 · Buttons and decisions
**Challenge answers:** 1. `digitalWrite(LED_PIN, digitalRead(BUTTON_PIN));` in `loop()` · 2. an `int presses` that goes up inside the `if`, then `Serial.println(presses)` · 3. on real buttons, yes, sometimes, on the press or on the release. On the workbench, bouncing is simulated.
**Common mistakes:** `=` instead of `==`; button OUT wired to the wrong pin; forgetting `lastButton = button;`; debouncing only the press (the release bounces too).
**Note:** the bench uses a button **module** (OUT is HIGH when pressed). A bare push button needs `INPUT_PULLUP` and reads LOW when pressed. This comes up later in the course.

## Lesson 4 · Turn the knob
**Challenge answers:** 1. `Serial.println(percent);` · 2. `if (percent < 33) Serial.println("LOW"); else if (percent < 66) Serial.println("MEDIUM"); else Serial.println("HIGH");` · 3. `for (int i = 0; i < percent / 5; i++) Serial.print('#'); Serial.println();`
**Common mistakes:** OUT wired to a digital pin; `5 / 1023` (whole-number division, always 0).

## Lesson 5 · Dimmer and colours
**Challenge answers:** 1. yellow `(255, 255, 0)`, cyan `(0, 255, 255)`, purple `(255, 0, 255)` · 2. `setColour(amount, amount, amount);` · 3. `for (int b = 0; b <= 255; b++) { setColour(b, 0, 0); delay(5); }` and the same loop counting down.
**Common mistakes:** a colour on a pin without ~; forgetting the RGB LED's GND.
**Note:** the bench's RGB LED is **common cathode** (255 = bright). A common-anode LED is the other way round (0 = bright).

## Lesson 6 · Music box
**Challenge answers:** 1. a smaller `BEAT_MS` is faster · 2. any arrays of the same length · 3. `for (int i = NOTES - 1; i >= 0; i--) playNote(melody[i], beats[i]);`
**Common mistakes:** `melody` and `beats` with different lengths; `i <= NOTES`.
**Note:** `tone()` uses Timer 2, so PWM on D3 and D11 stops while a note plays. That is why no lesson dims the blue channel (D3) during a tone.

## Lesson 7 · Measure distance
**Challenge answers:** 1. change 50 → 30 and 20 → 10 · 2. a first `if (cm > 0 && cm < 5)` that toggles red on and off · 3. a `long sum` in a `for` loop of 5 calls with `delay(10)`, then `return sum / 5;` (skip zeros for a better answer).
**Common mistakes:** TRIG and ECHO swapped (always 0); forgetting that 0 means "nothing seen".

## Lesson 8 · Move a servo
**Challenge answers:** 1. `for (int a = 0; a <= 180; a += 10) { arm.write(a); delay(100); }` · 2. `arm.write(map(constrain(distanceCm(), 0, 50), 0, 50, 0, 180));` · 3. `Servo` uses Timer 1, which also makes the PWM on D9 and D10.
**Common mistakes:** the signal on the wrong wire (orange is signal); forgetting `attach`.
**Real hardware:** one SG90 on the Uno's 5V is fine for a demo. More servos, or servos under load, need their own supply (with GND shared with the Uno).

## Lesson 9 · Two jobs at once
**Challenge answers:** 1. a third `unsigned long lastPrint` with a 1000 ms check · 2. choose the blink gap from `cm` (e.g. 100 ms when `cm < 20`) · 3. the toggle code from lesson 3 + the blink job from this lesson in one `loop()`.
**Key point:** never store `millis()` in an `int`. With an `int`, after ~32.8 s the stored value turns negative, `now - lastBlink` is always huge, and the LED toggles on every loop.

## Lesson 10 · A tiny screen
**Challenge answers:** 1. `screen.print(cm * 10); screen.print(F(" mm"));` (use text size 2 so it fits) · 2. add `drawRect` before `display()` · 3. `analogRead(A0)` + `map` as in lesson 4, printed with `setTextSize(1)` at the top.
**Common mistakes:** forgetting `display()`; SDA and SCL swapped; address `0x3D` screens.
**RAM:** the screen buffer (1 KB) is reserved in `begin()` at run time, so the compiler's RAM figure does not include it. Lesson 10 uses ~530 B + 1 KB, and lesson 11 ~630 B + 1 KB, of the Uno's 2 KB. Students who add long `Serial.print("…")` texts without `F()` can run out of RAM. The symptom is that `begin()` fails or the Uno resets.

## Lesson 11 · Project: servo radar
**Challenge answers:** 1. `ALARM_CM` and the `30` ms / `step` values · 2. an `int alarms` incremented on the SCAN → ALARM transition, printed in `show()` · 3. a `LOCKED` value in the enum, entered when `alarms == 3`; in its case, `playMelody()` from lesson 6, and only the button leaves it.
**Assessment ideas:** the state diagram drawn before coding · functions with clear names · no `delay()` longer than the 50 ms debounce · the team can explain each transition.
