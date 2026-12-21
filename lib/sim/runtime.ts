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
/** A net that only a board's pull-up holds high: 5 V, but through the chip's ~35 kΩ. */
const PULLED: Signal = { v: 5 };
const PULLUP_OHMS = 35_000;

/** A part's view of the world: read its own pins. */
export interface DeviceContext {
  read(pinId: string): Signal;
  /** The signal on any pin of the bench (for parts that work together, like a transistor and a speaker). */
  readRef(r: PinRef): Signal;
  /** The pins on the same net as one of this part's pins. */
  net(pinId: string): PinRef[];
  /** Volts between the part's VCC and GND pins (0 when not powered). */
  supply(): number;
  /** True when the part's GND pin reaches the board's ground. */
  grounded(): boolean;
  now(): number; // ms
}

/** A part's simulation. Inputs from the student (press, turn) are plain methods on each device. */
export interface Device {
  readonly id: string;
  /** Voltages the part puts on its output (or supply) pins (null = not driving). */
  outputs?(ctx: DeviceContext): Record<string, number | null>;
  /** Passive pins the part drives through outputs() (a pressed button joins its two sides). */
  readonly drives?: readonly string[];
  /** Called as time passes, for parts that move or remember (servo, buzzer). */
  update?(ctx: DeviceContext, dtMs: number): void;
  /**
   * Resistors inside the part between pins of the bench, as [a, b, ohms] (a shield's touch plates between the
   * board's pins; they change while the plates are pressed together).
   */
  links?(): [PinRef, PinRef, number][];
  /** For pulse-reading sensors (HC-SR04): length in µs of the next pulse on `pinId`. */
  pulse?(ctx: DeviceContext, pinId: string): number;
  /** Told when a board changes one of the nets this part is on. */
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

/** A serial port as a sketch sees it (HardwareSerial). */
export interface SerialApi {
  begin(baud: number, ...rest: unknown[]): void;
  end(): void;
  /** Bytes waiting to be read. */
  available(): number;
  /** The next byte, or -1 when nothing is waiting. */
  read(): number;
  peek(): number;
  /** Sends bytes: one number, a list of bytes, or a string. */
  write(x: number | ArrayLike<number> | string, length?: number): number;
  /** Serial.print(x), print(a.f(x), decimals) and print(n, HEX). */
  print(x: Printable, digits?: number): void;
  println(x?: Printable, digits?: number): void;
  flush(): void;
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
  /** One pass of a busy loop (`while (!Serial.available()) {}`): lets a few µs go by. */
  spin(): SketchStep;
  millis(): number;
  micros(): number;
  map(x: number, inMin: number, inMax: number, outMin: number, outMax: number): number;
  constrain(x: number, low: number, high: number): number;
  f(x: number): Float;
  /** An SSD1306 screen object (Adafruit_SSD1306 screen(128, 64, &Wire, -1)). */
  screen: ScreenApi;
  Serial: SerialApi;
  /** The Mega's (and the ESP32's) extra ports; using one a board does not have is an error. */
  Serial1: SerialApi;
  Serial2: SerialApi;
  Serial3: SerialApi;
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

/** Arduino's print(): a Float with `digits` decimals (2 by default), a whole number in base `digits` (print(n, HEX)). */
export function formatPrint(x: Printable, digits?: number): string {
  if (x instanceof Float) return x.value.toFixed(digits ?? 2);
  if (typeof x === "boolean") return x ? "1" : "0";
  if (typeof x === "number" && digits !== undefined) return Math.trunc(x).toString(digits).toUpperCase();
  return String(x);
}

/** print(n, HEX), print(n, BIN) */
export const DEC = 10;
export const HEX = 16;
export const BIN = 2;

// ---------- boards ----------

/** One serial port of a board: its TX and RX pins (none for a USB-only port) and whether it is the USB one. */
export interface PortDef {
  tx?: string;
  rx?: string;
  /** Printed text shows in the Serial Monitor, and the Monitor's send line types into it. */
  usb?: boolean;
}

/** What makes one kind of board different to a sketch. */
export interface BoardProfile {
  /** The part ids this profile runs on. */
  partIds: string[];
  /** Name of the board in error messages. */
  name: string;
  /** Pin number or name → the pin id on the part ("D13", "A15", "TX"). */
  pinName(pin: number | string): string;
  /** analogRead(): the pins it works on, its top value and the voltage that reads as the top. */
  analog: { pins: (name: string) => boolean; max: number; vref: number };
  /** Volts of a HIGH. */
  logicVolts: number;
  /** "Serial", "Serial1", … */
  ports: Record<string, PortDef>;
  /** I²C pins, for the OLED. */
  i2c?: { sda: string; scl: string };
  /** The reset pin: held LOW, the board stops; let go, it starts its sketch again after `bootMs`. */
  reset?: { pin: string; bootMs: number };
  /** Pins whose PWM is lost while tone() or a servo runs (timer clashes). */
  timerBusy?(state: { tone: boolean; servo: boolean }, name: string): boolean;
}

export const UNO_PROFILE: BoardProfile = {
  partIds: ["uno"],
  name: "Uno",
  pinName,
  analog: { pins: (n) => /^A[0-5]$/.test(n), max: 1023, vref: 5 },
  logicVolts: 5,
  ports: { Serial: { tx: "D1", rx: "D0", usb: true } },
  i2c: { sda: "A4", scl: "A5" },
  reset: { pin: "RESET", bootMs: 1000 },
  // tone() borrows Timer 2 (PWM on D3, D11), a Servo borrows Timer 1 (PWM on D9, D10)
  timerBusy: (s, name) => (s.tone && (name === "D3" || name === "D11")) || (s.servo && (name === "D9" || name === "D10")),
};

interface BoardPin {
  mode: PinMode;
  level: Level;
  pwm?: number;
  tone?: { hz: number; until: number | null };
  servo?: number;
}

/** A byte on its way: it can be read once the time reaches `at`. */
interface RxByte {
  b: number;
  at: number;
}

interface Port {
  def: PortDef;
  on: boolean;
  baud: number;
  rx: RxByte[];
  /** When the last byte sent has left the TX pin. */
  txFreeAt: number;
}

/** How much virtual time one pass through loop() costs when it never waits (ms). */
const LOOP_COST_MS = 0.05;
/** Time a board spends handing one byte to a serial port (ms). */
const WRITE_COST_MS = 0.003;
/** One pass of a busy loop (ms). */
const SPIN_MS = 0.01;
/** Bytes kept per receive buffer (the real ones hold 64; more is kept here so a slow sketch loses nothing it would not). */
const RX_LIMIT = 4096;

/** One board running its sketch. */
export class Core {
  readonly pins = new Map<string, BoardPin>();
  behaviour: Behaviour | null = null;
  /** Makes a fresh behaviour: a reset starts the sketch's globals over, like the real board. */
  factory: (() => Behaviour) | null = null;
  step: SketchStep | null = null;
  phase: "setup" | "loop" = "setup";
  wakeAt = 0;
  serialOut = "";
  serialChars = 0;
  lastPrint = -Infinity;
  ports = new Map<string, Port>();
  gfx: Gfx;
  /** Held in reset by its RESET pin. */
  held = false;
  /** Starts its sketch again at this time (after a reset). */
  bootAt: number | null = null;
  readonly api: Arduino;

