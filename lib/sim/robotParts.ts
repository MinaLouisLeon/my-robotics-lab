// The iCodeJuniors robot's boards and parts (assembly page, plan W10). Pure data, like parts.ts.
// Pin maps follow the robot project's wiring.md (version 0.1.0). These parts never reach the Uno
// course: they are registered for getPart() but are not in PARTS (the free-build tray).
//
// The SG90 servo and the HC-SR04 sonar are the course's own parts ("servo", "hcsr04").

import { makeBreadboardPins, registerParts, UNO, type PartDef, type PinDef } from "./parts";

const gnd = (id: string, internal = "gnd"): PinDef => ({ id, label: "GND", kind: "gnd", internal });

// ---------- boards ----------

const MEGA_PWM = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46]);
const MEGA_HINTS: Record<number, string> = {
  0: "RX0: also used by USB (Serial): keep it free.",
  1: "TX0: also used by USB (Serial): keep it free.",
  13: "Also lights the Mega's L LED.",
  14: "TX3: Serial3 sends here.",
  15: "RX3: Serial3 listens here.",
  16: "TX2: Serial2 sends here.",
  17: "RX2: Serial2 listens here.",
  18: "TX1: Serial1 sends here.",
  19: "RX1: Serial1 listens here.",
  20: "I²C SDA (data)",
  21: "I²C SCL (clock)",
};

export const MEGA: PartDef = {
  id: "mega",
  name: "Arduino Mega 2560",
  short: "Mega",
  group: "board",
  summary: "ATmega2560 · 5 V logic · 54 digital pins (15 PWM) · 16 analog inputs · 4 serial ports",
  logicVolts: 5,
  pins: [
    ...Array.from({ length: 54 }, (_, n): PinDef => ({
      id: `D${n}`,
      label: MEGA_PWM.has(n) ? `~${n}` : `${n}`,
      kind: "digital",
      pwm: MEGA_PWM.has(n),
      i2c: n === 20 ? "SDA" : n === 21 ? "SCL" : undefined,
      hint: MEGA_HINTS[n],
    })),
    ...Array.from({ length: 16 }, (_, n): PinDef => ({ id: `A${n}`, label: `A${n}`, kind: "analog" })),
    { id: "5V", label: "5V", kind: "power5v", hint: "Made by the Mega's own regulator: never join it to another 5 V supply." },
    { id: "3V3", label: "3.3V", kind: "power3v3" },
    { id: "VIN", label: "VIN", kind: "vcc", accepts: [7, 12], hint: "Battery in (7–12 V). No reverse-polarity protection: check + and − first." },
    gnd("GND1"),
    gnd("GND2"),
    gnd("GND3"),
    gnd("GND4"),
    gnd("GND5"),
    { id: "RESET", label: "RESET", kind: "reset" },
  ],
};

/** The robot's screen board: the Uno with its VIN socket in use (the battery powers it). */
export const UNO_SCREEN: PartDef = {
  ...UNO,
  id: "uno-screen",
  name: "Arduino Uno R3 (screen)",
  short: "Uno",
  logicVolts: 5,
  summary: "Runs the screen firmware: draws on the 2.4\" TFT shield and reads its touch and microSD card.",
  pins: [
    ...UNO.pins.map((p) => (p.id === "D0" ? { ...p, hint: "RX: the screen link from the Mega's D16 (TX2). Unplug it to upload by USB." } : p.id === "D1" ? { ...p, hint: "TX: the screen link to the Mega's D17 (RX2)." } : p)),
    { id: "VIN", label: "VIN", kind: "vcc", accepts: [7, 12], hint: "Battery in (7–12 V)." },
  ],
};

export const ESP_MODULE: PartDef = {
  id: "esp32",
  name: "ELEGOO ESP32-S3 camera module",
  short: "ESP32 module",
  group: "board",
  summary: "The brain: ESP32-S3 with WiFi and an OV3660 camera. 3.3 V pins; its 4-wire cable brings 5 V in.",
  logicVolts: 3.3,
  pins: [
    { id: "RX", label: "1 RX", kind: "in", maxVolts: 3.3, hint: "Cable pin 1 (GPIO3): a 3.3 V pin. 5 V from the Mega needs the 1 kΩ / 2 kΩ divider." },
    { id: "TX", label: "2 TX", kind: "out", hint: "Cable pin 2 (GPIO40): 3.3 V out, a valid HIGH for the Mega." },
    gnd("GND"),
    { id: "5V", label: "4 VCC 5V", kind: "vcc", accepts: [4.75, 5.5], hint: "Cable pin 4: the brain's own 5 V converter only." },
  ],
};

