// The parts that can go on the bench, and their pins (plan W3).
// Pure data: no 3D, no React. The 3D models (step 3–4) read the same ids.

/** What a pin does electrically. */
export type PinKind =
  | "power5v" // gives 5 V (Uno 5V)
  | "power3v3" // gives 3.3 V (Uno 3.3V)
  | "gnd" // ground
  | "vcc" // a part's power input
  | "digital" // Uno digital pin (input or output, chosen by the sketch)
  | "analog" // Uno analog input A0–A5 (also usable as digital)
  | "in" // a part's signal input (the Uno drives it)
  | "out" // a part's signal output (the part drives it)
  | "reset" // Uno RESET (not used by lessons)
  | "hole"; // a breadboard hole: passes connections through, drives nothing

export interface PinDef {
  id: string; // unique within the part, e.g. "D13", "SIG"
  label: string; // what is printed next to the pin
  kind: PinKind;
  /** Uno only: the pin can do PWM (marked ~). */
  pwm?: boolean;
  /** Uno only: the pin's special role on the I²C bus. */
  i2c?: "SDA" | "SCL";
  /** Part only: this pin must reach the Uno's I²C pin of that role. */
  needsI2c?: "SDA" | "SCL";
  /** Pins of the same part with the same group are connected inside it (e.g. the Uno's GND pins). */
  internal?: string;
  /** Short help shown when the pin is hovered. */
  hint?: string;
}

export interface PartDef {
  id: string;
  name: string;
  group: "board" | "wiring" | "outputs" | "inputs" | "sensors" | "actuators";
  summary: string;
  pins: PinDef[];
}

const unoDigital: PinDef[] = Array.from({ length: 14 }, (_, n) => {
  const pwm = [3, 5, 6, 9, 10, 11].includes(n);
  return {
    id: `D${n}`,
    label: pwm ? `~${n}` : `${n}`,
    kind: "digital" as const,
    pwm,
    hint:
      n === 0 || n === 1
        ? "Also used by Serial (USB): keep it free."
        : n === 13
          ? "Also lights the Uno's L LED."
          : undefined,
  };
});

const unoAnalog: PinDef[] = Array.from({ length: 6 }, (_, n) => ({
  id: `A${n}`,
  label: `A${n}`,
  kind: "analog" as const,
  i2c: n === 4 ? ("SDA" as const) : n === 5 ? ("SCL" as const) : undefined,
  hint: n === 4 ? "I²C SDA (data)" : n === 5 ? "I²C SCL (clock)" : undefined,
}));

export const UNO: PartDef = {
  id: "uno",
  name: "Arduino Uno R3",
  group: "board",
  summary: "ATmega328P · 5 V logic · 14 digital pins (6 PWM) · 6 analog inputs",
  pins: [
    ...unoDigital,
    ...unoAnalog,
    { id: "5V", label: "5V", kind: "power5v" },
    { id: "3V3", label: "3.3V", kind: "power3v3" },
    { id: "GND1", label: "GND", kind: "gnd", internal: "gnd" },
    { id: "GND2", label: "GND", kind: "gnd", internal: "gnd" },
    { id: "GND3", label: "GND", kind: "gnd", internal: "gnd" },
    { id: "RESET", label: "RESET", kind: "reset" },
  ],
};

/**
 * Half-size breadboard (400 holes). Terminal holes A1…J30: each column's A–E are joined,
 * and F–J are joined (the centre channel separates them). Four power rails of 25 holes:
 * TP / TN along the top edge (+ and −), BP / BN along the bottom edge.
 */
export const BB_COLUMNS = 30;
export const BB_RAIL_HOLES = 25;
export const BB_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] as const;
export const BB_RAILS = ["TP", "TN", "BP", "BN"] as const;

const breadboardPins: PinDef[] = [
  ...BB_RAILS.flatMap((rail) =>
    Array.from({ length: BB_RAIL_HOLES }, (_, i) => ({
      id: `${rail}${i + 1}`,
      label: `${rail.endsWith("P") ? "+" : "−"} rail`,
      kind: "hole" as const,
      internal: rail,
      hint: rail.endsWith("P") ? "Power rail (+): every hole along this red line is connected." : "Ground rail (−): every hole along this blue line is connected.",
    })),
  ),
  ...BB_ROWS.flatMap((row) =>
    Array.from({ length: BB_COLUMNS }, (_, c) => ({
      id: `${row}${c + 1}`,
      label: `${row}${c + 1}`,
      kind: "hole" as const,
      internal: `${"ABCDE".includes(row) ? "L" : "R"}${c + 1}`,
      hint: `Joined to ${"ABCDE".includes(row) ? "A–E" : "F–J"} of column ${c + 1}.`,
    })),
  ),
];