  constructor(
    readonly id: string,
    readonly partId: string,
    readonly profile: BoardProfile,
    sim: Simulation,
  ) {
    this.gfx = new Gfx(() => {});
    this.api = sim.makeApi(this);
  }

  get running(): boolean {
    return this.behaviour !== null;
  }
}

export interface SimulationOptions {
  /** The kinds of board that run sketches (default: the Uno). Every part matching one becomes a core. */
  boards?: BoardProfile[];
}

export class Simulation {
  readonly circuit: Circuit;
  private devices = new Map<string, Device>();
  private time = 0; // ms
  readonly cores: Core[] = [];
  private coreOf = new Map<string, Core>();
  private resistorCache: Map<PinRef, [PinRef, number][]> | null = null;

  constructor(circuit: Circuit, devices: Device[] = [], options: SimulationOptions = {}) {
    // its own copy: turning a switch here must not change the bench's circuit (its checks see switches on)
    this.circuit = Circuit.fromJSON(circuit.toJSON());
    for (const d of devices) this.devices.set(d.id, d);
    const boards = options.boards ?? [UNO_PROFILE];
    for (const p of circuit.partList) {
      const profile = boards.find((b) => b.partIds.includes(p.partId));
      if (!profile) continue;
      const core = new Core(p.id, p.partId, profile, this);
      this.cores.push(core);
      this.coreOf.set(p.id, core);
    }
    if (this.cores.length === 0) throw new Error(options.boards ? "There is no board on the bench" : "There is no Uno on the bench");
    this.reset();
  }

