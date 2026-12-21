# iCodeJuniorsAdvanced: the desktop app plan

Written 2026-12-21. Nothing here is built yet. Each step is done and approved before the next one starts.

## The decisions so far

- **The web app stays as it is today**: fixed lessons, the free build, the assembly page. None of the steps below change it.
- **Every new feature goes into the desktop app**, iCodeJuniorsAdvanced, built with Tauri 2 (a Rust shell around our web pages).
- **Same repository.** The bench, parts, 3D models and wire router are shared by both apps, not copied.
- **The desktop app is open source under GPL-3.0-or-later**, like the rest of this public repository. The best engines are built straight into the app, all in one program: simavr (GPL-3.0-or-later), ngspice (BSD-3) and the ESP32 QEMU library (GPL-2.0) are linked into the Rust core. The other tools (arduino-cli, avrdude, Freerouting) stay separate programs because they are programs, not libraries. Every licence text ships with the app, and the app offers its source.
- **Licence clearance for QEMU + simavr in one program is owned by Mina** (decided 2026-12-21). QEMU is GPL-2.0 only and simavr is GPL-3.0-or-later, and as published those two licences cannot be combined in one distributed program. This must be cleared before the first release that contains F2. It is a release blocker, not a build blocker.
- **The repository has no LICENSE file yet.** A public repo without one is "all rights reserved", not open source. Mina adds `LICENSE` (GPL-3.0-or-later) and a `license` field in each `package.json` before the first release.
- **Big downloads** (board toolchains, QEMU) are fetched on first use, not put in the installer.
- **A general simulator, not a lesson player.** The app has to run any Arduino project with any circuit, not only our robot and lessons. So each emulated board passes a test suite that covers every peripheral (pins, every timer and PWM pin, every serial port, ADC, interrupts, I²C, SPI, EEPROM). Each test sketch is run on the real board and in the app, and their outputs must match. Lessons are extra checks on top of that suite, not the proof.
- **Use tools that already do the job; write as little emulator code as we can.** Where a library has a gap, we fill it with configuration or a small model, not a fork of the library.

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

## Phase C: a real circuit engine

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| C1 | The circuit engine in the Rust core: voltages and currents for any circuit on the bench (steady state) | ngspice (BSD-3) as a shared library (`libngspice`), linked into the Rust core through its C interface; a netlist written from our `Circuit` | A voltage divider of any two resistors reads the right voltage, for any values |
| C2 | Time: capacitors charging, RC delays, filters | ngspice transient analysis | An RC circuit's voltage rises over the right time |
| C3 | Measuring tools: a multimeter (V, A, Ω) and an oscilloscope with a plot | Our UI; `uPlot` or `webgl-plot` for the traces | Probing a capacitor shows its charge curve |
| C4 | More parts with real models: diodes, transistors (NPN/PNP, MOSFET), op-amps, regulators, motors | SPICE models (from makers' model files and ngspice's own) | A transistor switches a motor the way it does on the bench at home |
| C5 | Mistakes you can see: an LED without a resistor burns, a short warns, too much current warns | Currents from ngspice; our effects in the 3D bench | An LED straight on 5 V goes dark with smoke, and the panel says why |

