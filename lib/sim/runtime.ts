// The pin-state model (plan W5): an Uno running a sketch, the voltages on every net,
// and the parts (devices) that read and drive them.
//
// v1.0: each lesson's sketch is a hand-written TypeScript "behaviour" using the
// Arduino-like API below. v1.1: avr8js runs the real compiled sketch and drives the
// same pin model, so the bench and the devices do not change.

import { Circuit, ref, splitRef, type PinRef } from "./circuit";
import { getPart } from "./parts";
import { glyph } from "./font5x7";

export const OLED_W = 128;
export const OLED_H = 64;

/** A receiver for a finished picture: the OLED device. */
export interface Screen {
  /** Called by display(): the picture as 128 × 64 bytes, 1 = lit. */
  show(pixels: Uint8Array): void;
}

/** The screen functions a sketch calls (a subset of Adafruit_SSD1306 / Adafruit_GFX). */
export type ScreenApi = Pick<Gfx, "begin" | "clearDisplay" | "setTextSize" | "setTextColor" | "setCursor" | "drawPixel" | "fillRect" | "print" | "println" | "display">;

/**
 * Adafruit_SSD1306 + Adafruit_GFX as a sketch sees them: a 128 × 64 picture in the Uno's
 * memory. Nothing reaches the screen until display() sends it over I²C (A4 SDA, A5 SCL).
 */
export class Gfx {
  readonly buf = new Uint8Array(OLED_W * OLED_H);
  private x = 0;
  private y = 0;
  private size = 1;
  constructor(private send: (pixels: Uint8Array) => void) {}

  /** Like the real library: true unless the Uno has no memory left for the picture. A missing screen still says true. */
  begin(): boolean {
    return true;
  }
  clearDisplay(): void {
    this.buf.fill(0);
  }
  setTextSize(n: number): void {
    this.size = Math.max(1, Math.trunc(n));
  }
  setTextColor(): void {}
  setCursor(x: number, y: number): void {
    this.x = Math.trunc(x);
    this.y = Math.trunc(y);
  }
  drawPixel(x: number, y: number, on = 1): void {
    if (x < 0 || y < 0 || x >= OLED_W || y >= OLED_H) return;
    this.buf[y * OLED_W + x] = on ? 1 : 0;
  }
  fillRect(x: number, y: number, w: number, h: number, on = 1): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.drawPixel(x + i, y + j, on);
  }
  print(x: Printable): void {
    for (const ch of formatPrint(x)) this.write(ch);
  }
  println(x: Printable = ""): void {
    this.print(x);
    this.write("\n");
  }
  /** One character, wrapping at the right edge like Adafruit_GFX (6 × 8 pixel cells). */
  private write(ch: string): void {
    const s = this.size;
    if (ch === "\n") {
      this.x = 0;
      this.y += 8 * s;
      return;
    }
    if (ch === "\r") return;
    if (this.x + 6 * s > OLED_W) {
      this.x = 0;
      this.y += 8 * s;
    }
    const cols = glyph(ch);
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 8; r++) if ((cols[c] >> r) & 1) this.fillRect(this.x + c * s, this.y + r * s, s, s);
    }
    this.x += 6 * s;
  }
  display(): void {
    this.send(this.buf.slice());
  }
}

export const HIGH = 1;
export const LOW = 0;
export type Level = typeof HIGH | typeof LOW;
export type PinMode = "INPUT" | "OUTPUT" | "INPUT_PULLUP";

/** What is on a net right now. */
export interface Signal {
  /** Voltage, or null when nothing drives the net (floating). */
  v: number | null;
  /** PWM duty 0…1 when an analogWrite drives it. */
  pwm?: number;
  /** Frequency in Hz when tone() drives it. */
  tone?: number;
  /** Angle in degrees when a Servo drives it. */
  servo?: number;
}

const FLOATING: Signal = { v: null };

/** A part's view of the world: read its own pins. */
export interface DeviceContext {
  read(pinId: string): Signal;
  /** Volts between the part's VCC and GND pins (0 when not powered). */
  supply(): number;
  /** True when the part's GND pin reaches the Uno's ground. */
  grounded(): boolean;
  now(): number; // ms
}