export const TFT_SHIELD: PartDef = {
  id: "tft",
  name: '2.4" TFT shield (touch + microSD)',
  short: "TFT shield",
  group: "outputs",
  summary: "320 × 240 colour screen with resistive touch and a microSD slot, pressed onto the Uno.",
  pins: [],
  mount: { board: "uno-screen", free: ["D0", "D1", "RESET", "VIN", "GND1", "GND2"] },
};

// ---------- power ----------

const BATTERY: PartDef = {
  id: "battery",
  name: "ELEGOO 7.4 V battery pack",
  short: "Battery",
  group: "wiring",
  summary: "Two Li-ion cells in series: 7.4 V (8.4 V full). Has its own protection.",
  pins: [
    { id: "+", label: "+", kind: "supply", volts: 7.4, hint: "7.4 V (8.4 V full): through the switch to the VBAT rail." },
    { id: "-", label: "−", kind: "gnd" },
  ],
};

const SWITCH: PartDef = {
  id: "switch",
  name: "Power switch",
  short: "Switch",
  group: "wiring",
  summary: "Passes the battery's power on to the circuit, or cuts it (≥ 3 A). The battery itself stays as it is.",
  pins: [
    { id: "1", label: "1", kind: "passive", internal: "sw", hint: "From battery +." },
    { id: "2", label: "2", kind: "passive", internal: "sw", hint: "To the VBAT rail." },
  ],
};

const MINI560: PartDef = {
  id: "mini560",
  name: "MINI560 5 V converter",
  short: "MINI560",
  group: "wiring",
  summary: "Makes 5 V (up to 5 A) from 5–20 V. The robot has two: one for the brain, one for the body.",
  pins: [
    { id: "IN+", label: "IN+", kind: "vcc", accepts: [5, 20], hint: "From the VBAT rail: a wire soldered to the + pad on the EN side (the input)." },
    gnd("IN-"),
    { id: "OUT+", label: "OUT+", kind: "supply", volts: 5, hint: "5 V out. Measure it (4.9–5.2 V) before connecting anything." },
    gnd("OUT-"),
    { id: "EN", label: "EN", kind: "passive", hint: "Leave open: the converter is on." },
  ],
  // no legs: its edge pads are not on the breadboard's 2.54 mm grid, so it lies on the mat with four soldered wires
};

const MX1508: PartDef = {
  id: "mx1508",
  name: "MX1508 motor driver",
  short: "MX1508",
  group: "actuators",
  summary: "Drives two DC motors from 2–10 V. IN1 / IN3 set the speed (PWM), IN2 / IN4 the direction.",
  pins: [
    { id: "+", label: "+", kind: "vcc", accepts: [2, 10], hint: "Motor power: the VBAT rail." },
    gnd("-"),
    { id: "IN1", label: "IN1", kind: "in", hint: "Motor A speed (PWM)." },
    { id: "IN2", label: "IN2", kind: "in", hint: "Motor A direction." },
    { id: "IN3", label: "IN3", kind: "in", hint: "Motor B speed (PWM)." },
    { id: "IN4", label: "IN4", kind: "in", hint: "Motor B direction." },
    { id: "MA1", label: "MOTOR-A", kind: "drive" },
    { id: "MA2", label: "MOTOR-A", kind: "drive" },
    { id: "MB1", label: "MOTOR-B", kind: "drive" },
    { id: "MB2", label: "MOTOR-B", kind: "drive" },
  ],
  // the real red board (kicad/part-dims.md): the motor pads in one column of 4, IN1–IN4 in a column of 4 15.5 mm away, so
  // the module straddles the centre channel, motor pads in row C, inputs in row G. + and − are pads off the 2.54 mm
  // grid: soldered wires, not legs
  legs: {
    pattern: { MA1: [0, 0], MA2: [1, 0], MB1: [2, 0], MB2: [3, 0], IN1: [0, 4], IN2: [1, 4], IN3: [2, 4], IN4: [3, 4] },
  },
};

