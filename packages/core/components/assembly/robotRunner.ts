"use client";

// Runs a lesson's sketches on the robot bench (plan W10 step A4): steps the simulated boards every
// 15 ms, plays the speaker, and publishes what each part shows. Like the course's runner, it is kept
// apart from React state: parts subscribe to just what they show.

import { useSyncExternalStore } from "react";
import type { Circuit, PinRef } from "../../lib/sim/circuit";
import type { Simulation } from "../../lib/sim/runtime";
import { freeSimulation, robotSimulation, startSketches, type SketchOnBoard } from "../../lib/assembly/robotSim";
import { Battery, EspModule, Gyro, LineBoard, Pir, PushButton, TftScreen, type MotorState, type PixelState } from "../../lib/assembly/devices";
import type { Button, BuzzerState, LedState, OledState, Potentiometer, RgbState, ServoState, Ultrasonic } from "../../lib/sim/devices";
import { lookCache, type BenchLive, type LiveLook } from "../bench/live";
import { SerialLog, type SerialLine } from "../bench/serialLog";

const STEP_MS = 15;
const MAX_STEP_MS = 250;
const VOLUME = 0.05;
const MIN_PRESS_MS = 60;

/** What the student's hands are doing: kept across runs. */
export interface Hands {
  /** The battery pack itself on (its own power, whatever the switches do). */
  batteryOn: boolean;
  /** Power switches turned off, by part id (a switch not listed is on: its two pins joined). */
  switches: Record<string, boolean>;
  batteryVolts: number;
  line: { L: boolean; M: boolean; R: boolean };
  motion: boolean;
  /** Gyro: turning speed in °/s (+ = right) and tilt (accel x / y in g). */
  turn: number;
  tiltX: number;
  tiltY: number;
  /** HC-SR04: cm, null = nothing in front. */
  distance: number | null;
  /** A microSD card is in the TFT shield's slot. */
  sdCard: boolean;
  /** The ESP32 module's camera ribbon is pushed in. */
  camera: boolean;
}

/** What the bench shows of one part. */
export interface RobotLook {
  /** Wheel angle in degrees (motors). */
  angle?: number;
  rpm?: number;
  /** Servo arm angle. */
  servo?: number;
  pressed?: boolean;
  /** WS2812 colour, null when dark. */
  colour?: string | null;
  /** Speaker note (0 = silent). */
  hz?: number;
  /** TFT: version of the picture (the pixels are read from the runner). */
  screen?: number;
  /** MINI560: its 5 V is there. */
  on?: boolean;
  /** Free build, the course's parts: LED brightness, RGB colour, OLED picture, knob position. */
  brightness?: number;
  rgb?: RgbState;
  oled?: OledState;
  knob?: number;
}

export interface RunState {
  running: boolean;
  /** The Serial Monitor text of each board. */
  serial: Record<string, string>;
  /** Every board's output line by line, in the order printed, with the sketch time each line started at. */
  lines: SerialLine[];
  soundOn: boolean;
  /** Why the bench stopped the run, if it did. */
  note: string | null;
  /** Sketch time in ms. */
  time: number;
  /** Meter readings (volts against GND) at the points set with setMeter, null = nothing there. */
  meter: Record<string, number | null>;
}

const DEFAULT_HANDS: Hands = {
  batteryOn: true,
  switches: {},
  batteryVolts: 7.8,
  line: { L: false, M: false, R: false },
  motion: false,
  turn: 0,
  tiltX: 0,
  tiltY: 0,
  distance: 40,
  sdCard: true,
  camera: true,
};

/** A tap on the screen lasts at least this long in sketch time, so the sketch's loop sees it. */
const MIN_TOUCH_MS = 120;

function hex(p: PixelState): string | null {
  if (!p.on || p.r + p.g + p.b === 0) return null;
  // the light is bright even when the numbers are small: lift them for the screen
  const k = 255 / Math.max(p.r, p.g, p.b);
  const c = (v: number) => Math.round(v * Math.min(k, 3)).toString(16).padStart(2, "0");
  return `#${c(Math.min(255, p.r))}${c(Math.min(255, p.g))}${c(Math.min(255, p.b))}`;
}