/** A part's simulation. Inputs from the student (press, turn) are plain methods on each device. */
export interface Device {
  readonly id: string;
  /** Voltages the part puts on its output pins (null = not driving). */
  outputs?(ctx: DeviceContext): Record<string, number | null>;
  /** Called as time passes, for parts that move or remember (servo, buzzer). */
  update?(ctx: DeviceContext, dtMs: number): void;
  /** For pulse-reading sensors (HC-SR04): length in µs of the next pulse on `pinId`. */
  pulse?(ctx: DeviceContext, pinId: string): number;
  /** Told when the Uno changes one of the nets this part is on. */
  onSignal?(ctx: DeviceContext, pinId: string, signal: Signal): void;
  /** What the bench shows: LED brightness, servo angle, … */
  state?(ctx: DeviceContext): unknown;
}

/** A value to print as a float (Arduino prints floats with 2 decimals). */
export class Float {
  constructor(readonly value: number) {}
}

export type Printable = string | number | boolean | Float;

type Wait = { wait: number };
export type SketchStep = Generator<Wait, void, void>;

/** A lesson's behaviour: what its sketch does, written with the API below. */
export interface Behaviour {
  setup(a: Arduino): SketchStep;
  loop(a: Arduino): SketchStep;
}

/** The functions a sketch can call. `yield* a.delay(ms)` pauses like delay(). */
export interface Arduino {
  pinMode(pin: number | string, mode: PinMode): void;
  digitalWrite(pin: number | string, level: Level | boolean): void;
  digitalRead(pin: number | string): Level;
  analogRead(pin: number | string): number;
  analogWrite(pin: number | string, value: number): void;
  tone(pin: number | string, frequency: number, durationMs?: number): void;
  noTone(pin: number | string): void;
  pulseIn(pin: number | string, level: Level, timeoutUs?: number): number;
  servoWrite(pin: number | string, angle: number): void;
  delay(ms: number): SketchStep;
  delayMicroseconds(us: number): SketchStep;
  millis(): number;
  micros(): number;
  map(x: number, inMin: number, inMax: number, outMin: number, outMax: number): number;
  constrain(x: number, low: number, high: number): number;
  f(x: number): Float;
  /** An SSD1306 screen object (Adafruit_SSD1306 screen(128, 64, &Wire, -1)). */
  screen: ScreenApi;
  Serial: {
    begin(baud: number): void;
    print(x: Printable): void;
    println(x?: Printable): void;
  };
}

/** Uno pin name from a number or name: 13 → "D13", "A0" → "A0", 14 → "A0". */
export function pinName(pin: number | string): string {
  if (typeof pin === "string") return /^\d+$/.test(pin) ? pinName(Number(pin)) : pin;
  if (pin >= 0 && pin <= 13) return `D${pin}`;
  if (pin >= 14 && pin <= 19) return `A${pin - 14}`;
  throw new Error(`The Uno has no pin ${pin}`);
}

/** Arduino's map(): whole-number maths, like the real one. */
export function arduinoMap(x: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  return Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin)) + outMin;
}

function formatPrint(x: Printable): string {
  if (x instanceof Float) return x.value.toFixed(2);
  if (typeof x === "boolean") return x ? "1" : "0";
  return String(x);
}

interface UnoPin {
  mode: PinMode;
  level: Level;
  pwm?: number;
  tone?: { hz: number; until: number | null };
  servo?: number;
}

/** How much virtual time one pass through loop() costs when it never waits (ms). */
const LOOP_COST_MS = 0.05;

export class Simulation {
  readonly circuit: Circuit;
  private devices = new Map<string, Device>();
  private pins = new Map<string, UnoPin>();
  private time = 0; // ms
  private serialOut = "";
  private serialOn = false;
  private behaviour: Behaviour | null = null;
  private step: SketchStep | null = null;
  private phase: "setup" | "loop" = "setup";
  private wakeAt = 0;
  private unoId: string;
  private serialChars = 0;
  private lastPrint = -Infinity;
  private gfx: Gfx;

  constructor(circuit: Circuit, devices: Device[] = []) {
    this.circuit = circuit;
    for (const d of devices) this.devices.set(d.id, d);
    const uno = circuit.partList.find((p) => p.partId === "uno");
    if (!uno) throw new Error("There is no Uno on the bench");
    this.unoId = uno.id;
    this.gfx = new Gfx((pixels) => this.sendToScreen(pixels));
    this.reset();
  }

