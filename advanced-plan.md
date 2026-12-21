# iCodeJuniorsAdvanced: the desktop app plan

Written 2026-12-21. Nothing here is built yet. Each step is done and approved before the next one starts.

## The decisions so far

- **The web app stays as it is today**: fixed lessons, the free build, the assembly page. None of the steps below change it.
- **Every new feature goes into the desktop app**, iCodeJuniorsAdvanced, built with Tauri 2 (a Rust shell around our web pages).
- **Same repository.** The bench, parts, 3D models and wire router are shared by both apps, not copied.
- **GPL tools** (arduino-cli, avrdude, QEMU, Freerouting) are run as separate programs next to the app ("sidecars"), never built into it. Their licence texts ship with the app, and the shipped license and source notice need a legal check before the first release.
- **Big downloads** (board toolchains, QEMU) are fetched on first use, not put in the installer.

## Phase A: one repository, two apps

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| A1 | Workspace layout: `packages/core` (simulator, bench, parts, router), `apps/web` (today's site), `apps/desktop` | npm workspaces | The web app builds and every test passes from its new place, with no change a user can see |
| A2 | Move the shared code into `packages/core` | (plain refactor) | `apps/web` only imports the core; tests, lint, build, sketch check all pass |
| A3 | The desktop shell: a window showing the bench, opened from a desktop icon | Tauri 2 (`create-tauri-app`), Rust toolchain, Next.js static export (`output: "export"`) | `npm run desktop` opens the app and the free build works inside it |
| A4 | Installers and updates | Tauri bundler (Windows `.msi`/`.exe`, macOS `.dmg`, Linux `.AppImage`/`.deb`), `tauri-plugin-updater`, GitHub Actions `tauri-action` | A signed installer is built in CI, and an installed app sees a newer version |
| A5 | Code signing | Windows Authenticode certificate, Apple Developer ID and notarization | Installing gives no "unknown publisher" warning |

## Phase B: projects and a free parts library

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| B1 | Save and open projects as files (bench, wires, code), recent projects list | `tauri-plugin-fs`, `tauri-plugin-dialog` | A project saved, closed and opened again is the same |
| B2 | Any number of parts, with values you can edit: resistors (E12/E24 values), capacitors, LEDs (colours), buttons, potentiometers | Our part definitions in `packages/core` | A student places 10 resistors and 5 capacitors and sets each value |
| B3 | A parts library panel with search and categories | Our own UI (the free build's search box grown up) | Every part can be found by name, category or value |

## Phase C: the student's real code, on an emulated Uno

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| C1 | A code editor with Arduino highlighting, line numbers, errors underlined | Monaco editor (`@monaco-editor/react`) | A sketch can be written, saved with the project, and errors point at their line |
| C2 | Compile on the computer: a "Verify" button that compiles and shows errors | `arduino-cli` as a Tauri sidecar (`tauri-plugin-shell`); the `arduino:avr` core installed on first use | Blink compiles to a `.hex` file; a typo shows the compiler's error on the right line |
| C3 | Run the compiled code on an emulated ATmega328P (the Uno's chip), in a background worker | `avr8js` (MIT) | The compiled Blink sketch blinks the LED on the bench at the right speed |
| C4 | The Uno's pins joined to the bench: digital in/out, PWM, analog inputs, `tone()`, the Servo library's pulses | `avr8js` ports, timers, ADC; our bench devices | Today's Uno lessons run from their real code, not the hand-written copies |
| C5 | Real Serial Monitor: the chip's serial port, at its baud rate, both ways | `avr8js` USART; our Serial card | `Serial.println` and typed commands work as on a real Uno |
| C6 | Libraries students use: installed by name, compiled with the sketch; I²C and SPI parts answering on the bus (OLED, MPU-6050, …) | `arduino-cli lib install`; `avr8js` TWI/SPI; our device models | An OLED sketch using Adafruit's library draws on the bench screen |
| C7 | Code help: completion, hover help, go to definition | `arduino-language-server` + `clangd` (shipped with arduino-cli setups), joined to Monaco | Typing `digitalW` offers `digitalWrite` |

## Phase D: a real circuit engine

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| D1 | The circuit engine running in a background worker: voltages and currents for any circuit on the bench (steady state) | ngspice (BSD-3) compiled to WebAssembly with Emscripten, the way EEcircuit does it; a netlist written from our `Circuit` | A voltage divider of any two resistors reads the right voltage, for any values |
| D2 | Time: capacitors charging, RC delays, filters | ngspice transient analysis | An RC circuit's voltage rises over the right time |
| D3 | Measuring tools: a multimeter (V, A, Ω) and an oscilloscope with a plot | Our UI; `uPlot` or `webgl-plot` for the traces | Probing a capacitor shows its charge curve |
| D4 | Chip and circuit together: the Uno's pins drive the circuit, and the circuit's voltages are what the Uno reads | Our own joining code: the circuit is solved again when a pin changes, plus small time steps for analog parts | `analogRead` of a divider and an LED's brightness through any resistor come out right |
| D5 | More parts with real models: diodes, transistors (NPN/PNP, MOSFET), op-amps, regulators, motors | SPICE models (from makers' model files and ngspice's own) | A transistor switches a motor the way it does on the bench at home |
| D6 | Mistakes you can see: an LED without a resistor burns, a short warns, too much current on a pin warns | Currents from ngspice; our effects in the 3D bench | An LED straight on 5 V goes dark with smoke, and the panel says why |

## Phase E: real boards on USB

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| E1 | Find boards when plugged in: name and port ("Arduino Uno on COM5") | Rust `serialport` crate (USB vendor/product IDs: Arduino 2341, CH340 1A86, CP210x 10C4, FTDI 0403, Espressif 303A), checked every second | Plugging an Uno in shows it within 2 seconds; unplugging removes it |
| E2 | Upload to an Uno or Mega | `arduino-cli upload` (it runs avrdude) | Blink uploaded from the app blinks on the real board |
| E3 | Serial Monitor on the real board | Rust `serialport` crate, streamed to the Serial card | What the real board prints shows in the same card as the simulator's |
| E4 | ESP32 boards: compile and upload | `arduino-cli` with the `esp32:esp32` core (downloaded on first use); `espflash` Rust crate for uploading | A sketch uploaded to the ESP32-S3 module runs, and its output shows in the Serial card |
| E5 | Help for drivers and stuck boards | Our own help panel: CH340/CP210x driver links, "hold BOOT" instructions for the ESP32 | A board with no driver shows what to install |

## Phase F: more boards in the simulator

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| F1 | The Mega 2560 emulated: its extra ports, 4 serial ports, bigger flash | `avr8js` set up for the ATmega2560 (check first how far avr8js supports it) | The robot's Mega lesson sketches run from their real code |
| F2 | The ESP32-S3 emulated (only part of it: CPU, memory, serial, some pins; no camera, limited WiFi) | Espressif's QEMU fork (GPL), downloaded on first use and run as a sidecar | `esp_identity` runs in the app and prints to the Serial card |
| F3 | Optional: Raspberry Pi Pico | `rp2040js` (MIT) | A Pico Blink runs |

## Phase G: PCB designer

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| G1 | A schematic drawn from the bench's circuit | `tscircuit` (MIT) and its schematic layout | The bench's circuit shows as a tidy schematic |
| G2 | Board layout: board outline, footprints, placing parts, 2D and 3D views | `tscircuit`; KiCad symbol and footprint libraries (CC-BY-SA 4.0 + exception: keep the licence and attribution when shipping them) | Parts can be placed on a board with real footprints |
| G3 | Autorouting | `@tscircuit/capacity-autorouter` (MIT); optional stronger router: Freerouting (GPL, Java, run as a sidecar with its own Java runtime) through a Specctra DSN file | A small board is routed in one click with no crossings |
| G4 | Design checks and files to order a board: Gerbers, drill, BOM, pick-and-place | `tscircuit`'s exporters (check the exact packages when we get there) | The files open in a Gerber viewer and are accepted by a board maker |

## Phase H: finish

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| H1 | A toolchain manager: what is installed, its size, update or remove it | `arduino-cli core list/install/uninstall` | A student can free disk space or repair a toolchain |
| H2 | Today's lessons in the desktop app, running from their real code | Phases C and F | Every Uno lesson passes from its real sketch |
| H3 | Settings, help, offline use | Our UI | The app works with no internet once the toolchains are installed |

## Risks to watch

- **D4 is the hardest step**: no library joins a chip emulator to a SPICE engine. It has to be fast enough for real time.
- **F2 (ESP32 in the simulator) can only be partial**: no camera, limited WiFi. Uploading to a real ESP32 (E4) works fully.
- **F1**: how much of the ATmega2560 avr8js supports must be checked before that step.
- **Size**: the ESP32 toolchain is several hundred MB, so it is downloaded only when a student picks an ESP32.