function same(a: RobotLook, b: RobotLook): boolean {
  return (
    a.angle === b.angle &&
    a.servo === b.servo &&
    a.pressed === b.pressed &&
    a.colour === b.colour &&
    a.hz === b.hz &&
    a.screen === b.screen &&
    a.on === b.on &&
    a.rpm === b.rpm &&
    a.brightness === b.brightness &&
    a.rgb?.r === b.rgb?.r &&
    a.rgb?.g === b.rgb?.g &&
    a.rgb?.b === b.rgb?.b &&
    a.oled?.version === b.oled?.version &&
    a.oled?.on === b.oled?.on &&
    a.knob === b.knob
  );
}

export class RobotRunner {
  private sim: Simulation | null = null;
  private circuit: Circuit | null = null;
  private version = "";
  /** Free build: any boards (the course's Uno too) and the course's parts. */
  private free = false;
  private knobs = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private audio: AudioContext | null = null;
  private voices = new Map<string, { osc: OscillatorNode; gain: GainNode }>();
  private hands: Hands = DEFAULT_HANDS;
  private pressed = new Map<string, boolean>();
  private pressStart = new Map<string, number>();
  private releaseAt = new Map<string, number>();
  /** Where the student presses the TFT, in panel pixels. */
  private touch: { x: number; y: number } | null = null;
  private touchStart = 0;
  private touchReleaseAt: number | null = null;

  private looks = new Map<string, RobotLook>();
  private state: RunState = { running: false, serial: {}, lines: [], soundOn: true, note: null, time: 0, meter: {} };
  private log = new SerialLog();
  /** How many characters of each board's output are in the log. */
  private logged = new Map<string, number>();
  private meterAt: PinRef[] = [];
  private lookListeners = new Map<string, Set<() => void>>();
  private listeners = new Set<() => void>();
  private handListeners = new Set<() => void>();