  // ---------- control ----------

  /** Power-on state: every pin an INPUT, time 0, empty Serial Monitor. */
  reset(): void {
    this.pins.clear();
    for (const pin of getPart("uno").pins) {
      if (pin.kind === "digital" || pin.kind === "analog") this.pins.set(pin.id, { mode: "INPUT", level: LOW });
    }
    this.time = 0;
    this.serialOut = "";
    this.serialChars = 0;
    this.lastPrint = -Infinity;
    this.serialOn = false;
    this.gfx = new Gfx((pixels) => this.sendToScreen(pixels));
    this.step = null;
    this.phase = "setup";
    this.wakeAt = 0;
  }

  /** Load a behaviour and restart from setup(). */
  start(behaviour: Behaviour): void {
    this.reset();
    this.behaviour = behaviour;
    this.step = behaviour.setup(this.api);
  }

  stop(): void {
    this.behaviour = null;
    this.step = null;
    for (const p of this.pins.values()) {
      p.tone = undefined;
    }
  }

  get running(): boolean {
    return this.behaviour !== null;
  }

  /** Let `ms` of virtual time pass: run the sketch, then let the devices move. */
  advance(ms: number): void {
    const target = this.time + ms;
    let guard = 0;
    while (this.behaviour && this.step && this.time < target) {
      if (this.wakeAt > target) break;
      this.time = Math.max(this.time, this.wakeAt);
      const r = this.step.next();
      if (r.done) {
        // loop() starts right after setup(); each later pass costs a little time
        this.wakeAt = this.time + (this.phase === "loop" ? LOOP_COST_MS : 0);
        this.phase = "loop";
        this.step = this.behaviour.loop(this.api);
      } else {
        this.wakeAt = this.time + r.value.wait;
      }
      if (++guard > 2_000_000) throw new Error("The sketch never waits: it is stuck in a loop");
    }
    this.time = target;
    this.expireTones();
    for (const d of this.devices.values()) d.update?.(this.ctx(d.id), ms);
  }

  get now(): number {
    return this.time;
  }

  get serial(): string {
    return this.serialOut;
  }

  /** How many characters have ever been printed (the kept text is trimmed; this is not). */
  get serialCount(): number {
    return this.serialChars;
  }

  /** The Uno's TX LED: lit for a moment after each print. */
  get txLit(): boolean {
    return this.time - this.lastPrint < 60;
  }

  /** True when an Uno pin is HIGH (the L LED follows D13 whatever is wired to it). */
  unoHigh(pin: number | string): boolean {
    const p = this.pins.get(pinName(pin));
    if (!p || p.mode !== "OUTPUT") return false;
    return p.pwm !== undefined ? p.pwm > 0.5 : p.level === HIGH;
  }

  private write(text: string): void {
    this.serialOut += text;
    this.serialChars += text.length;
    this.lastPrint = this.time;
    // keep the last few hundred lines: a sketch printing every 15 ms would fill memory
    if (this.serialOut.length > 24_000) this.serialOut = this.serialOut.slice(this.serialOut.indexOf("\n", 4_000) + 1);
  }

  /** display(): the picture reaches every OLED whose SDA is on A4 and SCL on A5, and that has power. */
  private sendToScreen(pixels: Uint8Array): void {
    for (const p of this.circuit.partList) {
      if (p.partId !== "oled") continue;
      const sda = this.circuit.connected(ref(p.id, "SDA"), ref(this.unoId, "A4"));
      const scl = this.circuit.connected(ref(p.id, "SCL"), ref(this.unoId, "A5"));
      const screen = this.devices.get(p.id) as (Device & Partial<Screen>) | undefined;
      if (sda && scl && this.ctx(p.id).supply() >= 3) screen?.show?.(pixels);
    }
  }

  /** What a part shows right now (for the 3D bench and the tests). */
  state<T>(id: string): T {
    const d = this.device(id);
    if (!d.state) throw new Error(`Device "${id}" has no state`);
    return d.state(this.ctx(id)) as T;
  }

