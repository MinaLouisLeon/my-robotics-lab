// The robot's parts as the simulator runs them (assembly, plan W10 step A4). Each one checks its own
// power and wiring the way the real part would: no VBAT, no turning wheels; no 5 V, no echo.
import { ref, splitRef, type Circuit, type PinRef } from "../sim/circuit";
import { createDevices } from "../sim/devices";
import type { Device, DeviceContext, Signal } from "../sim/runtime";
import "../sim/robotParts";

/** 0…1 of a pin: its PWM duty, or 1 for HIGH and 0 for LOW. */
export function duty(sig: Signal, logic = 2.5): number {
  if (sig.pwm !== undefined) return sig.pwm;
  return (sig.v ?? 0) >= logic ? 1 : 0;
}

// ---------- power ----------

/** The 7.4 V pack and its switch: + gives the pack's voltage while the switch is on. */
export class Battery implements Device {
  on = true;
  /** 8.4 V full, 7.4 V nominal, 6.4 V empty. */
  volts = 7.8;
  constructor(readonly id: string) {}
  outputs() {
    return { "+": this.on ? this.volts : null };
  }
  state() {
    return { on: this.on, volts: this.volts };
  }
}

/** MINI560 step-down: 5.0 V out while the input is at least 6 V (it needs about 1 V above its output). */
export class Mini560 implements Device {
  constructor(readonly id: string) {}
  private vin(ctx: DeviceContext): number {
    return ctx.read("IN+").v ?? 0;
  }
  outputs(ctx: DeviceContext) {
    const vin = this.vin(ctx);
    return { "OUT+": vin >= 6 ? 5 : vin > 1.5 ? vin - 1 : null };
  }
  state(ctx: DeviceContext) {
    const v = this.outputs(ctx)["OUT+"];
    return { on: v !== null && v >= 4.75, volts: v ?? 0 };
  }
}

// ---------- motors ----------

export interface MotorState {
  /** Turns per minute; negative = backwards (for the robot, whatever side the wheel is on). */
  rpm: number;
  /** Wheel angle in degrees, for the bench to turn it. */
  angle: number;
  /** Volts across the motor right now. */
  volts: number;
}

/** TT gear motor: about 200 rpm at 6 V, speeds up and slows down over ~0.15 s. */
export class TtMotor implements Device {
  volts = 0;
  rpm = 0;
  angle = 0;
  constructor(readonly id: string) {}
  drive(volts: number): void {
    this.volts = volts;
  }
  update(_ctx: DeviceContext, dtMs: number): void {
    const target = Math.abs(this.volts) < 1 ? 0 : (this.volts / 6) * 200; // below ~1 V the gearbox does not turn
    this.rpm += (target - this.rpm) * Math.min(1, dtMs / 150);
    if (Math.abs(this.rpm) < 0.5 && target === 0) this.rpm = 0;
    this.angle = (this.angle + (this.rpm * 360 * dtMs) / 60_000) % 360;
  }
  state(): MotorState {
    return { rpm: this.rpm, angle: this.angle, volts: this.volts };
  }
}

/** One MX1508 channel and the motor on it (`sign` −1 when the motor's red wire is on the second output). */
interface Channel {
  inA: string;
  inB: string;
  motor: TtMotor | null;
  sign: number;
}

/** MX1508 dual H-bridge: each motor gets (IN1 − IN2) × the + supply (IN3 − IN4 for motor B). */
export class Mx1508 implements Device {
  channels: Channel[] = [
    { inA: "IN1", inB: "IN2", motor: null, sign: 1 },
    { inA: "IN3", inB: "IN4", motor: null, sign: 1 },
  ];
  constructor(readonly id: string) {}
  /** Volts on motor A (0) or B (1). */
  out(ctx: DeviceContext, ch: 0 | 1): number {
    const supply = ctx.supply();
    if (supply < 2) return 0;
    const c = this.channels[ch];
    return (duty(ctx.read(c.inA)) - duty(ctx.read(c.inB))) * supply;
  }
  update(ctx: DeviceContext): void {
    this.channels.forEach((c, i) => c.motor?.drive(c.sign * this.out(ctx, i as 0 | 1)));
  }
  state(ctx: DeviceContext) {
    return { a: this.out(ctx, 0), b: this.out(ctx, 1), powered: ctx.supply() >= 2 };
  }
}

// ---------- sensors ----------

/** Line board: each sensor reads HIGH (about 4.5 V) over black, low (0.3 V) over white. */
export class LineBoard implements Device {
  black = { L: false, M: false, R: false };
  constructor(readonly id: string) {}
  set(sensor: "L" | "M" | "R", black: boolean): void {
    this.black = { ...this.black, [sensor]: black };
  }
  outputs(ctx: DeviceContext) {
    const vcc = ctx.supply();
    if (vcc < 3) return { L: null, M: null, R: null };
    const v = (k: "L" | "M" | "R") => (this.black[k] ? vcc * 0.9 : 0.3);
    return { L: v("L"), M: v("M"), R: v("R") };
  }
  state() {
    return { ...this.black };
  }
}