  constructor() {
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisibility);
  }

  // ---------- subscriptions ----------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;
  subscribeHands = (fn: () => void) => {
    this.handListeners.add(fn);
    return () => this.handListeners.delete(fn);
  };
  getHands = () => this.hands;

  subscribeLook(id: string, fn: () => void) {
    let set = this.lookListeners.get(id);
    if (!set) this.lookListeners.set(id, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }
  lookOf(id: string): RobotLook {
    let l = this.looks.get(id);
    if (!l) this.looks.set(id, (l = {}));
    return l;
  }
  /** The TFT's pixels (RGB565, 320 × 240), or null before any sketch drew on it. */
  screenPixels(id: string): Uint16Array | null {
    if (!this.sim?.hasDevice(id)) return null;
    const s = this.sim.device<TftScreen>(id);
    return s.on ? s.pixels : null;
  }

  private setLook(id: string, look: RobotLook) {
    const old = this.looks.get(id);
    if (old && same(old, look)) return;
    this.looks.set(id, look);
    for (const fn of this.lookListeners.get(id) ?? []) fn();
  }
  private setState(patch: Partial<RunState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  // ---------- control ----------

  /** The robot on the bench (a new version or lesson): nothing running. */
  setCircuit(circuit: Circuit, version: string, free = false) {
    this.stop();
    this.circuit = circuit;
    this.version = version;
    this.free = free;
    this.sim = null;
    this.publishIdle();
  }

  /** Power up and run these sketches. Call from a click (sound needs one). */
  start(runs: readonly SketchOnBoard[]) {
    if (!this.circuit) return;
    this.halt();
    let sim: Simulation;
    try {
      sim = this.free ? freeSimulation(this.circuit) : robotSimulation(this.circuit);
      startSketches(sim, this.version, runs);
    } catch (e) {
      this.setState({ note: (e as Error).message });
      return;
    }
    this.sim = sim;
    this.applyHands();
    this.wakeAudio();
    this.log.clear();
    this.logged.clear();
    this.setState({ running: true, serial: {}, lines: [], note: null, time: 0, meter: {} });
    this.last = performance.now();
    this.publish();
    this.timer = setInterval(this.tick, STEP_MS);
  }

  stop(note: string | null = null) {
    this.halt();
    if (this.sim) this.sim.stop();
    this.silence();
    if (this.state.running || note) this.setState({ running: false, note });
    this.publishIdle();
  }

  /** Points the meter reads while running (lesson 1). */
  setMeter(points: PinRef[]) {
    this.meterAt = points;
  }

  /** Text typed in a board's Serial Monitor. */
  send(board: string, text: string) {
    this.sim?.sendSerial(board, text);
  }

  clearSerial(board: string) {
    this.log.clear(board);
    this.setState({ serial: { ...this.state.serial, [board]: "" }, lines: this.log.snapshot() });
    this.cleared.set(board, this.sim?.serialCountOf(board) ?? 0);
  }
  private cleared = new Map<string, number>();

  setSound(on: boolean) {
    this.setState({ soundOn: on });
    if (on) this.wakeAudio();
    else this.silence();
  }

  dispose() {
    this.stop();
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisibility);
    void this.audio?.close();
    this.audio = null;
  }

  // ---------- the student's hands ----------

  /** Is this power switch on (passing power from its pin 1 to its pin 2)? */
  switchOn(id: string): boolean {
    return this.hands.switches[id] !== false;
  }

  /** Flips a power switch: it joins or cuts its two pins. The battery stays as it is. */
  toggleSwitch(id: string) {
    this.setHands({ switches: { ...this.hands.switches, [id]: !this.switchOn(id) } });
  }

  /** What kind of part this is, on the bench now. */
  partIdOf(id: string): string | undefined {
    return this.circuit?.partList.find((p) => p.id === id)?.partId;
  }

  setHands(patch: Partial<Hands>) {
    this.hands = { ...this.hands, ...patch };
    for (const fn of this.handListeners) fn();
    this.applyHands();
    if (this.sim) this.publish();
    else this.publishIdle();
  }

  press(id: string, down: boolean) {
    const sim = this.sim;
    if (!down && sim) {
      const held = sim.now - (this.pressStart.get(id) ?? -Infinity);
      if (held < MIN_PRESS_MS) {
        this.releaseAt.set(id, sim.now + MIN_PRESS_MS - held);
        return;
      }
    }
    this.releaseAt.delete(id);
    if (down && sim) this.pressStart.set(id, sim.now);
    this.pressed.set(id, down);
    if (sim?.hasDevice(id)) sim.device<PushButton | Button>(id).press(down);
    if (sim) this.publish();
    else this.publishIdle();
  }

  /** Free build: a knob dragged to a position (0…1). */
  turn(id: string, position: number) {
    const p = Math.max(0, Math.min(1, position));
    this.knobs.set(id, p);
    if (this.sim?.hasDevice(id)) this.sim.device<Potentiometer>(id).turn(p);
    if (this.sim) this.publish();
    else this.publishIdle();
  }
  knobOf(id: string) {
    return this.knobs.get(id) ?? 0.5;
  }

  /** The student presses the TFT at (x, y) in panel pixels (320 × 240, landscape), or lets go (null). */
  touchScreen(point: { x: number; y: number } | null) {
    const sim = this.sim;
    if (!point && this.touch && sim && sim.now - this.touchStart < MIN_TOUCH_MS) {
      this.touchReleaseAt = this.touchStart + MIN_TOUCH_MS;
      return;
    }
    if (point && !this.touch && sim) this.touchStart = sim.now;
    this.touchReleaseAt = null;
    this.touch = point;
    this.applyHands();
  }

  private applyHands() {
    const sim = this.sim;
    if (!sim || !this.circuit) return;
    const h = this.hands;
    for (const p of this.circuit.partList) {
      if (p.partId === "switch") {
        sim.setSwitch(p.id, h.switches[p.id] !== false);
        continue;
      }
      if (!sim.hasDevice(p.id)) continue;
      switch (p.partId) {
        case "battery": {
          const b = sim.device<Battery>(p.id);
          b.on = h.batteryOn;
          b.volts = h.batteryVolts;
          break;
        }
        case "line":
          sim.device<LineBoard>(p.id).black = { ...h.line };
          break;
        case "pir":
          sim.device<Pir>(p.id).setMotion(h.motion);
          break;
        case "gyro": {
          const g = sim.device<Gyro>(p.id);
          g.turn = h.turn;
          const z = Math.sqrt(Math.max(0, 1 - h.tiltX * h.tiltX - h.tiltY * h.tiltY));
          g.accel = { x: h.tiltX, y: h.tiltY, z };
          break;
        }
        case "hcsr04":
          sim.device<Ultrasonic>(p.id).setDistance(h.distance);
          break;
        case "pushbutton":
          sim.device<PushButton>(p.id).press(this.pressed.get(p.id) ?? false);
          break;
        case "button":
          sim.device<Button>(p.id).press(this.pressed.get(p.id) ?? false);
          break;
        case "pot":
          sim.device<Potentiometer>(p.id).turn(this.knobOf(p.id));
          break;
        case "esp32":
          sim.device<EspModule>(p.id).camera = h.camera;
          break;
        case "tft": {
          const t = sim.device<TftScreen>(p.id);
          t.card.inserted = h.sdCard;
          t.touch = this.touch;
          break;
        }
      }
    }
  }

  // ---------- running ----------

  private tick = () => {
    const sim = this.sim;
    if (!sim) return;
    const now = performance.now();
    const dt = Math.min(MAX_STEP_MS, now - this.last);
    this.last = now;
    for (const [id, at] of this.releaseAt) {
      if (sim.now >= at) {
        this.releaseAt.delete(id);
        this.pressed.set(id, false);
        if (sim.hasDevice(id)) sim.device<PushButton | Button>(id).press(false);
      }
    }
    if (this.touchReleaseAt !== null && sim.now >= this.touchReleaseAt) {
      this.touchReleaseAt = null;
      this.touch = null;
      this.applyHands();
    }
    try {
      sim.advance(dt);
    } catch (e) {
      this.stop((e as Error).message);
      return;
    }
    this.publish();
  };

  private halt() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private onVisibility = () => {
    if (document.hidden) this.halt();
    else if (this.sim && !this.timer && this.state.running) {
      this.last = performance.now();
      this.timer = setInterval(this.tick, STEP_MS);
    }
  };

  private publish() {
    const sim = this.sim;
    const circuit = this.circuit;
    if (!sim || !circuit) return;
    for (const p of circuit.partList) {
      if (!sim.hasDevice(p.id)) {
        continue;
      }
      switch (p.partId) {
        case "motor": {
          const m = sim.state<MotorState>(p.id);
          this.setLook(p.id, { angle: Math.round(m.angle * 2) / 2, rpm: Math.round(m.rpm) });
          break;
        }
        case "servo":
          this.setLook(p.id, { servo: Math.round(sim.state<ServoState>(p.id).angle) });
          break;
        case "pushbutton":
        case "button":
          this.setLook(p.id, { pressed: this.pressed.get(p.id) ?? false });
          break;
        case "led":
          this.setLook(p.id, { brightness: sim.state<LedState>(p.id).brightness });
          break;
        case "rgb":
          this.setLook(p.id, { rgb: sim.state<RgbState>(p.id) });
          break;
        case "oled":
          this.setLook(p.id, { oled: sim.state<OledState>(p.id) });
          break;
        case "pot":
          this.setLook(p.id, { knob: this.knobOf(p.id) });
          break;
        case "buzzer": {
          const hz = sim.state<BuzzerState>(p.id).hz;
          this.setLook(p.id, { hz });
          this.voice(p.id, hz);
          break;
        }
        case "ws2812":
          this.setLook(p.id, { colour: hex(sim.state<PixelState>(p.id)) });
          break;
        case "speaker": {
          const hz = sim.state<{ hz: number }>(p.id).hz;
          this.setLook(p.id, { hz });
          this.voice(p.id, hz);
          break;
        }
        case "tft":
          this.setLook(p.id, { screen: sim.device<TftScreen>(p.id).version });
          break;
        case "mini560":
          this.setLook(p.id, { on: sim.state<{ on: boolean }>(p.id).on });
          break;
      }
    }
    const serial: Record<string, string> = {};
    let changed = false;
    let linesChanged = false;
    for (const c of sim.cores) {
      const seen = this.cleared.get(c.id) ?? 0;
      const total = sim.serialCountOf(c.id);
      const text = sim.serialOf(c.id);
      const fresh = Math.min(text.length, total - seen);
      serial[c.id] = fresh > 0 ? text.slice(text.length - fresh) : "";
      if (serial[c.id] !== this.state.serial[c.id]) changed = true;
      const news = total - (this.logged.get(c.id) ?? 0);
      if (news > 0) {
        this.log.add(c.id, text.slice(text.length - Math.min(news, text.length)), sim.now);
        this.logged.set(c.id, total);
        linesChanged = true;
      }
    }
    const meter: Record<string, number | null> = {};
    for (const r of this.meterAt) {
      const v = sim.signal(r).v;
      meter[r] = v === null ? null : Math.round(v * 100) / 100;
      if (meter[r] !== this.state.meter[r]) changed = true;
    }
    const time = Math.floor(sim.now / 100) * 100;
    if (changed || linesChanged || time !== this.state.time) this.setState({ serial, time, meter, ...(linesChanged ? { lines: this.log.snapshot() } : {}) });
  }

  /** Not running: parts show the student's inputs, everything else dark. */
  private publishIdle() {
    if (!this.circuit) return;
    for (const p of this.circuit.partList) {
      if (p.partId === "pushbutton" || p.partId === "button") this.setLook(p.id, { pressed: this.pressed.get(p.id) ?? false });
      else if (p.partId === "pot") this.setLook(p.id, { knob: this.knobOf(p.id) });
      else if (p.partId === "led") this.setLook(p.id, { brightness: 0 });
      else if (p.partId === "rgb") this.setLook(p.id, { rgb: { r: 0, g: 0, b: 0 } });
      else if (p.partId === "oled") this.setLook(p.id, {});
      else if (p.partId === "buzzer") this.setLook(p.id, { hz: 0 });
      else if (p.partId === "motor") this.setLook(p.id, { angle: this.lookOf(p.id).angle ?? 0, rpm: 0 });
      else if (p.partId === "ws2812") this.setLook(p.id, { colour: null });
      else if (p.partId === "speaker") this.setLook(p.id, { hz: 0 });
    }
  }

  // ---------- sound ----------

  private wakeAudio() {
    if (!this.state.soundOn || typeof window === "undefined") return;
    if (!this.audio) this.audio = new AudioContext();
    void this.audio.resume();
  }

  private voice(id: string, hz: number) {
    const ctx = this.audio;
    if (!ctx || !this.state.soundOn) return;
    let v = this.voices.get(id);
    if (hz > 0) {
      if (!v) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        gain.gain.value = VOLUME;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        v = { osc, gain };
        this.voices.set(id, v);
      }
      v.osc.frequency.setValueAtTime(hz, ctx.currentTime);
    } else if (v) {
      v.osc.stop();
      v.osc.disconnect();
      this.voices.delete(id);
    }
  }

  private silence() {
    for (const id of [...this.voices.keys()]) this.voice(id, 0);
  }
}