## Phase D: the student's real code, on an emulated Uno

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| D1 | A code editor with Arduino highlighting, line numbers, errors underlined | Monaco editor (`@monaco-editor/react`) | A sketch can be written, saved with the project, and errors point at their line |
| D2 | Compile on the computer: a "Verify" button that compiles and shows errors | `arduino-cli` as a Tauri sidecar (`tauri-plugin-shell`); the `arduino:avr` core installed on first use | Blink compiles to a `.hex` file; a typo shows the compiler's error on the right line |
| D3 | Run the compiled code on an emulated ATmega328P (the Uno's chip), in a Rust background thread | `simavr` (GPL-3.0-or-later, C) linked into the Rust core; its `atmega328p` core ships ready | The compiled Blink sketch blinks the LED on the bench at the right speed |
| D4 | The Uno's pins joined to the bench: digital in/out, PWM, analog inputs, `tone()`, the Servo library's pulses | simavr's IRQ callbacks on each port pin and its ADC input; our bench devices | The Uno test suite (see the decisions) gives the same output in the app as on a real Uno, and today's Uno lessons run from their real code |
| D5 | Chip and circuit together: the Uno's pins drive the Phase C circuit, and the circuit's voltages are what the Uno reads; too much current on a pin warns | simavr and ngspice in the same Rust process, joined by direct function calls: each Uno pin is an ngspice `external` voltage source (the `GetVSRCData` callback) fed from simavr's pin callbacks, and node voltages go back into simavr's ADC. Our code only does the timing: it runs the chip and the circuit in step | `analogRead` of a divider and an LED's brightness through any resistor come out right |
| D6 | Real Serial Monitor: the chip's serial port, at its baud rate, both ways | simavr UART callbacks; our Serial card | `Serial.println` and typed commands work as on a real Uno |
| D7 | Libraries students use: installed by name, compiled with the sketch; I²C and SPI parts answering on the bus (OLED, MPU-6050, …) | `arduino-cli lib install`; simavr TWI/SPI; our device models | An OLED sketch using Adafruit's library draws on the bench screen |
| D8 | Code help: completion, hover help, go to definition | `arduino-language-server` + `clangd` (shipped with arduino-cli setups), joined to Monaco | Typing `digitalW` offers `digitalWrite` |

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
| F1 | The Mega 2560 emulated: its extra ports, 4 serial ports, bigger flash | `simavr`'s `atmega2560` core, which ships ready: ports A–L, UART0–3, Timers 0–5, ADC, TWI, SPI, EEPROM, watchdog, analog comparator. No config file of ours | The Mega test suite gives the same output in the app as on a real Mega: all 6 timers and 15 PWM pins, all 4 serial ports, 16 analog inputs, external and pin-change interrupts. Then the robot's Mega sketches run from their real code |
| F2 | ESP32, ESP32-S3 and ESP32-C3 emulated: CPU, memory, serial, GPIO, ADC, PWM (LEDC), I²C, SPI, RMT (NeoPixels), timers; no camera, no Bluetooth, no DAC, no touch, WiFi only to fixed test networks | lcgamboa's QEMU fork, branch `picsimlab-esp32` (GPL-2.0; it is what PICSimLab and Velxio use), built as `libqemu` and linked into the Rust core next to simavr and ngspice (see the licence decision). Downloaded on first use. Espressif's own QEMU is **not** enough: it has no GPIO matrix, I²C or ADC | The ESP32 test suite gives the same output as a real board, and `esp_identity` prints to the Serial card |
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
| H2 | Today's lessons in the desktop app, running from their real code | Phases D and F | Every Uno lesson passes from its real sketch |
| H3 | Settings, help, offline use | Our UI | The app works with no internet once the toolchains are installed |

## Phase I (later version): parts and boards users bring in

| Step | What it builds | Library or tool | Done when |
|---|---|---|---|
| I1 | Import a part's drawing: KiCad symbol, footprint and 3D model | KiCad file formats (`.kicad_sym`, `.kicad_mod`, STEP/WRL converted to glTF for the bench) | A part from a KiCad library appears on the bench and on the PCB |
| I2 | Import a part's electrical model | SPICE `.lib`/`.subckt` files from the maker, run by the Phase C ngspice engine | An imported op-amp's makers' model gives the datasheet's gain |
| I3 | Parts with their own behaviour (sensors, displays, chips on I²C/SPI/UART) | A parts API of our own, in the spirit of Wokwi's custom chips: a small JS/WASM module per part that answers pin and bus events, run in a sandboxed worker | A user-written I²C temperature sensor answers `Wire.requestFrom` |
| I4 | Import a finished PCB as one part | KiCad `.kicad_pcb` / netlist read into our circuit | A user's own shield plugs onto the Uno and its circuit simulates |

## Risks to watch

- **D5 is the hardest step**: ngspice's `external` sources give us the joint, and with simavr and ngspice in one process it is a plain function call. But no ready project runs a chip and SPICE together in real time. `kisimavr` (simavr + ngspice `d_cosim`, GPL) shows it can be done accurately, but it runs slower than real time, so we use it as a reference to read, not as our tool. Phase C should keep this in mind (the engine must be able to re-solve quickly when a pin changes), even though the chip comes later.
- **F2 (ESP32 in the simulator) can only be partial**: no camera, no Bluetooth, limited WiFi. Uploading to a real ESP32 (E4) works fully. The lcgamboa fork is one person's project: before F2, check how much of the ESP32-S3 it covers (its docs list peripherals for the ESP32 family, not per chip). Check also that it still builds against the current `esp32:esp32` core: sketches written for core 2.x can fail on 3.x. If it falls short, ask Wokwi about licensing their ESP32 engine (closed, paid).
- **One ESP32 at a time.** The lcgamboa `libqemu` keeps its state in global variables, so one program can run only one ESP32. With QEMU inside the app, a project with two ESP32 boards needs a fix to the library or a second instance loaded another way. Decide this before F2.
- **No emulator is perfect.** Before D3, list what simavr does not simulate for the 328P and 2560 (check in particular timer input capture, I²C/SPI in slave mode, and the output compare modulator; kisimavr reports simavr's I²C and SPI as master-only). A sketch or library that needs a missing piece will not run correctly. The app should detect when a sketch touches those registers and say so, never fail silently.
- **F1, checked 2026-12-21**: simavr's `sim_mega2560.c` sets up ports A–L, UART0–3, Timers 0–5, ADC, analog comparator, TWI, SPI, EEPROM and watchdog, so the Mega needs no config of ours. avr8js (MIT) was the first choice when the app was not going to be GPL; it also runs the Mega, but needs a hand-written Mega config, so it is no longer needed.
- **Size**: the ESP32 toolchain is several hundred MB, so it is downloaded only when a student picks an ESP32.
