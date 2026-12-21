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
  | "hole" // a breadboard hole: passes connections through, drives nothing
  // robot parts (assembly, plan W10)
  | "supply" // gives the voltage in `volts`: battery +, a 5 V converter's OUT+
  | "passive" // resistor, capacitor, transistor, switch, speaker, button legs: carries current, drives nothing on its own
  | "drive" // a motor driver's output: only a motor may be wired to it
  | "motor"; // a motor's terminal: only a motor driver may drive it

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
  /** supply only: the voltage it gives. */
  volts?: number;
  /** vcc only: the supply voltages this power input takes, [lowest, highest]. Checked when given. */
  accepts?: [number, number];
  /** Signal input only: the highest voltage it survives (3.3 for the ESP32-S3's pins). */
  maxVolts?: number;
  /** Electrolytic capacitor leg: "+" must never reach GND, "-" never a supply. */
  polarity?: "+" | "-";
}

export interface PartDef {
  id: string;
  name: string;
  group: "board" | "wiring" | "outputs" | "inputs" | "sensors" | "actuators";
  summary: string;
  pins: PinDef[];
  /** Name in pin descriptions ("Mega D14"); the full name when not given. */
  short?: string;
  /** Boards only: the voltage of a HIGH on its signal pins (5 for the Mega and the Uno). */
  logicVolts?: number;
  /** Resistors only: the value in ohms (the simulator works out simple dividers with it). */
  ohms?: number;
  /**
   * A shield pressed onto a board (`PartInstance.on`): it covers every socket of that board
   * except `free`, so those are the only ones that still take a jumper wire.
   */
  mount?: { board: string; free: string[] };
  /**
   * Plugs into a breadboard: these pins are legs, and a leg in a hole is connected to it with no wire.
   * - `free`: bendable leads (resistors, capacitors): each leg in any hole up to `reach` pitches from the others.
   * - `pattern`: a fixed footprint (modules, buttons): [column offset, row offset] of each leg from the first one,
   *   rows counted A = 0 … J = 9 (the centre channel does not count). Terminal holes only.
   */
  legs?: { free: string[]; reach: number } | { pattern: Record<string, [number, number]> };
}

/** The pins of a part that are legs (plugged into a breadboard), in order. */
export function legPins(def: PartDef): string[] {
  if (!def.legs) return [];
  return "free" in def.legs ? def.legs.free : Object.keys(def.legs.pattern);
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

/** The holes of a breadboard with `columns` columns and `railHoles` holes along each rail. */
export function makeBreadboardPins(columns: number, railHoles: number): PinDef[] {
  return [
    ...BB_RAILS.flatMap((rail) =>
      Array.from({ length: railHoles }, (_, i) => ({
        id: `${rail}${i + 1}`,
        label: `${rail.endsWith("P") ? "+" : "−"} rail`,
        kind: "hole" as const,
        internal: rail,
        hint: rail.endsWith("P") ? "Power rail (+): every hole along this red line is connected." : "Ground rail (−): every hole along this blue line is connected.",
      })),
    ),
    ...BB_ROWS.flatMap((row) =>
      Array.from({ length: columns }, (_, c) => ({
        id: `${row}${c + 1}`,
        label: `${row}${c + 1}`,
        kind: "hole" as const,
        internal: `${"ABCDE".includes(row) ? "L" : "R"}${c + 1}`,
        hint: `Joined to ${"ABCDE".includes(row) ? "A–E" : "F–J"} of column ${c + 1}.`,
      })),
    ),
  ];
}

const breadboardPins = makeBreadboardPins(BB_COLUMNS, BB_RAIL_HOLES);

/** A terminal hole's row (A = 0 … J = 9) and column (from 1), or null for a rail hole. */
export function holeRowCol(hole: string): { row: number; col: number } | null {
  const m = hole.match(/^([A-J])(\d+)$/);
  return m ? { row: BB_ROWS.indexOf(m[1] as (typeof BB_ROWS)[number]), col: Number(m[2]) } : null;
}

export function holeName(row: number, col: number): string | null {
  return row >= 0 && row < BB_ROWS.length && col >= 1 ? `${BB_ROWS[row]}${col}` : null;
}

/**
 * Where a hole is on a breadboard with `columns` columns, in pitches from the board centre: [x along the
 * columns, z across the rows]. Rails run in groups of five with one empty pitch between groups. The 3D
 * layout uses the same numbers, so a leg's reach here matches the model.
 */
export function holeGridPos(hole: string, columns: number, railHoles: number): [number, number] | null {
  const rc = holeRowCol(hole);
  if (rc) return [rc.col - 1 - (columns - 1) / 2, rc.row < 5 ? -(1.5 + 4 - rc.row) : 1.5 + rc.row - 5];
  const m = hole.match(/^(TP|TN|BN|BP)(\d+)$/);
  if (!m) return null;
  const i = Number(m[2]) - 1;
  if (i >= railHoles) return null;
  const groups = Math.ceil(railHoles / 5);
  const x = Math.floor(i / 5) * 6 + (i % 5) - (groups * 6 - 2) / 2;
  const z = { TP: -8.5, TN: -7.5, BN: 7.5, BP: 8.5 }[m[1] as "TP"]!;
  return [x, z];
}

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
      { id: "VCC", label: "VCC", kind: "vcc", accepts: [4.5, 5.5] },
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
      { id: "VCC", label: "red (5V)", kind: "vcc", accepts: [4.8, 6] },
      { id: "SIG", label: "orange (signal)", kind: "in" },
    ],
  },
];

/** Parts that exist only on the robot bench (plan W10); registered by lib/sim/robotParts.ts. */
const extra: PartDef[] = [];
let byId: Map<string, PartDef> | null = null;

export function registerParts(parts: readonly PartDef[]): void {
  for (const p of parts) {
    if (PARTS.some((x) => x.id === p.id)) continue;
    // a part registered again (the dev server reloading its file) replaces the old one
    const i = extra.findIndex((x) => x.id === p.id);
    if (i >= 0) extra[i] = p;
    else extra.push(p);
  }
  byId = null;
}

export function getPart(id: string): PartDef {
  byId ??= new Map([...PARTS, ...extra].map((p) => [p.id, p]));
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
