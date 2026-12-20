// The wiring each lesson needs, on the standard bench (plan W3).
// Must match the "Wiring" tables in content/course/lessonNN_*.md.
// "uno:GND" means any of the Uno's GND pins (they are connected inside the board).

import { Circuit, type PinRef } from "../sim/circuit";

export interface Connection {
  a: PinRef; // the Uno side
  b: PinRef; // the part side
  why?: string;
}

/** The standard bench: one of each part, the instance id is the part id. */
export const BENCH_PARTS = ["uno", "led", "button", "buzzer", "rgb", "pot", "hcsr04", "servo", "oled"] as const;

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

/** The parts a lesson uses (always including the Uno). */
export function lessonParts(lesson: string): string[] {
  const ids = new Set<string>(["uno"]);
  for (const c of LESSON_WIRING[lesson] ?? []) ids.add(c.b.split(":")[0]);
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
 * "Wire it for me": adds the missing wires. `pickGnd` chooses which Uno GND pin a ground
 * wire uses (the bench picks the nearest); by default they are spread over all three.
 */
export function wireItForMe(circuit: Circuit, lesson: string, pickGnd?: (partPin: PinRef) => PinRef): void {
  let gnd = 0;
  for (const c of wiringProgress(circuit, lesson).missing) {
    const a: PinRef = c.a === "uno:GND" ? (pickGnd?.(c.b) ?? `uno:GND${(gnd++ % 3) + 1}`) : c.a;
    circuit.connect(a, c.b);
  }
}

/** A bench with the lesson's parts on it and no wires. */
export function benchFor(lesson: string): Circuit {
  return new Circuit(lessonParts(lesson).map((id) => ({ id, partId: id })));
}