const TT_MOTOR: PartDef = {
  id: "motor",
  name: "TT gear motor with wheel",
  short: "Motor",
  group: "actuators",
  summary: "3–6 V gear motor. Swap its two wires if the wheel turns the wrong way.",
  pins: [
    { id: "1", label: "red", kind: "motor" },
    { id: "2", label: "black", kind: "motor" },
  ],
};

// ---------- small parts ----------

const resistor = (id: string, value: string, use: string, ohms: number): PartDef => ({
  id,
  ohms,
  name: `Resistor ${value}`,
  short: `${value} resistor`,
  group: "wiring",
  summary: use,
  pins: [
    { id: "1", label: "1", kind: "passive" },
    { id: "2", label: "2", kind: "passive" },
  ],
  legs: { free: ["1", "2"], reach: 12 },
});

const CAP_470U: PartDef = {
  id: "cap470",
  name: "Capacitor 470 µF / 16 V",
  short: "470 µF capacitor",
  group: "wiring",
  summary: "Smooths the spikes of the motors and the servo. Electrolytic: the − leg (stripe) goes to GND.",
  pins: [
    { id: "+", label: "+", kind: "passive", polarity: "+" },
    { id: "-", label: "−", kind: "passive", polarity: "-" },
  ],
  legs: { free: ["+", "-"], reach: 6 },
};

const CAP_100N: PartDef = {
  id: "cap100n",
  name: "Capacitor 100 nF",
  short: "100 nF capacitor",
  group: "wiring",
  summary: "Steadies the WS2812's power, right at the LED. Either way round.",
  pins: [
    { id: "1", label: "1", kind: "passive" },
    { id: "2", label: "2", kind: "passive" },
  ],
  legs: { free: ["1", "2"], reach: 6 },
};

const TRANSISTOR: PartDef = {
  id: "2n2222",
  name: "2N2222 transistor",
  short: "2N2222",
  group: "wiring",
  summary: "A switch for the speaker: a small current into the base lets a bigger one flow from collector to emitter.",
  pins: [
    { id: "E", label: "E", kind: "passive", hint: "Emitter: to GND." },
    { id: "B", label: "B", kind: "passive", hint: "Base: from D41 through 1 kΩ." },
    { id: "C", label: "C", kind: "passive", hint: "Collector: to the speaker's − leg." },
  ],
  legs: { pattern: { E: [0, 0], B: [1, 0], C: [2, 0] } },
};

const SPEAKER: PartDef = {
  id: "speaker",
  name: "Speaker 8 Ω",
  short: "Speaker",
  group: "outputs",
  summary: "Plays the robot's sounds, switched by the 2N2222.",
  pins: [
    { id: "+", label: "+", kind: "passive", hint: "Through 100 Ω to the 5 V rail." },
    { id: "-", label: "−", kind: "passive", hint: "To the 2N2222's collector." },
  ],
};

const PUSH_BUTTON: PartDef = {
  id: "pushbutton",
  name: "Push button 12 × 12 mm",
  short: "Button",
  group: "inputs",
  summary: "Joins its two sides while pressed. Legs 1a / 1b are joined inside, and so are 2a / 2b.",
  pins: [
    { id: "1a", label: "1", kind: "passive", internal: "a" },
    { id: "1b", label: "1", kind: "passive", internal: "a" },
    { id: "2a", label: "2", kind: "passive", internal: "b" },
    { id: "2b", label: "2", kind: "passive", internal: "b" },
  ],
  legs: { pattern: { "1a": [0, 0], "1b": [0, 1], "2a": [2, 0], "2b": [2, 1] } }, // across the centre channel: rows E and F
};

