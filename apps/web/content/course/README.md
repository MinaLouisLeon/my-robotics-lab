# Arduino Uno course · ages 14+ · v1 proof of concept

Real Arduino C++ on an **Arduino Uno**, wired on the Robotics Lab workbench. Every lesson uses the **standard bench**: each part always goes to the same pins (`../../workbench-plan.md`, W3).

| # | Lesson | Parts | Students learn | Status |
|---|---|---|---|---|
| 1 | [Blink](lesson01_blink.md) | LED | setup / loop, pinMode, digitalWrite, delay, const | ✅ approved |
| 2 | [Talk to the computer](lesson02_serial.md) | — | Serial, variables and types, integer vs float division | ✅ approved |
| 3 | [Buttons and decisions](lesson03_buttons.md) | button, LED | digitalRead, if / else, == && !, toggling, debouncing | ✅ approved |
| 4 | [Turn the knob](lesson04_knob.md) | potentiometer | analogRead, map, volts as float | ✍️ draft |
| 5 | [Dimmer and colours](lesson05_colours.md) | RGB LED, potentiometer | PWM, analogWrite, ~ pins, a first function | ✍️ draft |
| 6 | [Music box](lesson06_music.md) | buzzer, button | tone, arrays, for, functions | ✍️ draft |
| 7 | [Measure distance](lesson07_distance.md) | HC-SR04, RGB LED | pulseIn, functions that return values, zones | ✍️ draft |
| 8 | [Move a servo](lesson08_servo.md) | servo, potentiometer | libraries, objects, angles | ✍️ draft |
| 9 | [Two jobs at once](lesson09_millis.md) | LED, buzzer, HC-SR04 | millis, unsigned long | ✍️ draft |
| 10 | [A tiny screen](lesson10_oled.md) | OLED, HC-SR04 | I²C, Adafruit_SSD1306, F() | ✍️ draft |
| 11 | [Project: servo radar](lesson11_radar.md) | servo, HC-SR04, buzzer, OLED, button | enum + switch state machine | ✍️ draft |

- Teacher notes: [TEACHER_NOTES.md](TEACHER_NOTES.md)
- Sketches: `../sketches/<lesson>/<lesson>.ino`, the single source of each program.
- `node tools/check-sketches.mjs` compiles every sketch for `arduino:avr:uno` with all warnings (any warning or error fails), and checks that the code in each lesson is identical to its sketch.