export const PARTS: PartDef[] = [
  UNO,
  {
    id: "breadboard",
    name: "Breadboard (400 holes)",
    group: "wiring",
    summary: "Shares a pin with many parts: each rail and each half-column is one connection.",
    pins: breadboardPins,
  },
  {
    id: "led",
    name: "5 mm LED module",
    group: "outputs",
    summary: "Lights up when SIG is HIGH. Has its own resistor.",
    pins: [
      { id: "SIG", label: "SIG", kind: "in" },
      { id: "GND", label: "GND", kind: "gnd" },
    ],
  },
  {
    id: "rgb",
    name: "RGB LED module",
    group: "outputs",
    summary: "Three LEDs in one (common cathode): mix any colour with PWM.",
    pins: [
      { id: "R", label: "R", kind: "in" },
      { id: "G", label: "G", kind: "in" },
      { id: "B", label: "B", kind: "in" },
      { id: "GND", label: "GND", kind: "gnd" },
    ],
  },
  {
    id: "buzzer",
    name: "Passive buzzer module",
    group: "outputs",
    summary: "Plays the frequency it is given with tone().",
    pins: [
      { id: "SIG", label: "SIG", kind: "in" },
      { id: "GND", label: "GND", kind: "gnd" },
    ],
  },
  {
    id: "oled",
    name: 'OLED 0.96" SSD1306',
    group: "outputs",
    summary: "128 × 64 pixel screen on I²C (address 0x3C).",
    pins: [
      { id: "GND", label: "GND", kind: "gnd" },
      { id: "VCC", label: "VCC", kind: "vcc" },
      { id: "SCL", label: "SCL", kind: "in", needsI2c: "SCL" },
      { id: "SDA", label: "SDA", kind: "in", needsI2c: "SDA" },
    ],
  },
  {
    id: "button",
    name: "Push-button module",
    group: "inputs",
    summary: "OUT is HIGH while the button is pressed.",
    pins: [
      { id: "VCC", label: "VCC", kind: "vcc" },
      { id: "GND", label: "GND", kind: "gnd" },
      { id: "OUT", label: "OUT", kind: "out" },
    ],
  },
  {
    id: "pot",
    name: "Potentiometer 10 kΩ",
    group: "inputs",
    summary: "A knob: OUT gives any voltage from 0 V to VCC.",
    pins: [
      { id: "VCC", label: "VCC", kind: "vcc" },
      { id: "OUT", label: "OUT", kind: "out" },
      { id: "GND", label: "GND", kind: "gnd" },
    ],
  },
  {
    id: "hcsr04",
    name: "HC-SR04 ultrasonic sensor",
    group: "sensors",
    summary: "Measures distance with sound echoes (2–400 cm).",
    pins: [
      { id: "VCC", label: "VCC", kind: "vcc" },
      { id: "TRIG", label: "TRIG", kind: "in" },
      { id: "ECHO", label: "ECHO", kind: "out" },
      { id: "GND", label: "GND", kind: "gnd" },
    ],
  },
  {
    id: "servo",
    name: "SG90 micro servo",
    group: "actuators",
    summary: "Turns its arm to an angle from 0° to 180°.",
    pins: [
      { id: "GND", label: "brown (GND)", kind: "gnd" },
      { id: "VCC", label: "red (5V)", kind: "vcc" },
      { id: "SIG", label: "orange (signal)", kind: "in" },
    ],
  },
];

const byId = new Map(PARTS.map((p) => [p.id, p]));

export function getPart(id: string): PartDef {
  const part = byId.get(id);
  if (!part) throw new Error(`Unknown part "${id}"`);
  return part;
}

const pinMaps = new Map<string, Map<string, PinDef>>();

export function getPin(partId: string, pinId: string): PinDef {
  let pins = pinMaps.get(partId);
  if (!pins) {
    pins = new Map(getPart(partId).pins.map((p) => [p.id, p]));
    pinMaps.set(partId, pins);
  }
  const pin = pins.get(pinId);
  if (!pin) throw new Error(`Part "${partId}" has no pin "${pinId}"`);
  return pin;
}