/** HC-SR501 PIR: OUT goes to 3.3 V on movement and stays there about 2.5 s after the last one. */
export class Pir implements Device {
  private until = -Infinity;
  private moving = false;
  constructor(readonly id: string) {}
  /** The student waves a hand (true) or stops (false). */
  setMotion(on: boolean): void {
    this.moving = on;
  }
  update(ctx: DeviceContext): void {
    if (this.moving) this.until = ctx.now() + 2500;
  }
  outputs(ctx: DeviceContext) {
    if (ctx.supply() < 4.5) return { OUT: null };
    return { OUT: this.moving || ctx.now() < this.until ? 3.3 : 0 };
  }
  state(ctx: DeviceContext) {
    return { moving: this.moving, high: this.outputs(ctx).OUT === 3.3 };
  }
}

/** GY-521 (MPU-6050) registers as the sketch reads them over I²C. */
export class Gyro implements Device {
  /** Tilt as the accelerometer sees it, in g (flat on the table: z = 1). */
  accel = { x: 0, y: 0, z: 1 };
  /** Turning speed in °/s, + = to the right (seen from above). */
  turn = 0;
  awake = false;
  private regs = new Uint8Array(128);
  /** Every real gyro reads a little off zero when still: the sketch measures this and takes it away. */
  static readonly BIAS_Z = -42;
  constructor(readonly id: string) {}
  /** I²C address: 0x68 with AD0 to GND, 0x69 with AD0 high. */
  address(ctx: DeviceContext): number {
    return (ctx.read("AD0").v ?? 0) >= 2 ? 0x69 : 0x68;
  }
  writeReg(reg: number, val: number): void {
    this.regs[reg & 0x7f] = val;
    if (reg === 0x6b) this.awake = (val & 0x40) === 0;
  }
  readReg(reg: number): number {
    if (reg === 0x75) return 0x68;
    if (reg === 0x6b) return this.awake ? this.regs[0x6b] : 0x40;
    if (reg >= 0x3b && reg <= 0x48) {
      if (!this.awake) return 0;
      const words = [
        this.accel.x * 16384,
        this.accel.y * 16384,
        this.accel.z * 16384,
        (24 - 36.53) * 340, // 24 °C
        0,
        0,
        -this.turn * 131 + Gyro.BIAS_Z, // Z points up: a turn to the right reads negative
      ];
      const w = Math.max(-32768, Math.min(32767, Math.round(words[(reg - 0x3b) >> 1]))) & 0xffff;
      return (reg - 0x3b) % 2 === 0 ? w >> 8 : w & 0xff;
    }
    return this.regs[reg & 0x7f];
  }
  state() {
    return { accel: this.accel, turn: this.turn, awake: this.awake };
  }
}

/** Four-leg push button: pressed, side 1 (1a, 1b) takes the level of side 2 (2a, 2b). */
export class PushButton implements Device {
  readonly drives = ["1a", "1b"];
  pressed = false;
  constructor(readonly id: string) {}
  press(down = true): void {
    this.pressed = down;
  }
  outputs(ctx: DeviceContext) {
    const v = this.pressed ? ctx.read("2a").v : null;
    return { "1a": v, "1b": v };
  }
  state() {
    return { pressed: this.pressed };
  }
}

// ---------- light and sound ----------

export interface PixelState {
  r: number;
  g: number;
  b: number;
  on: boolean;
}

/** WS2812 status light: shows the colour the last show() sent it, while it has power. */
export class Ws2812 implements Device {
  private rgb = { r: 0, g: 0, b: 0 };
  constructor(readonly id: string) {}
  /** Called by the NeoPixel library's show(): colour already scaled by setBrightness. */
  receive(r: number, g: number, b: number): void {
    this.rgb = { r, g, b };
  }
  update(ctx: DeviceContext): void {
    if (ctx.supply() < 3.5) this.rgb = { r: 0, g: 0, b: 0 }; // loses its colour without power
  }
  state(ctx: DeviceContext): PixelState {
    return { ...this.rgb, on: ctx.supply() >= 3.5 };
  }
}

/**
 * Speaker switched by a 2N2222: it sounds when the transistor's base gets a tone (D41 through 1 kΩ),
 * its emitter is on GND, its collector is on the speaker's −, and the speaker's + has 5 V (through 100 Ω).
 */
export class Speaker implements Device {
  constructor(readonly id: string) {}
  hz(ctx: DeviceContext): number {
    if ((ctx.read("+").v ?? 0) < 4) return 0;
    for (const x of ctx.net("-")) {
      const [inst, pin] = splitRef(x);
      if (pin !== "C" || !inst.startsWith("2n2222")) continue;
      const base = ctx.readRef(ref(inst, "B"));
      if (ctx.readRef(ref(inst, "E")).v === 0 && base.tone) return base.tone;
    }
    return 0;
  }
  state(ctx: DeviceContext) {
    return { hz: this.hz(ctx) };
  }
}

// ---------- the robot ----------