  /** The first board: the only one on the course bench. */
  get main(): Core {
    return this.cores[0];
  }

  /** The first board's Arduino API (what the course's sketches call). */
  get api(): Arduino {
    return this.main.api;
  }

  core(id: string): Core {
    const c = this.coreOf.get(id);
    if (!c) throw new Error(`No board "${id}"`);
    return c;
  }

  // ---------- control ----------

  /** Power-on state: every pin an INPUT, time 0, empty Serial Monitors. */
  reset(): void {
    this.time = 0;
    for (const c of this.cores) {
      this.powerOn(c);
      c.behaviour = null;
      c.held = false;
      c.bootAt = null;
    }
  }

  private powerOn(c: Core): void {
    c.pins.clear();
    for (const pin of getPart(c.partId).pins) {
      if (pin.kind === "digital" || pin.kind === "analog" || pin.kind === "in" || pin.kind === "out") c.pins.set(pin.id, { mode: "INPUT", level: LOW });
    }
    c.serialOut = "";
    c.serialChars = 0;
    c.lastPrint = -Infinity;
    c.ports.clear();
    for (const [name, def] of Object.entries(c.profile.ports)) c.ports.set(name, { def, on: false, baud: 0, rx: [], txFreeAt: 0 });
    c.gfx = new Gfx((pixels) => this.sendToScreen(c, pixels));
    c.step = null;
    c.phase = "setup";
    c.wakeAt = this.time;
  }

  /** Load a behaviour on the first board and restart from setup(). */
  start(behaviour: Behaviour): void {
    this.reset();
    this.startOn(this.main.id, behaviour);
  }

  /**
   * Load a behaviour on one board (the others keep running) and start it from setup().
   * Given a function, a reset of the board makes a fresh behaviour with it (its globals start over).
   */
  startOn(id: string, sketch: Behaviour | (() => Behaviour)): void {
    const c = this.core(id);
    const behaviour = typeof sketch === "function" ? sketch() : sketch;
    c.factory = typeof sketch === "function" ? sketch : null;
    const out = c.serialOut;
    const chars = c.serialChars;
    this.powerOn(c);
    c.serialOut = out; // a board that is started late keeps what it printed (nothing, normally)
    c.serialChars = chars;
    c.behaviour = behaviour;
    c.step = behaviour.setup(c.api);
  }

  /** Keep a started board off for `ms` (it starts from setup() then, as after a reset). */
  delayStart(id: string, ms: number): void {
    const c = this.core(id);
    c.step = null;
    c.bootAt = this.time + ms;
  }

  stop(): void {
    for (const c of this.cores) {
      c.behaviour = null;
      c.step = null;
      for (const p of c.pins.values()) p.tone = undefined;
    }
  }

  get running(): boolean {
    return this.cores.some((c) => c.behaviour !== null);
  }

