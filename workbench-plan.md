# Robotics Lab workbench plan

Discussion started 2026-12-20. Goal: a website with a 3D workbench (like the reference site's "Workbench") where students wire an **Arduino Uno** to parts and run guided missions.

v1 is a **proof of concept**: a new, Uno-native Arduino course, tested on the bench. After testing, the user decides the next direction (for example porting the iCodeJuniors robot track, a robot car, or more parts).

`../icode-kids` is read-only source material; nothing is written there.

| # | Point | Status |
|---|---|---|
| W1 | Which course runs on the bench | ✅ DECIDED 2026-12-20: option D, a new Uno course |
| W2 | Lesson list for v1 | ✅ APPROVED 2026-12-20 (all 11 lessons approved 2026-12-20) |
| W3 | Standard bench (parts + pin map) | ✅ APPROVED 2026-12-20 |
| W4 | Code style | ✅ APPROVED 2026-12-20: plain Arduino |
| W5 | How v1.0 simulates (code is read-only) | ✅ APPROVED 2026-12-20: option A, scripted behaviour per lesson |
| W6 | Stack and hosting | ✅ DECIDED 2026-12-20: Next.js on Vercel |
| W7 | v1.1: editing code in a Tauri desktop app | ✅ DECIDED 2026-12-20 (direction), details later |
| W8 | Language | ✅ APPROVED 2026-12-20: option A, English only for v1 |
| W9 | Visual identity | ✅ DECIDED 2026-12-20: name "iCodeJuniors", its own style |
| W10 | Robot assembly page | ✅ DECIDED 2026-12-20: hidden `/assembly` page, robot lessons on the bench (build steps A1–A6) |
| W11 | One bench engine, tidy wires, parts panel, robot parts in free build | ✅ DECIDED 2026-12-21 (user's 7 issues), steps B1–B6 |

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

Lessons 1–3 approved 2026-12-20. Lessons 4–11 approved 2026-12-20.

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

## W10. Robot assembly page: DECIDED 2026-12-20

The iCodeJuniors robot's build guide (version 0.1.0 and later) lives on this site, apart from the Uno course.

- **Page:** `/assembly`. No link points to it anywhere on the site, and it asks search engines not to list it
  (`robots: noindex, nofollow`).
- **Later:** sign-in with Clerk and user privileges; only users with the **assembly** privilege may open the page.
  The site is a static export, so the content must then be served from behind the sign-in check, not as public files.
  Until then all assembly content stays in `content/assembly/` and `lib/assembly/`, so it can move in one piece.
- **One address, a version picker:** opens on the newest version; `?v=0.1.0` opens another. Each version is a folder
  `content/assembly/<version>/`. A later version starts from the previous robot and shows what is swapped or added.
- **One growing robot:** each lesson keeps the parts and wires of the lessons before it and adds its own; it grows
  with each version.
- **Lessons with code and Run:** each lesson has wiring steps on the bench (checks, "Wire it for me"), its test sketch
  and Run. Run acts out the test like the Uno lessons (W5 option A): the robot's boards are simulated by scripted
  behaviours that drive the parts and print what the real test prints in the Serial Monitor.
- **Every board and part on the bench:** Arduino Mega 2560, Arduino Uno + 2.4" TFT shield, ELEGOO ESP32-S3 camera
  module, 2 × MX1508, 4 TT motors with wheels, LTI line board, HC-SR501 PIR, GY-521, 3 buttons, WS2812, speaker +
  2N2222, 2 × MINI560, 7.4 V pack + switch, capacitors, resistors, 2 full-size breadboards (plus the SG90 and HC-SR04
  already here). The wiring engine knows the Mega and ESP32-S3 pins.
- **Source of the robot files:** the robot project (`../icode-kids/iCodeJuniorsV1/<version>/`: sketches, library,
  wiring) stays the source. A script copies what the lessons need into this site on each build; nothing is written
  back there. The sketch check compiles each sketch for its own board (Mega, Uno or ESP32-S3).
- **Not affected:** the Uno course and the home page bench; W1 (Uno-only course) stays as it is.
- **Every future guide is written here** (rule, 2026-12-21): for 0.1.0 and every later version, any new guide lesson
  or page goes in `content/assembly/`. The robot project only points to this page; it keeps its sketches, libraries,
  firmware and docs as the source.
- **Not yet lessons here** (from the robot project's old guide plan; lesson 17 points to its docs for now): setup of the
  Arduino IDE, board packages and every library; firmware, the 25 examples and debug helpers; the app and robot checks
  E1–E33 (`end-to-end.md`).

### Assembly 0.1.0 lessons

| # | Lesson | Test sketch |
|---|---|---|
| 1 | Power: battery, switch, both 5 V converters | none (meter) |
| 2 | Battery level | `mega_battery` |
| 3 | Buttons, light, speaker | `mega_buttons_led_speaker` |
| 4 | Servo | `mega_servo` |
| 5 | Sonar | `mega_sonar` |
| 6 | Line board | `mega_line` |
| 7 | Motion sensor (PIR) | `mega_pir` |
| 8 | Gyro | `mega_gyro` |
| 9 | Motors (wheels lifted) | `mega_motors` |
| 10 | Screen | `uno_tft` |
| 11 | Touch | `uno_touch` |
| 12 | SD card | `uno_sd` |
| 13 | Brain check | `esp_identity` |
| 14 | Camera | `esp_camera` |
| 15 | Brain ↔ body link | `link_brain_esp` + `link_brain_mega` |
| 16 | Body ↔ screen link | `link_screen_uno` + `link_screen_mega` |
| 17 | Final firmware: the robot is complete | `BodyFirmware`, `ScreenFirmware`, brain firmware |

### Assembly build steps (each approved by the user)

- A1. ✅ 2026-12-20 (approved) Plan entry (this section) and the `/assembly` page with the version picker: `app/assembly/`,
  `components/assembly/AssemblyPage.tsx`, `lib/assembly/versions.ts`, `content/assembly/0.1.0/README.md`.
- A2. ✅ 2026-12-20 (approved) Mega and ESP32-S3 pins in the wiring engine, and the pins of every new part:
  `lib/sim/robotParts.ts` (registered for `getPart`, kept out of the course's parts tray) and new checks in
  `lib/sim/circuit.ts`: two supplies joined, a power input's voltage too high / too low, 5 V reaching a 3.3 V pin,
  motors only on a driver's outputs, reversed electrolytic capacitors, sockets covered by a shield, I²C on any board.
  Test: the whole 0.1.0 robot, wired as in `wiring.md`, gives no problem (`lib/sim/__tests__/robotParts.test.ts`).
  Two checks also reach the course bench: joining the Uno's 5V and 3.3V is now an error, and the sonar or the servo
  on 3.3 V is a "too low" warning.
- A3. ✅ 2026-12-20 (approved) 3D models of every new board and part. User decision 2026-12-20: **small parts plug into
  the breadboard** like the real build: their legs go into holes and that connects them, with no jumper wire
  (resistors, capacitors, 2N2222, buttons, WS2812, GY-521, MX1508, MINI560). Boards, sensors on cables, the servo,
  motors, battery, switch and speaker stay on the mat with jumper wires. Order: 3a legs in holes in the wiring engine ·
  3b pin and hole positions · 3c models · 3d a robot bench on `/assembly` showing the whole 0.1.0 robot. All four done: 125 tests, lint, types and build pass; checked in the browser.
  **Versions:** 0.1.0 is the breadboard test build; when the PCBs are made, the next version shows the PCBs in their
  place and gets its own entry in the version picker (each version has its own parts and bench).
- A4. ✅ 2026-12-20 (approved) Run for the robot: the simulated Mega, screen chip and ESP32-S3
  driving the parts. 4a the engine runs several boards at once (`lib/sim/runtime.ts`: a core per board, board
  profiles in `lib/assembly/boards.ts`, Serial Monitor send line, serial links between boards byte by byte, RESET
  pins, simple resistor dividers); the Uno course is the one-board case, unchanged · 4b robot devices
  (`lib/assembly/devices.ts`: battery + switch, MINI560, MX1508 + TT motors, line board, PIR, GY-521, buttons,
  WS2812, speaker through the 2N2222, TFT) and libraries (`lib/assembly/libraries.ts`: Wire, NeoPixel, MCUFRIEND
  TFT) · 4c proof sketches ported line by line (`lib/assembly/sketches/v010.ts`): mega_battery, mega_motors,
  link_screen_mega + link_screen_uno · 4d Run panel under the bench: test picker, Run/Stop, hands (switch,
  battery level, line, PIR, gyro turn, sonar distance), Serial Monitor per board. The other sketches, and the
  touch, microSD, camera and WiFi libraries, are ported with their lessons in A5.
- A5. Lessons 1–17: text, wiring, code and Run, a few at a time; the copy script.
  - 🔄 2026-12-20: lessons 1–9 done (text, wiring, sketch, Run, checked on the bench).
  - 🔄 2026-12-21: lessons 10–12 done (Uno: TFT, touch, SD). The shield's touch plates are resistors between the Uno's
    pins (bench choice A2↔D8, A3↔D9); a pulled-up pin now counts as 5 V through 35 kΩ, not a hard 5 V. Touch the
    bench screen to press it; microSD card in/out in the Run panel.
  - 🔄 2026-12-21: lessons 13–17 done. ESP32-S3: ESP chip info, esp_camera (checks the ESP32-S3-EYE pins and the
    ribbon), WiFi access point, Serial.printf; brain link through the 1 k / 2 k divider. Lesson 17 (final firmware)
    is text only: the bench doesn't run the firmware. The lesson text renderer now does *italic* (course lesson 6 too).
    All 17 lessons written and run on the bench.
  - ✅ 2026-12-21 (approved).
- A6. Final check: every sketch compiles for its board, lesson code matches the files, tests, phone view.
  - 🔄 2026-12-21: `npm run check:sketches` (or `-- --assembly`) now compiles all 17 robot sketches for their boards
    (Mega, Uno, ESP32-S3: all OK), checks each lesson's sketch markers, that every sketch is shown, and that the
    copies equal the robot project. Tests, lint, build OK. Phone: header fitted to 390 px (not seen at phone size:
    the browser window could not be resized).
  - ✅ 2026-12-21 (approved). W10 assembly guide A1–A6 complete.
- A7. Same look as the course page: toolbar (lesson, version, Run/Stop, Sound, Build it for me, Start over, Top view, Full screen), bench with status line, side panel with Lesson / Code / Serial Monitor tabs, resizable, phone sheet. Shared `components/bench/ui.tsx` (ToolButton, PanelResizer).
  - ✅ 2026-12-21 (approved).

---

## Build order

1. ✅ 2026-12-20 Scaffold Next.js + R3F, check the static export. (Vercel: the user connects the repo.)
2. ✅ 2026-12-20 Pin-state model + wiring engine (click pin → pin, connection checks), tested without 3D: `lib/sim/` (parts, circuit, runtime, devices) and `lib/course/wiring.ts`, `npm test`.
3. ✅ 2026-12-20 3D bench: Uno model, the 8 part models at fixed spots on the standard bench, parts drawer, click-to-wire jumper wires (colour by role, nearest GND for "Wire it for me"), wiring checklist and problems, Code tab, top view, full screen. Then (3b, after review): drag to move and R to rotate parts, half-size breadboard with rails (one wire per Uno pin), studio lighting and detailed models.
4. ✅ 2026-12-20 Parts working on the bench: every part responds to the running sketch (LED and RGB glow, buzzer sound and rings, servo arm, OLED pixels in the real Adafruit font, the Uno's L and TX LEDs) and the inputs work by hand (hold the button, drag the knob, hand over the sensor) or from the side panel. Each part works only when wired right.
5. Lesson engine: ✅ 2026-12-20 Run / Stop with each lesson's scripted behaviour (`lib/course/behaviours.ts`, tested per lesson), Serial Monitor tab, Sound on/off, Run blocked by wiring errors. ✅ Lesson steps with "Show me" and "Wire this one for me".
6. Lessons 1–11 + free build. ✅ 2026-12-20 Free build ("Your own" in the lesson menu): parts tray under the bench (up to 4 of each module, one breadboard), add / move / remove parts, the same wiring checks, run any lesson's sketch once its wires are in (it drives the first part of each kind; more parts share a pin through the breadboard), saved in the browser and kept apart from the lesson bench.
7. Polish (sound, accessibility, mobile fallback), then release v1.0. ✅ 2026-12-20 polish: wires list with both ends named and a keyboard way to add and remove wires, status line read out by screen readers, colour-blind-safe signal wires (Okabe–Ito, no red or green) with hover labels, the lesson panel as a sheet on small screens, a first-visit tour, pins' hit boxes no longer drawn. Still open: release v1.0 (import the repo on Vercel).

## W11. One bench engine, tidy wires, parts panel, free build with robot parts: DECIDED 2026-12-21

From the user's review of the finished robot (7 issues). Applies to the course page and `/assembly` alike.

Decisions (user, 2026-12-21):
- **Wires:** a wire between two holes of the same breadboard lies **flat** on it, with right-angle bends (pre-cut
  jumper style). Wires to boards and modules run **low and routed**, grouped in bundles that go **around parts, never
  over them**. No wire ends on a part that sits on a breadboard: wires go into the breadboard.
- **No overlaps:** no part overlaps another (resistors included); the engine checks it.
- **Holes:** breadboard holes and board places may change only **with the user's OK per change**; lesson text follows.
  Board pins (D4, A15, …) never change.
- **MX1508:** its motor outputs plug into the breadboard too (headers on both sides); each motor's wires go into those
  columns' holes.
- **TT motors:** the wires end in the motor's plug, visible (today the plug is under the wheel: a bug).
- **Parts list:** moves to a **panel on the left**: resizable, collapsible to the left. The right-hand panel (lessons)
  becomes collapsible too (to the right). Free build's + Add tray lives in the left panel. Both pages.
- **Left panel details:** free build's + Add buttons live in it (the bottom strip goes, both pages). On phones a
  "Parts" toolbar button opens it as a second sheet; one sheet open at a time.
- **bb1 ↔ bb2 wires:** lie flat across both breadboards and the gap (long pre-cut jumper); the breadboards sit close.
- **MX1508 spacing:** picked by us (inputs in row A, outputs across the middle gap); the user adjusts their module.
- **TT motor plug:** moves behind the motor so it is visible; the jumpers end in it.
- **Wire ends under a module** (MX1508 B10–B15/B20–B25, MINI560 C35/C37/C45/C47, gyro B5–B11) count as issue 2: an
  engine check lists them with the overlaps; each hole change goes to the user (B2).
- **One engine:** the course bench and the robot bench merge into one bench engine used by both pages.
- **Free build:** offers every part and board (Mega, Uno + TFT, ESP32-S3, 830 breadboard, motors + MX1508, servo,
  sonar, line, PIR, gyro, buttons, WS2812, speaker, battery, switch, MINI560, resistors, capacitors…). Run can pick
  an Uno lesson sketch or a robot test sketch, for the board it runs on.
- **B5 decisions (2026-12-21):** every part only in the **course page's** Free build (the assembly page stays lessons
  only). The bench starts with the Uno, which can now be removed; Mega, Uno and ESP32 can be added, one of each.
  Run: each board on the bench gets its own sketch (Uno lesson or robot test sketch); Run starts them all together,
  so linked boards (Mega ↔ Uno) talk.
  More (2026-12-21): parts with legs are dropped on a breadboard and snap to the nearest free holes (refused if they
  would overlap or share a hole). The mat is course size until a robot part is added, then robot size. Up to 4 of
  each breadboard; the TFT shield only onto a Uno and removed with it. Boards run as if on USB; motors and servos
  still need the battery wired.
  - 2026-12-21: done. Tray offers every part (`lib/bench/free.ts`: `TRAY_PARTS`, `freeMat`, `snapPlug`); store: removable
    Uno, shield onto the Uno, drag to plug/unplug legs (830 board only); Run: `freeSimulation` + per-board pickers
    (Uno lessons or robot tests), RobotRunner also lights the course parts. Checked in the browser. Approved by the user.

Steps (each approved before the next):
- B1. Motor plug fix + left parts panel + collapsible panels (both pages).
  - ✅ 2026-12-21 (approved).
- B2. Hole changes: list each proposed change (overlaps, MX1508 outputs, shorter wires), user OKs each; lessons follow.
  - 2026-12-21: engine check `lib/bench/footprint.ts` (overlaps, wire ends under a part, holes used twice). Approved
    by the user, all 8: (1) bb1 4.7 kΩ C55→TN47; (2) bb2 2 kΩ A61→TN50, ESP RX wire D61; (3) 470 µF bb1 TP13/TN13,
    bb2 TP17/TN17; (4) MINI560 input wires A35/A37/A45/A47; (5) MX1508 legs row C (cols 10–15, 20–25), outputs row H
    (H11–H14, H21–H24), motor wires J11–J14, J21–J24; (6) gyro legs J5–J12 (body over bb2's bottom rails), wires
    F5/F6/F7/F8/F11; (7) WS2812 VDD/GND wires D41/D42; (8) speaker + wire E55.
  - 2026-12-21: all 8 applied (robot010.ts, MX1508 output legs + model, lessons 8 and 9 text); the check runs after every lesson in a test. ✅ approved 2026-12-21.
- B3. One bench engine (merge course and robot scenes; course page unchanged in behaviour).
  - 2026-12-21 (user): the assembly page lets you drag parts and turn them (R) like the course; plugged parts and
    wires follow their breadboard; "Start over" puts everything back. Runners stay two until B5.
  - 2026-12-21: done. One scene `components/bench/Bench3D.tsx` (both pages; BenchScene and RobotBench are thin
    wrappers), one pin map `lib/bench/pins.ts`, one part drawer `scene/AnyPart.tsx`, runners give `liveOf()`.
    Robot models moved to `components/bench/scene/`. Checked in the browser on both pages. ✅ approved 2026-12-21.
- B4. Wire routing: flat breadboard jumpers, low routed bundles around parts; overlap check. Done: `lib/bench/routing.ts` (tested), used by the one engine on both pages. ✅ approved 2026-12-21.
- B5. Free build with every part; Run picks a sketch for its board.
- B6. Checks: tests, sketch check, lint, build, browser on both pages.


2026-12-21: Free build limits confirmed. Breadboards: up to 4 (already in code). Screen shield: one only (kept, the shield sits on the one Uno).
2026-12-21: Free build Run: Uno lessons only; robot test sketches removed. Mega and ESP32 have nothing to run for now (user will say in the next version).
2026-12-21: Free build Parts tray has a search box (name and summary, every word must match). Free build only; lesson and assembly lists have none.
2026-12-21: Breadboard hole flicker fixed: camera near 0.1 -> 1 cm (Bench3D), holes and rail grooves drawn with polygon offset (kit hole(), onTop()).
2026-12-21: Real parts (user-approved hole changes). From the robot project's kicad/part-dims.md: MX1508 24.7 × 21 mm, motor pads row C / IN1–IN4 row G (#1 cols 15–18, #2 cols 25–28), + − soldered wires to TP3/TN3, TP4/TN4; MINI560 30 × 18 mm on the mat with 4 soldered wires (brain OUT+ → I37, OUT− → TN10; body OUT → bb2 rails); GY-521 20 × 15.7 mm, pins J12 (VCC) … J5 (INT), board over the bottom rails. ESP32-S3 module: size estimated from photos, CHECK. Router: cells next to parts cost a lot instead of blocking (no straight fallback wires). registerParts replaces a re-registered part (dev reload).
2026-12-21: Selection pill (both pages): over a selected part/board (name, Rotate, Remove in free build), over a clicked wire (ends, the lesson's purpose, Remove), over a clicked wire end on a pin or hole (+ Move this end). Rotate / Remove this part / Remove this wire left the toolbar.
2026-12-21: W12 tidy wires. Router (lib/bench/routing.ts): no two wires in each other (side-by-side tracks on the mat, on breadboard lanes and columns, no stacking); a later wire arches over an earlier one where they cross (about 3 mm up, 1 cm long, arches close together merge); wires go around parts and breadboards on the mat, never under; flat wires never under a plugged part (or over it when boxed in); wires from pins on plugged parts (MX1508 + −) come off the module onto the board; mat wires leave and arrive straight; full corridors are re-routed. Re-route on drop (Bench3D routes the settled placements). One builder, lib/bench/benchRoutes.ts, used by the bench and by the whole-robot test (robotRouting.test.ts: under, overlap checks). Layout: MINI560s to z −8 and turned (input side towards breadboard 1's power rails), motors 1 cm back (z −13.5), to leave a wire corridor between them.
2026-12-21: Code and Serial tabs (both pages): dark rounded cards (components/bench/Consoles.tsx). Serial: one entry per printed line, its sketch time (grey) and board name (orange) over the text; blank lines left out; all boards in one list on the assembly page, a board picker beside the send line; Clear under the card. Runners keep the lines with their times (components/bench/serialLog.ts). Code: comments dimmed, sketch file name over each card.
2026-12-21: Power switch fixed (all pages): its two pins really join (on) or part (off) in the simulation (Simulation.setSwitch on its own copy of the circuit; the bench's checks see switches on). Each switch has its own on/off (Hands.switches); clicking it no longer turns the battery off. The battery pack keeps its own On/Off. Lesson texts say 'power switch'.
