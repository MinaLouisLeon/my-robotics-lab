// The wiring each lesson needs, on the standard bench (plan W3).
// Must match the "Wiring" tables in content/course/lessonNN_*.md.
// "uno:GND" means any of the Uno's GND pins (they are connected inside the board).

import { Circuit, type PinRef } from "../sim/circuit";
import { BB_RAIL_HOLES } from "../sim/parts";
import { HOME, pinPosition, type Placement } from "../bench/layout";

export interface Connection {
  a: PinRef; // the Uno side
  b: PinRef; // the part side
  why?: string;
}

/** The standard bench: one of each part, the instance id is the part id. */
export const BENCH_PARTS = ["uno", "breadboard", "led", "button", "buzzer", "rgb", "pot", "hcsr04", "servo", "oled"] as const;

const led: Connection[] = [
  { a: "uno:D13", b: "led:SIG", why: "the pin the sketch switches on and off" },
  { a: "uno:GND", b: "led:GND", why: "current needs a way back: a closed loop" },
];
const button: Connection[] = [
  { a: "uno:5V", b: "button:VCC", why: "the button module needs power" },
  { a: "uno:GND", b: "button:GND" },
  { a: "uno:D2", b: "button:OUT", why: "HIGH when pressed, LOW when not" },
];
const pot: Connection[] = [
  { a: "uno:5V", b: "pot:VCC", why: "one end of the knob's track" },
  { a: "uno:A0", b: "pot:OUT", why: "the middle: anything between 0 V and 5 V" },
  { a: "uno:GND", b: "pot:GND", why: "the other end" },
];
const rgb: Connection[] = [
  { a: "uno:D5", b: "rgb:R", why: "red, on a ~ PWM pin" },
  { a: "uno:D6", b: "rgb:G", why: "green, on a ~ PWM pin" },
  { a: "uno:D3", b: "rgb:B", why: "blue, on a ~ PWM pin" },
  { a: "uno:GND", b: "rgb:GND", why: "the shared minus (common cathode)" },
];
const buzzer: Connection[] = [
  { a: "uno:D4", b: "buzzer:SIG", why: "the tone comes out of this pin" },
  { a: "uno:GND", b: "buzzer:GND" },
];
const sonar: Connection[] = [
  { a: "uno:5V", b: "hcsr04:VCC", why: "power" },
  { a: "uno:D7", b: "hcsr04:TRIG", why: "the Uno says \"measure now\"" },
  { a: "uno:D8", b: "hcsr04:ECHO", why: "the sensor answers with a pulse" },
  { a: "uno:GND", b: "hcsr04:GND" },
];
const servo: Connection[] = [
  { a: "uno:GND", b: "servo:GND", why: "brown wire: minus" },
  { a: "uno:5V", b: "servo:VCC", why: "red wire: power" },
  { a: "uno:D10", b: "servo:SIG", why: "orange wire: which angle" },
];
const oled: Connection[] = [
  { a: "uno:GND", b: "oled:GND" },
  { a: "uno:5V", b: "oled:VCC", why: "power" },
  { a: "uno:A5", b: "oled:SCL", why: "I²C clock" },
  { a: "uno:A4", b: "oled:SDA", why: "I²C data" },
];

export const LESSON_WIRING: Record<string, Connection[]> = {
  lesson01_blink: led,
  lesson02_serial: [],
  lesson03_buttons: [...led, ...button],
  lesson04_knob: pot,
  lesson05_colours: [...rgb, ...pot],
  lesson06_music: [...buzzer, ...button],
  lesson07_distance: [...sonar, ...rgb],
  lesson08_servo: [...servo, ...pot],
  lesson09_millis: [...led, ...buzzer, ...sonar],
  lesson10_oled: [...oled, ...sonar],
  lesson11_radar: [...button, ...buzzer, ...sonar, ...servo, ...oled],
};

/**
 * The parts a lesson uses (always including the Uno). A lesson with more than one module
 * also gets the breadboard: an Uno pin takes one wire, so shared 5V / GND go through its rails.
 */
export function lessonParts(lesson: string): string[] {
  const ids = new Set<string>(["uno"]);
  for (const c of LESSON_WIRING[lesson] ?? []) ids.add(c.b.split(":")[0]);
  if (ids.size > 2) ids.add("breadboard");
  return BENCH_PARTS.filter((p) => ids.has(p));
}

/** "uno:GND" stands for any Uno GND pin; GND1 is always a valid one to test with. */
function resolve(r: PinRef): PinRef {
  return r === "uno:GND" ? "uno:GND1" : r;
}

export interface WiringProgress {
  done: Connection[];
  missing: Connection[];
  /** True when every connection is made (other problems come from Circuit.check()). */
  complete: boolean;
}