const WS2812: PartDef = {
  id: "ws2812",
  name: "WS2812 RGB LED",
  short: "WS2812",
  group: "outputs",
  summary: "A colour LED with its own chip: one data wire sets any colour.",
  pins: [
    { id: "DIN", label: "DIN", kind: "in", hint: "Data in, from D39 through 330 Ω." },
    { id: "VDD", label: "VDD", kind: "vcc", accepts: [3.5, 5.3] },
    gnd("GND"),
    { id: "DOUT", label: "DOUT", kind: "out", hint: "Data out, to a next LED: not used." },
  ],
  legs: { pattern: { DIN: [0, 0], VDD: [1, 0], GND: [2, 0], DOUT: [3, 0] } },
};

const LINE: PartDef = {
  id: "line",
  name: "LTI line board (3 sensors)",
  short: "Line board",
  group: "sensors",
  summary: "Three reflective sensors, left / middle / right: low on white, high on black.",
  pins: [
    { id: "R", label: "R", kind: "out" },
    { id: "M", label: "M", kind: "out" },
    { id: "L", label: "L", kind: "out" },
    { id: "VCC", label: "VCC", kind: "vcc", accepts: [3.3, 5.5] },
    gnd("GND"),
  ],
};

const PIR: PartDef = {
  id: "pir",
  name: "HC-SR501 motion sensor (PIR)",
  short: "PIR",
  group: "sensors",
  summary: "OUT goes HIGH when something warm moves. Needs about a minute to settle after power-on.",
  pins: [
    { id: "VCC", label: "VCC", kind: "vcc", accepts: [4.5, 20] },
    { id: "OUT", label: "OUT", kind: "out" },
    gnd("GND"),
  ],
};

const GY521: PartDef = {
  id: "gyro",
  name: "GY-521 gyro (MPU-6050)",
  short: "GY-521",
  group: "sensors",
  summary: "Measures turning and tilt on I²C (address 0x68). Has its own 3.3 V regulator.",
  pins: [
    { id: "VCC", label: "VCC", kind: "vcc", accepts: [3.3, 5.5] },
    gnd("GND"),
    { id: "SCL", label: "SCL", kind: "in", needsI2c: "SCL" },
    { id: "SDA", label: "SDA", kind: "in", needsI2c: "SDA" },
    { id: "XDA", label: "XDA", kind: "passive", hint: "Not used." },
    { id: "XCL", label: "XCL", kind: "passive", hint: "Not used." },
    { id: "AD0", label: "AD0", kind: "in", hint: "To GND: address 0x68." },
    { id: "INT", label: "INT", kind: "out", hint: "Not used." },
  ],
  // pins in one row along the board's 20 mm edge; read from the component side with the board beyond the pins, INT is
  // on the left and VCC on the right
  legs: { pattern: { INT: [0, 0], AD0: [1, 0], XCL: [2, 0], XDA: [3, 0], SDA: [4, 0], SCL: [5, 0], GND: [6, 0], VCC: [7, 0] } },
};

const BREADBOARD_830: PartDef = {
  id: "breadboard830",
  name: "Breadboard (830 holes)",
  short: "Breadboard",
  group: "wiring",
  summary: "63 columns and four 50-hole rails: each rail and each half-column is one connection.",
  pins: makeBreadboardPins(63, 50),
};

export const ROBOT_PARTS: PartDef[] = [
  MEGA,
  UNO_SCREEN,
  TFT_SHIELD,
  ESP_MODULE,
  BATTERY,
  SWITCH,
  MINI560,
  MX1508,
  TT_MOTOR,
  resistor("r100", "100 Ω", "Limits the speaker's current.", 100),
  resistor("r330", "330 Ω", "Protects the WS2812's data input.", 330),
  resistor("r1k", "1 kΩ", "Speaker transistor base; top half of the brain RX divider.", 1000),
  resistor("r2k", "2 kΩ", "Bottom half of the brain RX divider: 5 V in → 3.3 V out.", 2000),
  resistor("r4k7", "4.7 kΩ", "Bottom half of the battery divider.", 4700),
  resistor("r10k", "10 kΩ", "Top half of the battery divider: 8.4 V → 2.7 V at A15.", 10000),
  CAP_470U,
  CAP_100N,
  TRANSISTOR,
  SPEAKER,
  PUSH_BUTTON,
  WS2812,
  LINE,
  PIR,
  GY521,
  BREADBOARD_830,
];

registerParts(ROBOT_PARTS);
