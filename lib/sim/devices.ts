// How each part behaves electrically. The student's hands (press, turn, move the hand)
// are plain methods; what the bench draws comes from state().

import type { Circuit } from "./circuit";
import { OLED_H, OLED_W, type Device, type DeviceContext, type Screen, type Signal } from "./runtime";

/** Brightness 0…1 of an LED input: PWM duty, or fully on above ~2 V. */
function brightness(sig: Signal): number {
  if (sig.v === null) return 0;
  if (sig.pwm !== undefined) return sig.pwm;
  return sig.v >= 2 ? 1 : 0;
}

export interface LedState {
  brightness: number; // 0…1
}

export class Led implements Device {
  constructor(readonly id: string) {}
  state(ctx: DeviceContext): LedState {
    return { brightness: ctx.grounded() ? brightness(ctx.read("SIG")) : 0 };
  }
}

export interface RgbState {
  r: number; // 0…1
  g: number;
  b: number;
}

export class RgbLed implements Device {
  constructor(readonly id: string) {}
  state(ctx: DeviceContext): RgbState {
    if (!ctx.grounded()) return { r: 0, g: 0, b: 0 };
    return { r: brightness(ctx.read("R")), g: brightness(ctx.read("G")), b: brightness(ctx.read("B")) };
  }
}

export interface BuzzerState {
  /** Frequency being played, 0 for silence. */
  hz: number;
}

export class Buzzer implements Device {
  constructor(readonly id: string) {}
  state(ctx: DeviceContext): BuzzerState {
    const sig = ctx.read("SIG");
    return { hz: ctx.grounded() && sig.tone ? sig.tone : 0 };
  }
}

/** Push-button module: OUT = VCC while pressed, pulled to 0 V otherwise. */
export class Button implements Device {
  pressed = false;
  constructor(readonly id: string) {}
  press(down = true): void {
    this.pressed = down;
  }
  outputs(ctx: DeviceContext) {
    const vcc = ctx.supply();
    return { OUT: vcc > 0 ? (this.pressed ? vcc : 0) : null };
  }
  state(): { pressed: boolean } {
    return { pressed: this.pressed };
  }
}

/** Potentiometer: OUT slides from 0 V to VCC as the knob turns. */
export class Potentiometer implements Device {
  /** Knob position 0…1. */
  position = 0.5;
  constructor(readonly id: string) {}
  turn(position: number): void {
    this.position = Math.max(0, Math.min(1, position));
  }
  outputs(ctx: DeviceContext) {
    const vcc = ctx.supply();
    return { OUT: vcc > 0 ? this.position * vcc : null };
  }
  state(): { position: number } {
    return { position: this.position };
  }
}

export interface ServoState {
  angle: number; // where the arm is now
  target: number; // where it is going
  powered: boolean;
}

/** SG90: moves towards the commanded angle at about 60° per 0.1 s. */
export class Servo implements Device {
  angle = 90;
  private target = 90;
  constructor(readonly id: string) {}
  onSignal(_ctx: DeviceContext, pinId: string, sig: Signal): void {
    if (pinId === "SIG" && sig.servo !== undefined) this.target = sig.servo;
  }
  update(ctx: DeviceContext, dtMs: number): void {
    if (ctx.supply() < 4) return;
    const sig = ctx.read("SIG");
    if (sig.servo !== undefined) this.target = sig.servo;
    const maxStep = 0.6 * dtMs; // 600°/s
    const d = this.target - this.angle;
    this.angle += Math.abs(d) <= maxStep ? d : Math.sign(d) * maxStep;
  }
  state(ctx: DeviceContext): ServoState {
    return { angle: this.angle, target: this.target, powered: ctx.supply() >= 4 };
  }
}

/** HC-SR04: a TRIG pulse starts a measurement; pulseIn on ECHO returns 58 µs per cm. */
export class Ultrasonic implements Device {
  /** Distance to the nearest thing in cm, or null for nothing in range. */
  distanceCm: number | null = null;
  private triggered = false;
  private trigHigh = false;
  constructor(readonly id: string) {}
  setDistance(cm: number | null): void {
    this.distanceCm = cm;
  }
  onSignal(ctx: DeviceContext, pinId: string, sig: Signal): void {
    if (pinId !== "TRIG") return;
    const high = (sig.v ?? 0) >= 2.5;
    if (this.trigHigh && !high && ctx.supply() >= 4) this.triggered = true; // falling edge
    this.trigHigh = high;
  }
  pulse(ctx: DeviceContext, pinId: string): number {
    if (pinId !== "ECHO" || !this.triggered || ctx.supply() < 4) return 0;
    this.triggered = false;
    const cm = this.distanceCm;
    if (cm === null || cm < 2 || cm > 400) return 0;
    return Math.round(cm * 58);
  }
  state(): { distanceCm: number | null } {
    return { distanceCm: this.distanceCm };
  }
}

export interface OledState {
  /** 128 × 64 bytes, 1 = lit. All dark when the screen has no power. */
  pixels: Uint8Array;
  /** Goes up by one with every picture received, so the bench redraws only then. */
  version: number;
  on: boolean;
}

/** SSD1306 screen: keeps the last picture display() sent; shows it while it has power. */
export class Oled implements Device, Screen {
  private pixels: Uint8Array = new Uint8Array(OLED_W * OLED_H);
  private version = 0;
  constructor(readonly id: string) {}
  show(pixels: Uint8Array): void {
    this.pixels = pixels;
    this.version++;
  }
  update(ctx: DeviceContext): void {
    // losing power wipes the screen's memory, like the real one
    if (ctx.supply() < 3 && this.pixels.some((p) => p)) {
      this.pixels = new Uint8Array(OLED_W * OLED_H);
      this.version++;
    }
  }
  state(ctx: DeviceContext): OledState {
    return { pixels: this.pixels, version: this.version, on: ctx.supply() >= 3 };
  }
}

/** One device per part on the bench (the Uno itself is the Simulation). */
export function createDevices(circuit: Circuit): Device[] {
  const out: Device[] = [];
  for (const p of circuit.partList) {
    switch (p.partId) {
      case "led":
        out.push(new Led(p.id));
        break;
      case "rgb":
        out.push(new RgbLed(p.id));
        break;
      case "buzzer":
        out.push(new Buzzer(p.id));
        break;
      case "button":
        out.push(new Button(p.id));
        break;
      case "pot":
        out.push(new Potentiometer(p.id));
        break;
      case "servo":
        out.push(new Servo(p.id));
        break;
      case "hcsr04":
        out.push(new Ultrasonic(p.id));
        break;
      case "oled":
        out.push(new Oled(p.id));
        break;
    }
  }
  return out;
}