export function wiringProgress(circuit: Circuit, lesson: string): WiringProgress {
  const need = LESSON_WIRING[lesson] ?? [];
  const done: Connection[] = [];
  const missing: Connection[] = [];
  for (const c of need) (circuit.connected(resolve(c.a), resolve(c.b)) ? done : missing).push(c);
  return { done, missing, complete: missing.length === 0 };
}

/**
 * Adds the wires for one missing connection, the way a person would on a real bench.
 * Signal pins get a direct wire. When a breadboard is on the bench, 5V and GND go to its
 * power rails once, and every part that needs power takes it from the nearest free rail hole.
 */
function wireOne(circuit: Circuit, c: Connection, placementOf: (instance: string) => Placement): void {
  const partOf = (i: string) => circuit.partList.find((p) => p.id === i)?.partId;
  const pos = (r: PinRef) => pinPosition(r, partOf, placementOf);
  const dist = (a: PinRef, b: PinRef) => {
    const pa = pos(a);
    const pb = pos(b);
    return pa && pb ? Math.hypot(pa[0] - pb[0], pa[2] - pb[2]) : Infinity;
  };
  const nearestFree = (from: PinRef, options: PinRef[]): PinRef | undefined =>
    options.filter((r) => !circuit.wireAt(r)).sort((x, y) => dist(from, x) - dist(from, y))[0];
  const gndPins: PinRef[] = ["uno:GND1", "uno:GND2", "uno:GND3"];
  const hasBoard = circuit.partList.some((p) => p.partId === "breadboard");
  const rail = (name: string): PinRef[] => Array.from({ length: BB_RAIL_HOLES }, (_, i) => `breadboard:${name}${i + 1}` as PinRef);

  /** The rail that carries an Uno supply pin, wiring it up first if needed. */
  const railFor = (supply: "5V" | "GND"): PinRef[] | null => {
    const [first, second] = supply === "5V" ? ["BP", "TP"] : ["BN", "TN"];
    const unoPins = supply === "5V" ? (["uno:5V"] as PinRef[]) : gndPins;
    for (const name of [first, second]) {
      const holes = rail(name);
      if (unoPins.some((u) => circuit.connected(u, holes[0]))) return holes;
    }
    const holes = rail(first);
    const from = supply === "5V" ? "uno:5V" : nearestFree(holes[0], gndPins);
    if (!from || circuit.wireAt(from)) return null; // the Uno pin is already used for something else
    const hole = nearestFree(from, holes);
    if (!hole) return null;
    circuit.connect(from, hole);
    return holes;
  };

  const supply = c.a === "uno:5V" ? "5V" : c.a === "uno:GND" ? "GND" : null;
  if (supply && hasBoard) {
    const holes = railFor(supply);
    const hole = holes && nearestFree(c.b, holes);
    if (hole) circuit.connect(hole, c.b);
    return;
  }
  const a = c.a === "uno:GND" ? nearestFree(c.b, gndPins) : c.a;
  if (a) circuit.connect(a, c.b);
}

const HOME_OF = (i: string) => HOME[i] ?? HOME.uno;

/** "Wire it for me": adds every missing wire of the lesson. */
export function wireItForMe(circuit: Circuit, lesson: string, placementOf: (instance: string) => Placement = HOME_OF): void {
  for (const c of wiringProgress(circuit, lesson).missing) wireOne(circuit, c, placementOf);
}

/**
 * The wires "Wire it for me" would add for one connection, without touching the bench:
 * one wire, or two when 5V / GND first has to reach the breadboard rail. Empty when the
 * connection is already made or cannot be made (its pins are taken).
 */
export function planWires(circuit: Circuit, c: Connection, placementOf: (instance: string) => Placement = HOME_OF): [PinRef, PinRef][] {
  if (circuit.connected(resolve(c.a), resolve(c.b))) return []; // the Uno's GND pins are joined inside the board
  const trial = Circuit.fromJSON(circuit.toJSON());
  const before = trial.wires.length;
  wireOne(trial, c, placementOf);
  return trial.wires.slice(before).map((w) => [w.a, w.b]);
}

/** Adds the wires for one connection ("Wire this one for me"). */
export function wireConnection(circuit: Circuit, c: Connection, placementOf: (instance: string) => Placement = HOME_OF): void {
  for (const [a, b] of planWires(circuit, c, placementOf)) circuit.connect(a, b);
}

/** A bench with the lesson's parts on it and no wires. */
export function benchFor(lesson: string): Circuit {
  return new Circuit(lessonParts(lesson).map((id) => ({ id, partId: id })));
}