export function useRobotLook(runner: RobotRunner, id: string): RobotLook {
  return useSyncExternalStore(
    (fn) => runner.subscribeLook(id, fn),
    () => runner.lookOf(id),
    () => runner.lookOf(id),
  );
}
export function useRunState(runner: RobotRunner): RunState {
  return useSyncExternalStore(runner.subscribe, runner.getState, runner.getState);
}
export function useHands(runner: RobotRunner): Hands {
  return useSyncExternalStore(runner.subscribeHands, runner.getHands, runner.getHands);
}

/** The robot runner as the bench scene sees it (plan W11, B3): robot looks in the scene's shape, the hands' parts too. */
export function liveOf(runner: RobotRunner): BenchLive {
  const look = lookCache(
    (l: RobotLook, h: Hands, on: boolean): LiveLook => ({
      angle: l.servo,
      wheel: l.angle,
      pressed: l.pressed,
      colour: l.colour,
      hz: l.hz,
      screenVersion: l.screen,
      on,
      distance: h.distance,
      brightness: l.brightness,
      rgb: l.rgb,
      screen: l.oled,
      position: l.knob,
    }),
  );
  return {
    subscribe: (id, fn) => {
      const a = runner.subscribeLook(id, fn);
      const b = runner.subscribeHands(fn);
      return () => {
        a();
        b();
      };
    },
    // a switch shows its own position; everything else that shows "on" follows the battery pack
    look: (id) => look(id, runner.lookOf(id), runner.getHands(), runner.partIdOf(id) === "switch" ? runner.switchOn(id) : runner.getHands().batteryOn),
    press: (id, down) => runner.press(id, down),
    turn: (id, p) => runner.turn(id, p),
    knob: (id) => runner.knobOf(id),
    toggle: (id) => {
      if (runner.partIdOf(id) === "switch") runner.toggleSwitch(id);
    },
    touch: (p) => runner.touchScreen(p),
    screenPixels: (id) => runner.screenPixels(id),
  };
}
