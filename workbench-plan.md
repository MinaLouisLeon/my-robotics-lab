# Robotics Lab workbench plan

Discussion started 2026-12-20. Goal: a website with a 3D workbench (like the reference site's "Workbench") where students wire an **Arduino Uno** to parts and run guided missions.

v1 is a **proof of concept**: a new, Uno-native Arduino course, tested on the bench. After testing, the user decides the next direction (for example porting the iCodeJuniors robot track, a robot car, or more parts).

`../icode-kids` is read-only source material; nothing is written there.

| # | Point | Status |
|---|---|---|
| W1 | Which course runs on the bench | ✅ DECIDED 2026-12-20: option D, a new Uno course |
| W2 | Lesson list for v1 | ✅ APPROVED 2026-12-20 (lessons 1–3 approved; 4–11 reviewed by the author 2026-12-20) |
| W3 | Standard bench (parts + pin map) | ✅ APPROVED 2026-12-20 |
| W4 | Code style | ✅ APPROVED 2026-12-20: plain Arduino |
| W5 | How v1.0 simulates (code is read-only) | ✅ APPROVED 2026-12-20: option A, scripted behaviour per lesson |
| W6 | Stack and hosting | ✅ DECIDED 2026-12-20: Next.js on Vercel |
| W7 | v1.1: editing code in a Tauri desktop app | ✅ DECIDED 2026-12-20 (direction), details later |
| W8 | Language | ✅ APPROVED 2026-12-20: option A, English only for v1 |
| W9 | Visual identity | ✅ DECIDED 2026-12-20: name "iCodeJuniors", its own style |

Already decided (user, 2026-12-20): Arduino Uno only for v1; 3D bench; in v1.0 students **see** the code but do not edit it; v1.1 adds code editing, only in a Tauri desktop app; hosted on Vercel.

---

## W1. Which course runs on the bench: DECIDED 2026-12-20 (option D)

The iCodeJuniors Arduino track was written for the iCodeJuniors robot:
- a Mega 2560 brain;
- the `ICJ` / `Face` / `App` library;
- encoders, a gyro and Wi-Fi.

Only 4 of its 11 lessons port cleanly to a bare Uno. The options were:
- **A.** Desk only.
- **B.** Simulate the iCodeJuniors robot.
- **C.** An Uno robot car.

**User decision: D.** Write a **new course of the most important Arduino Uno skills** for v1, as a proof of concept to test the bench. Choose the direction after testing.

## W2. Lesson list for v1: APPROVED 2026-12-20

- **Audience:** ages 14+, the same as the iCodeJuniors Arduino track, and the same lesson format.
- **Files:**
  - lessons in `content/course/`;
  - sketches in `content/sketches/`;
  - every sketch is compiled for the Uno by `node tools/check-sketches.mjs`.
- **On the bench:** each lesson is one mission. The bench shows the wiring steps, the sketch (read-only), Run, and the Serial Monitor.

| # | Lesson | Parts | Students learn | Status |
|---|---|---|---|---|
| 1 | Blink | LED | `setup` / `loop`, `pinMode`, `digitalWrite`, `delay`, `const` | ✅ approved |
| 2 | Talk to the computer | — (Uno only) | `Serial`, variables and types, integer vs float division | ✅ approved |
| 3 | Buttons and decisions | button, LED | `digitalRead`, `if` / `else`, `==`, `!`, toggling, debouncing | ✅ approved |
| 4 | Turn the knob | potentiometer | `analogRead` (0–1023), `map`, volts as `float` | ✍️ draft |
| 5 | Dimmer and colours | RGB LED, potentiometer | PWM, `analogWrite`, `~` pins, mixing colours | ✍️ draft |
| 6 | Music box | buzzer | `tone`, arrays, `for`, your own functions | ✍️ draft |
| 7 | Measure distance | HC-SR04, RGB LED | `pulseIn`, functions that return values, `else if` zones | ✍️ draft |
| 8 | Move a servo | servo, potentiometer | libraries (`#include <Servo.h>`), objects, angles | ✍️ draft |
| 9 | Two jobs at once | LED, buzzer, HC-SR04 | `millis()`, `unsigned long`, why `delay` blocks | ✍️ draft |
| 10 | A tiny screen | OLED, HC-SR04 | I²C, the `Adafruit_SSD1306` library, drawing text and bars | ✍️ draft |
| 11 | Project: servo radar | servo, HC-SR04, buzzer, OLED, button | `enum` + `switch` state machine, combining everything | ✍️ draft |

Lessons 1–3 approved 2026-12-20. Lessons 4–11 written 2026-12-20, waiting for review.

## W3. Standard bench: APPROVED 2026-12-20

Like the iCodeJuniors "standard robot", **every lesson uses the same pin map**, so a part never moves to another pin.

| Part | Pins on the part | Uno pins |
|---|---|---|
| LED module | SIG, GND | **D13** (also lights the Uno's "L" LED), GND |
| Push-button module | VCC, GND, OUT (HIGH when pressed) | 5V, GND, **D2** |
| Passive buzzer module | SIG, GND | **D4**, GND |
| RGB LED module (common cathode) | R, G, B, GND | **D5**, **D6**, **D3** (all PWM `~`), GND |
| Potentiometer 10 kΩ | VCC, OUT, GND | 5V, **A0**, GND |
| HC-SR04 ultrasonic | VCC, TRIG, ECHO, GND | 5V, **D7**, **D8**, GND |
| SG90 servo | brown GND, red 5V, orange signal | GND, 5V, **D10** |
| OLED 0.96" SSD1306 (I²C, 0x3C) | GND, VCC, SCL, SDA | GND, 5V, **A5**, **A4** |

**Breadboard (added 2026-12-20, user):** an Uno pin takes **one** jumper wire, like a real header socket. Lessons with more than one part also have a half-size breadboard (400 holes): 5V goes to its **+ rail**, GND to its **− rail**, and each part takes power from the rails. "Wire it for me" wires it this way.

**Why these pins (teacher note):**
- `tone()` borrows Timer 2, which also drives PWM on D3 and D11. `Servo` borrows Timer 1 (PWM on D9 and D10).
- So the RGB LED gets D5, D6 and D3.
- No lesson uses `tone()` together with a dimmed blue channel.
- The servo sits on D10, a pin whose PWM it disables anyway.

Lesson 11 does not use the RGB LED.

## W4. Code style: APPROVED 2026-12-20, plain Arduino

The course uses `pinMode`, `digitalWrite`, `analogRead`, `analogWrite`, `tone`, `millis`, `Serial`, and the standard libraries `Servo` and `Adafruit_SSD1306`. It has no custom library.
- **Real kits:** the code runs on any real Uno kit wired as in W3.
- **Compiled:** every sketch is compiled for `arduino:avr:uno` with warnings on.
- **Code in sync:** the check script also makes sure the code in each lesson is the same as its `.ino` file.

## W5. How v1.0 simulates: APPROVED 2026-12-20 (option A)

Students can't change the code in v1.0, so no compiler or emulator is needed yet.

- **A. Scripted behaviour per lesson (recommended for v1.0).** Each lesson has a small TypeScript "behaviour" that does what its sketch does. It reads the simulated pins and sensors and drives the outputs.
  - Wiring is checked against the lesson's required connections before Run.
- All parts talk through one **pin-state model** (pin modes, levels, PWM, I²C devices).
  - In v1.1 a real emulator replaces the scripted behaviours: avr8js runs the compiled sketch on the same model, so the bench does not change.
- **Inputs to play with while running:** press the button, turn the potentiometer, move a "hand" in front of the sonar.

## W6. Stack and hosting: DECIDED 2026-12-20

- **App:** Next.js (App Router) + TypeScript + Tailwind, on Vercel.
- **3D:** React Three Fiber + drei for the bench; the bench is a client-only component.
- **Content:** parts, lessons and sketches live in data files (`content/`), so lessons can be added without touching the engine.
- **Static export:** `output: 'export'` must keep working.
  - No server-only features in shared code, so Tauri can wrap the same build in v1.1.
  - Anything that needs a server later (accounts, progress) goes in a separate API.

## W7. v1.1: code editing in Tauri: DECIDED 2026-12-20 (direction)

- **Website:** code stays read-only, with a "get the desktop app to edit code" prompt.
- **Tauri app:** the same Next.js static export, plus:
  - a code editor (Monaco or CodeMirror);
  - **arduino-cli** shipped as a sidecar to compile for the Uno;
  - **avr8js** (an ATmega328P emulator) runs the compiled program and drives the same pin-state model.
- **Later option:** upload the sketch to a **real Uno over USB** from the app.
- **Settle in v1.1:**
  - installer size (~150–250 MB with the AVR toolchain);
  - code signing on Windows and macOS;
  - auto-update;
  - GPL notices for arduino-cli and avr-gcc;
  - slower WebGL on Linux.

## W8. Language: APPROVED 2026-12-20 (option A)

- **A. English only for v1 (recommended).** The iCodeJuniors courses are English-only for now (2026-12-12). Keep all site text in message files so French or Arabic can be added later.
- **B.** English + a second language from day one.

## W9. Visual identity: DECIDED 2026-12-20

**Direction (built 2026-12-20):** the bench is a green self-healing cutting mat; jumper wires are red for power, black for GND, bright colours for signals; paper `#EEF2EF` panels, slate ink `#17262B`, jumper yellow `#F5C518` as the one action colour; Atkinson Hyperlegible Next (text) and Mono (code), Bricolage Grotesque for lesson titles; the parts drawer runs under the bench.

The site gets its **own** name, look and 3D style. It does not copy the reference site's branding, layout or text.

- **Name (user, 2026-12-20):** **iCodeJuniors**.
- **Style (user, 2026-12-20):** its **own** style. It does not copy the iCodeJuniors app's colours and fonts; a new design is made for the site.
- **Sections for v1:** only the course and the workbench (the default; not confirmed by the user yet).

---

## Build order

1. ✅ 2026-12-20 Scaffold Next.js + R3F, check the static export. (Vercel: the user connects the repo.)
2. ✅ 2026-12-20 Pin-state model + wiring engine (click pin → pin, connection checks), tested without 3D: `lib/sim/` (parts, circuit, runtime, devices) and `lib/course/wiring.ts`, `npm test`.
3. ✅ 2026-12-20 3D bench: Uno model, the 8 part models at fixed spots on the standard bench, parts drawer, click-to-wire jumper wires (colour by role, nearest GND for "Wire it for me"), wiring checklist and problems, Code tab, top view, full screen. Then (3b, after review): drag to move and R to rotate parts, half-size breadboard with rails (one wire per Uno pin), studio lighting and detailed models.
4. ✅ 2026-12-20 Parts working on the bench: every part responds to the running sketch (LED and RGB glow, buzzer sound and rings, servo arm, OLED pixels in the real Adafruit font, the Uno's L and TX LEDs) and the inputs work by hand (hold the button, drag the knob, hand over the sensor) or from the side panel. Each part works only when wired right.
5. Lesson engine: ✅ 2026-12-20 Run / Stop with each lesson's scripted behaviour (`lib/course/behaviours.ts`, tested per lesson), Serial Monitor tab, Sound on/off, Run blocked by wiring errors. ✅ Lesson steps with "Show me" and "Wire this one for me".
6. Lessons 1–11 + free build. ✅ 2026-12-20 Free build ("Your own" in the lesson menu): parts tray under the bench (up to 4 of each module, one breadboard), add / move / remove parts, the same wiring checks, run any lesson's sketch once its wires are in (it drives the first part of each kind; more parts share a pin through the breadboard), saved in the browser and kept apart from the lesson bench.
7. Polish (sound, accessibility, mobile fallback), then release v1.0. ✅ 2026-12-20 polish: wires list with both ends named and a keyboard way to add and remove wires, status line read out by screen readers, colour-blind-safe signal wires (Okabe–Ito, no red or green) with hover labels, the lesson panel as a sheet on small screens, a first-visit tour, pins' hit boxes no longer drawn. Still open: release v1.0 (import the repo on Vercel).