/** One device per part of the robot, motors joined to the driver outputs they are wired to. */
/** The ELEGOO ESP32-S3 module's insides: the camera on its ribbon (the student can take it out). */
export class EspModule implements Device {
  /** The camera's ribbon cable is pushed in. */
  camera = true;
  /** Pictures taken since power-on (each one a little different, like a real camera's). */
  shots = 0;
  constructor(readonly id: string) {}
  state() {
    return { camera: this.camera, shots: this.shots };
  }
}

export function createRobotDevices(circuit: Circuit): Device[] {
  const out: Device[] = createDevices(circuit); // the course's servo and HC-SR04
  const motors = new Map<string, TtMotor>();
  for (const p of circuit.partList) {
    switch (p.partId) {
      case "battery":
        out.push(new Battery(p.id));
        break;
      case "mini560":
        out.push(new Mini560(p.id));
        break;
      case "mx1508":
        out.push(new Mx1508(p.id));
        break;
      case "motor": {
        const m = new TtMotor(p.id);
        motors.set(p.id, m);
        out.push(m);
        break;
      }
      case "line":
        out.push(new LineBoard(p.id));
        break;
      case "pir":
        out.push(new Pir(p.id));
        break;
      case "gyro":
        out.push(new Gyro(p.id));
        break;
      case "pushbutton":
        out.push(new PushButton(p.id));
        break;
      case "ws2812":
        out.push(new Ws2812(p.id));
        break;
      case "speaker":
        out.push(new Speaker(p.id));
        break;
      case "esp32":
        out.push(new EspModule(p.id));
        break;
      case "tft": {
        const t = new TftScreen(p.id);
        t.board = p.on ?? "uno";
        out.push(t);
        break;
      }
    }
  }
  // which motor is on which driver output, and which way round
  for (const d of out) {
    if (!(d instanceof Mx1508)) continue;
    (["MA", "MB"] as const).forEach((side, i) => {
      for (const [pin, sign] of [["1", 1], ["2", -1]] as const) {
        const hit = circuit.netOf(ref(d.id, `${side}1`)).find((x: PinRef) => motors.has(splitRef(x)[0]) && splitRef(x)[1] === pin);
        if (hit) {
          d.channels[i].motor = motors.get(splitRef(hit)[0])!;
          d.channels[i].sign = sign;
        }
      }
    });
  }
  return out;
}

// ---------- the screen ----------

export const TFT_W = 320;
export const TFT_H = 240;

export interface TftState {
  /** 320 × 240 RGB565 colours, landscape, row by row. */
  pixels: Uint16Array;
  /** Goes up with every change, so the bench redraws only then. */
  version: number;
  /** The controller has been started (begin): before that the panel shows plain white. */
  on: boolean;
}

/** The 2.4" TFT's panel: the screen library draws into it, the bench shows it. */
/** One file on the simulated microSD card. */
export interface SdFile {
  name: string;
  data: number[];
  dir?: boolean;
}

/** The microSD card in the shield's slot (a 16 GB FAT32 card unless the student changes it). */
export interface SdCard {
  inserted: boolean;
  fat: 16 | 32 | 0;
  mb: number;
  locked: boolean;
  files: SdFile[];
}

/**
 * The bench's choice of touch pins (the common MCUFRIEND 2.4" pairing): the X plate joins A2 and D8, the Y plate A3
 * and D9. A real shield may use other pins: uno_touch finds them.
 */
export const TOUCH_PLATES = { x: ["A2", "D8"], y: ["A3", "D9"] } as const;
const PLATE_OHMS = 500;

/** 2.4" TFT shield: the panel, its resistive touch plates and the microSD slot. */
export class TftScreen implements Device {
  pixels = new Uint16Array(TFT_W * TFT_H).fill(0xffff);
  version = 0;
  on = false;
  /** Where the student presses, in panel pixels (landscape, 320 × 240), or null. */
  touch: { x: number; y: number } | null = null;
  card: SdCard = { inserted: true, fat: 32, mb: 15193, locked: false, files: [] };
  /** id of the board the shield is pressed onto */
  board = "uno";
  constructor(readonly id: string) {}
  links(): [PinRef, PinRef, number][] {
    const r = (pin: string) => ref(this.board, pin);
    const [xa, xd] = TOUCH_PLATES.x;
    const [ya, yd] = TOUCH_PLATES.y;
    const out: [PinRef, PinRef, number][] = [
      [r(xa), r(xd), PLATE_OHMS],
      [r(ya), r(yd), PLATE_OHMS],
    ];
    // pressed: the two plates touch, so each analog pin also reaches the other plate's digital pin
    if (this.touch) out.push([r(xa), r(yd), PLATE_OHMS * 3], [r(ya), r(xd), PLATE_OHMS * 3]);
    return out;
  }
  changed(): void {
    this.version++;
  }
  /** The Uno restarted: the panel keeps its picture until the sketch draws again (like the real one). */
  state(): TftState {
    return { pixels: this.pixels, version: this.version, on: this.on };
  }
}