  device<T extends Device>(id: string): T {
    const d = this.devices.get(id);
    if (!d) throw new Error(`No device "${id}"`);
    return d as T;
  }

  // ---------- nets ----------

  /** The signal on the net of any pin on the bench. */
  signal(r: PinRef): Signal {
    const net = this.circuit.netOf(r);
    let sig: Signal = FLOATING;
    let pullup = false;
    for (const x of net) {
      const [inst, pinId] = splitRef(x);
      const def = this.circuit.pinDef(x);
      if (inst === this.unoId) {
        if (def.kind === "power5v") return { v: 5 };
        if (def.kind === "power3v3") return { v: 3.3 };
        if (def.kind === "gnd") return { v: 0 };
        const p = this.pins.get(pinId);
        if (!p) continue;
        if (p.mode === "OUTPUT") {
          if (p.tone) sig = { v: 5, pwm: 0.5, tone: p.tone.hz };
          else if (p.servo !== undefined) sig = { v: 0, servo: p.servo };
          else if (p.pwm !== undefined) sig = { v: 5 * p.pwm, pwm: p.pwm };
          else sig = { v: p.level ? 5 : 0 };
        } else if (p.mode === "INPUT_PULLUP") pullup = true;
      } else if (def.kind === "out") {
        const d = this.devices.get(inst);
        const v = d?.outputs?.(this.ctx(inst))[pinId];
        if (v !== undefined && v !== null) sig = { v };
      }
    }
    if (sig.v === null && pullup) return { v: 5 };
    return sig;
  }

  private unoRef(pin: number | string): PinRef {
    return ref(this.unoId, pinName(pin));
  }

  private unoPin(pin: number | string): UnoPin {
    const p = this.pins.get(pinName(pin));
    if (!p) throw new Error(`The Uno has no pin ${pin}`);
    return p;
  }

  private ctx(instance: string): DeviceContext {
    const part = this.circuit.partList.find((p) => p.id === instance);
    const pins = part ? getPart(part.partId).pins : [];
    const vcc = pins.find((p) => p.kind === "vcc");
    const gnd = pins.find((p) => p.kind === "gnd");
    const grounded = () => (gnd ? this.signal(ref(instance, gnd.id)).v === 0 && this.circuit.netOf(ref(instance, gnd.id)).length > 1 : false);
    return {
      read: (pinId) => this.signal(ref(instance, pinId)),
      supply: () => {
        if (!grounded()) return 0;
        if (!vcc) return 5; // parts without a VCC pin are powered by their signal
        return this.signal(ref(instance, vcc.id)).v ?? 0;
      },
      grounded,
      now: () => this.time,
    };
  }

  /** Tell the devices on a Uno pin's net that it changed. */
  private notify(pin: number | string): void {
    const r = this.unoRef(pin);
    const sig = this.signal(r);
    for (const x of this.circuit.netOf(r)) {
      const [inst, pinId] = splitRef(x);
      if (inst === this.unoId) continue;
      this.devices.get(inst)?.onSignal?.(this.ctx(inst), pinId, sig);
    }
  }

  private expireTones(): void {
    for (const p of this.pins.values()) if (p.tone?.until != null && this.time >= p.tone.until) p.tone = undefined;
  }

  // ---------- the Arduino API ----------