  /** Let `ms` of virtual time pass: run the sketches (earliest first, so messages stay in order), then let the devices move. */
  advance(ms: number): void {
    const target = this.time + ms;
    let guard = 0;
    while (true) {
      let next: Core | null = null;
      let at = Infinity;
      for (const c of this.cores) {
        if (c.held || !c.behaviour) continue;
        const t = c.bootAt ?? (c.step ? c.wakeAt : Infinity);
        if (t < at) {
          at = t;
          next = c;
        }
      }
      if (!next || at > target) break;
      this.time = Math.max(this.time, at);
      const c = next;
      if (c.bootAt !== null) {
        // out of reset: the sketch starts again from setup()
        c.bootAt = null;
        this.powerOn(c);
        if (c.factory) c.behaviour = c.factory();
        c.step = c.behaviour!.setup(c.api);
        continue;
      }
      const r = c.step!.next();
      if (r.done) {
        // loop() starts right after setup(); each later pass costs a little time
        c.wakeAt = this.time + (c.phase === "loop" ? LOOP_COST_MS : 0);
        c.phase = "loop";
        c.step = c.behaviour!.loop(c.api);
      } else {
        c.wakeAt = this.time + r.value.wait;
      }
      if (++guard > 2_000_000) throw new Error("The sketch never waits: it is stuck in a loop");
    }
    this.time = Math.max(this.time, target); // pulseIn and prints may have gone a little past
    this.expireTones();
    for (const d of this.devices.values()) d.update?.(this.ctx(d.id), ms);
  }

  get now(): number {
    return this.time;
  }

  /** What the first board printed (its Serial Monitor). */
  get serial(): string {
    return this.main.serialOut;
  }

  /** How many characters the first board has ever printed (the kept text is trimmed; this is not). */
  get serialCount(): number {
    return this.main.serialChars;
  }

  /** The first board's TX LED: lit for a moment after each print. */
  get txLit(): boolean {
    return this.txLitOf(this.main.id);
  }

  serialOf(id: string): string {
    return this.core(id).serialOut;
  }
  serialCountOf(id: string): number {
    return this.core(id).serialChars;
  }
  txLitOf(id: string): boolean {
    return this.time - this.core(id).lastPrint < 60;
  }

  /** Text typed into a board's Serial Monitor: it arrives on its USB port (when the sketch has begun it). */
  sendSerial(id: string, text: string): void {
    const c = this.core(id);
    const port = [...c.ports.values()].find((p) => p.def.usb);
    if (!port || !port.on || c.held) return;
    const byteMs = 10_000 / (port.baud || 115200);
    let at = this.time;
    for (const ch of text) {
      at += byteMs;
      port.rx.push({ b: ch.charCodeAt(0) & 0xff, at });
    }
  }

  /** True when the first board's pin is HIGH (the L LED follows D13 whatever is wired to it). */
  unoHigh(pin: number | string): boolean {
    return this.pinHigh(this.main.id, pin);
  }

  pinHigh(id: string, pin: number | string): boolean {
    const c = this.core(id);
    const p = c.pins.get(c.profile.pinName(pin));
    if (!p || p.mode !== "OUTPUT") return false;
    return p.pwm !== undefined ? p.pwm > 0.5 : p.level === HIGH;
  }

  private write(c: Core, text: string): void {
    c.serialOut += text;
    c.serialChars += text.length;
    c.lastPrint = this.time;
    // keep the last few hundred lines: a sketch printing every 15 ms would fill memory
    if (c.serialOut.length > 24_000) c.serialOut = c.serialOut.slice(c.serialOut.indexOf("\n", 4_000) + 1);
  }

  /** display(): the picture reaches every OLED whose SDA and SCL reach the board's I²C pins, and that has power. */
  private sendToScreen(c: Core, pixels: Uint8Array): void {
    const i2c = c.profile.i2c;
    if (!i2c) return;
    for (const p of this.circuit.partList) {
      if (p.partId !== "oled") continue;
      const sda = this.circuit.connected(ref(p.id, "SDA"), ref(c.id, i2c.sda));
      const scl = this.circuit.connected(ref(p.id, "SCL"), ref(c.id, i2c.scl));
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

  /** A power switch on (its two pins joined) or off (apart). */
  setSwitch(id: string, on: boolean): void {
    this.circuit.setOpen(id, !on);
  }

  hasDevice(id: string): boolean {
    return this.devices.has(id);
  }

  // ---------- nets ----------

  /** The signal on the net of any pin on the bench. */
  signal(r: PinRef): Signal {
    return this.netSignal(r, true);
  }

  private netSignal(r: PinRef, throughResistors: boolean): Signal {
    const net = this.circuit.netOf(r);
    let sig: Signal = FLOATING;
    let pullup = false;
    for (const x of net) {
      const [inst, pinId] = splitRef(x);
      const def = this.circuit.pinDef(x);
      const core = this.coreOf.get(inst);
      if (core) {
        if (def.kind === "power5v") return { v: 5 };
        if (def.kind === "power3v3") return { v: 3.3 };
        if (def.kind === "gnd") return { v: 0 };
        const p = core.pins.get(pinId);
        if (!p) continue;
        const hi = core.profile.logicVolts;
        if (p.mode === "OUTPUT") {
          if (p.tone) sig = { v: hi, pwm: 0.5, tone: p.tone.hz };
          else if (p.servo !== undefined) sig = { v: 0, servo: p.servo };
          else if (p.pwm !== undefined) sig = { v: hi * p.pwm, pwm: p.pwm };
          else sig = { v: p.level ? hi : 0 };
        } else if (p.mode === "INPUT_PULLUP") pullup = true;
      } else if (def.kind === "gnd" && this.isGroundSource(inst)) {
        return { v: 0 };
      } else if (def.kind === "out" || def.kind === "supply" || (def.kind === "passive" && this.devices.get(inst)?.drives?.includes(pinId))) {
        const d = this.devices.get(inst);
        const v = d?.outputs ? d.outputs(this.ctx(inst))[pinId] : def.kind === "supply" ? def.volts : undefined;
        if (v !== undefined && v !== null) {
          if (def.kind === "supply") return { v };
          sig = { v };
        }
      }
    }
    if (sig.v === null && throughResistors) {
      // nothing drives the net: a resistor to a driven net pulls it (one level: dividers, series resistors)
      const legs = this.resistorLegs(net);
      if (legs.length) {
        let g = 0;
        let i = 0;
        let only: Signal | null = null;
        let driven = 0;
        for (const [other, legOhms] of legs) {
          const s = this.netSignal(other, false);
          if (s.v === null) continue;
          const ohms = s === PULLED ? legOhms + PULLUP_OHMS : legOhms;
          g += 1 / ohms;
          i += s.v / ohms;
          only = s;
          driven++;
        }
        if (pullup) {
          g += 1 / PULLUP_OHMS; // the board's own pull-up
          i += 5 / PULLUP_OHMS;
        }
        if (driven === 1 && !pullup && only) return only; // a series resistor passes the signal on
        if (driven > 0) return { v: i / g };
      }
    }
    if (sig.v === null && pullup) return PULLED;
    return sig;
  }

  /** A battery's − (or a converter's OUT−) is ground for everything on it. */
  private isGroundSource(inst: string): boolean {
    const part = this.circuit.partList.find((p) => p.id === inst);
    return !!part && getPart(part.partId).pins.some((p) => p.kind === "supply");
  }

  /** For each resistor leg on this net: the pin at the resistor's other end and its value. */
  private resistorLegs(net: PinRef[]): [PinRef, number][] {
    if (!this.resistorCache) {
      this.resistorCache = new Map();
      for (const p of this.circuit.partList) {
        const def = getPart(p.partId);
        if (!def.ohms || def.pins.length !== 2) continue;
        const [a, b] = def.pins.map((x) => ref(p.id, x.id));
        this.resistorCache.set(a, [[b, def.ohms]]);
        this.resistorCache.set(b, [[a, def.ohms]]);
      }
    }
    const out: [PinRef, number][] = [];
    for (const x of net) out.push(...(this.resistorCache.get(x) ?? []));
    for (const d of this.devices.values()) {
      if (!d.links) continue;
      for (const [a, b, ohms] of d.links()) {
        if (net.includes(a)) out.push([b, ohms]);
        if (net.includes(b)) out.push([a, ohms]);
      }
    }
    return out;
  }

  /** True when a signal sent at `from` arrives at `to`: on the same net, or through one resistor. */
  reaches(from: PinRef, to: PinRef): boolean {
    if (this.circuit.connected(from, to)) return true;
    const net = this.circuit.netOf(to);
    return this.resistorLegs(net).some(([other]) => this.circuit.connected(other, from));
  }

  /** A part's view of its own pins (devices and libraries use it). */
  ctxOf(instance: string): DeviceContext {
    return this.ctx(instance);
  }

  private ctx(instance: string): DeviceContext {
    const part = this.circuit.partList.find((p) => p.id === instance);
    const pins = part ? getPart(part.partId).pins : [];
    const vcc = pins.find((p) => p.kind === "vcc");
    const gnd = pins.find((p) => p.kind === "gnd");
    const grounded = () => (gnd ? this.signal(ref(instance, gnd.id)).v === 0 && this.circuit.netOf(ref(instance, gnd.id)).length > 1 : false);
    return {
      read: (pinId) => this.signal(ref(instance, pinId)),
      readRef: (r) => this.signal(r),
      net: (pinId) => this.circuit.netOf(ref(instance, pinId)),
      supply: () => {
        if (!grounded()) return 0;
        if (!vcc) return 5; // parts without a VCC pin are powered by their signal
        return this.signal(ref(instance, vcc.id)).v ?? 0;
      },
      grounded,
      now: () => this.time,
    };
  }

  /** Tell the parts on a board pin's net that it changed, and boards whose RESET it is. */
  private notify(c: Core, pinId: string): void {
    const r = ref(c.id, pinId);
    const sig = this.signal(r);
    for (const x of this.circuit.netOf(r)) {
      const [inst, id] = splitRef(x);
      if (inst === c.id) continue;
      this.devices.get(inst)?.onSignal?.(this.ctx(inst), id, sig);
    }
    this.checkResets();
  }

  /** A board whose RESET pin is pulled LOW stops; let go, it boots again. */
  private checkResets(): void {
    for (const c of this.cores) {
      const rs = c.profile.reset;
      if (!rs || this.circuit.netOf(ref(c.id, rs.pin)).length < 2) continue;
      const low = this.signal(ref(c.id, rs.pin)).v === 0;
      if (low && !c.held) {
        c.held = true;
        c.bootAt = null;
        const out = c.serialOut;
        const chars = c.serialChars;
        this.powerOn(c);
        c.serialOut = out;
        c.serialChars = chars;
      } else if (!low && c.held) {
        c.held = false;
        c.bootAt = this.time + rs.bootMs;
      }
    }
  }

  private expireTones(): void {
    for (const c of this.cores) for (const p of c.pins.values()) if (p.tone?.until != null && this.time >= p.tone.until) p.tone = undefined;
  }

  // ---------- serial ports ----------

  /** Sends bytes out of a port: to the Serial Monitor (USB) and to every board whose RX pin the TX pin reaches. */
  private send(c: Core, name: string, bytes: number[]): void {
    const port = c.ports.get(name)!;
    if (!port.on) return;
    this.time += bytes.length * WRITE_COST_MS; // the chip spends a few µs on each byte it hands to the port
    if (port.def.usb) this.write(c, String.fromCharCode(...bytes));
    if (!port.def.tx) return;
    const byteMs = 10_000 / port.baud; // 8 data bits + start + stop
    const start = Math.max(this.time, port.txFreeAt);
    port.txFreeAt = start + bytes.length * byteMs;
    const from = ref(c.id, port.def.tx);
    for (const other of this.cores) {
      if (other === c || other.held) continue;
      for (const p of other.ports.values()) {
        if (!p.on || !p.def.rx || !this.reaches(from, ref(other.id, p.def.rx))) continue;
        const garbled = Math.abs(p.baud - port.baud) > port.baud * 0.03; // wrong speed: the bytes arrive as rubbish
        bytes.forEach((b, i) => {
          if (p.rx.length < RX_LIMIT) p.rx.push({ b: garbled ? (b ^ 0x5a) & 0xff : b, at: start + (i + 1) * byteMs });
        });
      }
    }
  }

  private serialApi(c: Core, name: string): SerialApi {
    const port = () => {
      const p = c.ports.get(name);
      if (!p) throw new Error(`The ${c.profile.name} has no ${name}`);
      return p;
    };
    const ready = (p: Port) => {
      let n = 0;
      for (const x of p.rx) if (x.at <= this.time) n++;
      else break;
      return n;
    };
    const out = (bytes: number[]) => this.send(c, name, bytes);
    const text = (s: string) => out([...s].map((ch) => ch.charCodeAt(0) & 0xff));
    return {
      begin: (baud) => {
        const p = port();
        p.on = true;
        p.baud = baud;
        p.rx = [];
        if (p.def.tx) {
          // an idle UART line sits HIGH
          const pin = c.pins.get(p.def.tx);
          if (pin) {
            pin.mode = "OUTPUT";
            pin.level = HIGH;
            this.notify(c, p.def.tx);
          }
        }
      },
      end: () => {
        port().on = false;
      },
      available: () => ready(port()),
      read: () => {
        const p = port();
        return ready(p) ? p.rx.shift()!.b : -1;
      },
      peek: () => {
        const p = port();
        return ready(p) ? p.rx[0].b : -1;
      },
      write: (x, length) => {
        if (typeof x === "number") out([x & 0xff]);
        else if (typeof x === "string") text(x);
        else out(Array.from(x).slice(0, length ?? x.length).map((b) => b & 0xff));
        return typeof x === "number" ? 1 : (length ?? x.length);
      },
      print: (x, digits) => text(formatPrint(x, digits)),
      println: (x, digits) => text((x === undefined ? "" : formatPrint(x, digits)) + "\r\n"),
      flush: () => {},
    };
  }

  // ---------- the Arduino API ----------

  /** The functions one board's sketch calls. */
  makeApi(c: Core): Arduino {
    const pinOf = (pin: number | string): [string, BoardPin] => {
      const name = c.profile.pinName(pin);
      const p = c.pins.get(name);
      if (!p) throw new Error(`The ${c.profile.name} has no pin ${pin}`);
      return [name, p];
    };
    const timerBusy = (name: string) => {
      const pins = [...c.pins.values()];
      return c.profile.timerBusy?.({ tone: pins.some((p) => p.tone), servo: pins.some((p) => p.servo !== undefined) }, name) ?? false;
    };
    const usb = Object.entries(c.profile.ports).find(([, d]) => d.usb)?.[0] ?? "Serial";
    const serial = (name: string) => this.serialApi(c, name);
    const usbApi = serial(usb);
    return {
      pinMode: (pin, mode) => {
        const [name, p] = pinOf(pin);
        p.mode = mode;
        if (mode !== "OUTPUT") p.pwm = undefined;
        this.notify(c, name);
      },
      digitalWrite: (pin, level) => {
        const [name, p] = pinOf(pin);
        const lv: Level = level ? HIGH : LOW;
        if (p.mode === "OUTPUT") {
          p.level = lv;
          p.pwm = undefined;
        } else {
          // like the real AVR: digitalWrite(HIGH) on an INPUT turns the pull-up on
          p.mode = lv ? "INPUT_PULLUP" : "INPUT";
        }
        this.notify(c, name);
      },
      digitalRead: (pin) => {
        const [name] = pinOf(pin);
        const v = this.signal(ref(c.id, name)).v;
        return v !== null && v >= c.profile.logicVolts / 2 ? HIGH : LOW; // floating reads LOW here (random on a real board)
      },
      analogRead: (pin) => {
        const name = c.profile.pinName(pin);
        const { pins, max, vref } = c.profile.analog;
        if (!pins(name)) throw new Error(`analogRead needs an analog pin, not ${name}`);
        const v = this.signal(ref(c.id, name)).v ?? 0;
        return Math.max(0, Math.min(max, Math.round((v / vref) * max)));
      },
      analogWrite: (pin, value) => {
        const [name, p] = pinOf(pin);
        const pwm = getPart(c.partId).pins.find((x) => x.id === name)?.pwm;
        const v = Math.max(0, Math.min(255, Math.round(value)));
        p.mode = "OUTPUT"; // analogWrite sets the pin to OUTPUT, like the real core
        if (!pwm || timerBusy(name)) {
          p.pwm = undefined; // no PWM here: ≥128 is HIGH, below is LOW
          p.level = v >= 128 ? HIGH : LOW;
        } else if (v === 0 || v === 255) {
          p.pwm = undefined;
          p.level = v === 255 ? HIGH : LOW;
        } else {
          p.pwm = v / 255;
        }
        this.notify(c, name);
      },
      tone: (pin, frequency, durationMs) => {
        const [name, p] = pinOf(pin);
        p.mode = "OUTPUT";
        p.tone = { hz: frequency, until: durationMs ? this.time + durationMs : null };
        this.notify(c, name);
      },
      noTone: (pin) => {
        const [name, p] = pinOf(pin);
        p.tone = undefined;
        this.notify(c, name);
      },
      pulseIn: (pin, level, timeoutUs = 1_000_000) => {
        const [name] = pinOf(pin);
        for (const x of this.circuit.netOf(ref(c.id, name))) {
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
        const [name, p] = pinOf(pin);
        p.mode = "OUTPUT";
        p.servo = Math.max(0, Math.min(180, angle));
        this.notify(c, name);
      },
      delay: function* (ms: number) {
        yield { wait: ms };
      },
      delayMicroseconds: function* (us: number) {
        yield { wait: us / 1000 };
      },
      spin: function* () {
        yield { wait: SPIN_MS };
      },
      millis: () => Math.floor(this.time),
      micros: () => Math.floor(this.time * 1000),
      map: arduinoMap,
      constrain: (x, low, high) => Math.max(low, Math.min(high, x)),
      f: (x) => new Float(x),
      // the Gfx is replaced on reset, so every call goes to the current one
      screen: {
        begin: () => c.gfx.begin(),
        clearDisplay: () => c.gfx.clearDisplay(),
        setTextSize: (n) => c.gfx.setTextSize(n),
        setTextColor: () => c.gfx.setTextColor(),
        setCursor: (x, y) => c.gfx.setCursor(x, y),
        drawPixel: (x, y, on) => c.gfx.drawPixel(x, y, on),
        fillRect: (x, y, w, h, on) => c.gfx.fillRect(x, y, w, h, on),
        print: (x) => c.gfx.print(x),
        println: (x) => c.gfx.println(x),
        display: () => c.gfx.display(),
      },
      Serial: {
        ...usbApi,
        // the course's sketches print "\n" line ends (what the Monitor shows is the same)
        println: (x, digits) => usbApi.print((x === undefined ? "" : formatPrint(x, digits)) + "\n"),
      },
      Serial1: serial("Serial1"),
      Serial2: serial("Serial2"),
      Serial3: serial("Serial3"),
    };
  }
}