  readonly api: Arduino = {
    pinMode: (pin, mode) => {
      const p = this.unoPin(pin);
      p.mode = mode;
      if (mode !== "OUTPUT") p.pwm = undefined;
    },
    digitalWrite: (pin, level) => {
      const p = this.unoPin(pin);
      const lv: Level = level ? HIGH : LOW;
      if (p.mode === "OUTPUT") {
        p.level = lv;
        p.pwm = undefined;
      } else {
        // like the real Uno: digitalWrite(HIGH) on an INPUT turns the pull-up on
        p.mode = lv ? "INPUT_PULLUP" : "INPUT";
      }
      this.notify(pin);
    },
    digitalRead: (pin) => {
      this.unoPin(pin);
      const v = this.signal(this.unoRef(pin)).v;
      return v !== null && v >= 2.5 ? HIGH : LOW; // floating reads LOW here (random on a real Uno)
    },
    analogRead: (pin) => {
      const name = pinName(pin);
      if (!name.startsWith("A")) throw new Error(`analogRead needs an analog pin (A0–A5), not ${name}`);
      const v = this.signal(this.unoRef(name)).v ?? 0;
      return Math.max(0, Math.min(1023, Math.round((v / 5) * 1023)));
    },
    analogWrite: (pin, value) => {
      const p = this.unoPin(pin);
      const name = pinName(pin);
      const pwm = getPart("uno").pins.find((x) => x.id === name)?.pwm;
      const v = Math.max(0, Math.min(255, Math.round(value)));
      p.mode = "OUTPUT"; // analogWrite sets the pin to OUTPUT, like the real core
      if (!pwm || this.timerBusy(name)) {
        p.pwm = undefined; // no PWM here: ≥128 is HIGH, below is LOW
        p.level = v >= 128 ? HIGH : LOW;
      } else if (v === 0 || v === 255) {
        p.pwm = undefined;
        p.level = v === 255 ? HIGH : LOW;
      } else {
        p.pwm = v / 255;
      }
      this.notify(pin);
    },
    tone: (pin, frequency, durationMs) => {
      const p = this.unoPin(pin);
      p.mode = "OUTPUT";
      p.tone = { hz: frequency, until: durationMs ? this.time + durationMs : null };
      this.notify(pin);
    },
    noTone: (pin) => {
      this.unoPin(pin).tone = undefined;
      this.notify(pin);
    },
    pulseIn: (pin, level, timeoutUs = 1_000_000) => {
      const r = this.unoRef(pin);
      for (const x of this.circuit.netOf(r)) {
        const [inst, pinId] = splitRef(x);
        const d = this.devices.get(inst);
        if (d?.pulse && level === HIGH) {
          const us = d.pulse(this.ctx(inst), pinId);
          const got = us > 0 && us <= timeoutUs ? us : 0;
          this.time += (got || timeoutUs) / 1000; // pulseIn waits for the echo (or the timeout)
          return got;
        }
      }
      this.time += timeoutUs / 1000;
      return 0;
    },
    servoWrite: (pin, angle) => {
      const p = this.unoPin(pin);
      p.mode = "OUTPUT";
      p.servo = Math.max(0, Math.min(180, angle));
      this.notify(pin);
    },
    delay: function* (ms: number) {
      yield { wait: ms };
    },
    delayMicroseconds: function* (us: number) {
      yield { wait: us / 1000 };
    },
    millis: () => Math.floor(this.time),
    micros: () => Math.floor(this.time * 1000),
    map: arduinoMap,
    constrain: (x, low, high) => Math.max(low, Math.min(high, x)),
    f: (x) => new Float(x),
    // the Gfx is replaced on reset, so every call goes to the current one
    screen: {
      begin: () => this.gfx.begin(),
      clearDisplay: () => this.gfx.clearDisplay(),
      setTextSize: (n) => this.gfx.setTextSize(n),
      setTextColor: () => this.gfx.setTextColor(),
      setCursor: (x, y) => this.gfx.setCursor(x, y),
      drawPixel: (x, y, on) => this.gfx.drawPixel(x, y, on),
      fillRect: (x, y, w, h, on) => this.gfx.fillRect(x, y, w, h, on),
      print: (x) => this.gfx.print(x),
      println: (x) => this.gfx.println(x),
      display: () => this.gfx.display(),
    },
    Serial: {
      begin: () => {
        this.serialOn = true;
      },
      print: (x) => {
        if (this.serialOn) this.write(formatPrint(x));
      },
      println: (x) => {
        if (this.serialOn) this.write((x === undefined ? "" : formatPrint(x)) + "\n");
      },
    },
  };

  /**
   * Timer clashes of the real Uno (plan W3): tone() borrows Timer 2 (PWM on D3, D11),
   * a Servo borrows Timer 1 (PWM on D9, D10).
   */
  private timerBusy(name: string): boolean {
    const toneOn = [...this.pins.values()].some((p) => p.tone);
    const servoOn = [...this.pins.values()].some((p) => p.servo !== undefined);
    return (toneOn && (name === "D3" || name === "D11")) || (servoOn && (name === "D9" || name === "D10"));
  }
}
