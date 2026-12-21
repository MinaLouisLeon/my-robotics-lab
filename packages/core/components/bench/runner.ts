"use client";

// Runs the lesson's sketch on the bench: steps the simulation every 15 ms, plays the
// buzzer, and publishes what each part shows. Kept apart from the bench store on purpose:
// it changes many times a second, and only the parts that changed redraw.

import { useSyncExternalStore } from "react";
import type { Circuit } from "../../lib/sim/circuit";
import { Simulation } from "../../lib/sim/runtime";
import { SerialLog, type SerialLine } from "./serialLog";
import {
  createDevices,
  type Button,
  type BuzzerState,
  type LedState,
  type OledState,
  type Potentiometer,
  type RgbState,
  type ServoState,
  type Ultrasonic,
} from "../../lib/sim/devices";
import { behaviourFor } from "../../lib/course/behaviours";
import type { PartLook } from "./scene/PartModel";
import { lookCache, type BenchLive } from "./live";

export interface UnoLook {
  /** The L LED (follows D13). */
  l: boolean;
  /** The TX LED (flickers when the sketch prints). */
  tx: boolean;
}

export interface RunInfo {
  running: boolean;
  /** Everything printed, trimmed to the last few hundred lines. */
  serial: string;
  /** The same, line by line, with the sketch time each line started at. */
  lines: SerialLine[];
  soundOn: boolean;
  /** Why the sketch was stopped by the bench (not by the student), if it was. */
  note: string | null;
}

const STEP_MS = 15; // the sketch is stepped on a timer, not on animation frames:
// a window the browser is not painting often (busy machine, unfocused) still runs at real speed
const MAX_STEP_MS = 250; // after a stall, catch up at most this much
const VOLUME = 0.05;
const DEFAULT_DISTANCE = 40;
/** A press lasts at least this long (sketch time): a quick click is still seen by a sketch that polls. */
const MIN_PRESS_MS = 60;

function same(a: PartLook, b: PartLook): boolean {
  return (
    a.brightness === b.brightness &&
    a.rgb?.r === b.rgb?.r &&
    a.rgb?.g === b.rgb?.g &&
    a.rgb?.b === b.rgb?.b &&
    a.angle === b.angle &&
    a.pressed === b.pressed &&
    a.position === b.position &&
    a.hz === b.hz &&
    a.distance === b.distance &&
    a.screen?.version === b.screen?.version &&
    a.screen?.on === b.screen?.on
  );
}

export class Runner {
  private sim: Simulation | null = null;
  private circuit: Circuit | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private audio: AudioContext | null = null;
  private voices = new Map<string, { osc: OscillatorNode; gain: GainNode }>();

  // what the student is doing with the inputs; kept across runs
  private pressed = new Map<string, boolean>();
  /** Button presses that started at this sketch time, to hold quick clicks down long enough. */
  private pressStart = new Map<string, number>();
  private releaseAt = new Map<string, number>();
  private knob = new Map<string, number>();
  private distance = new Map<string, number | null>();

  private looks = new Map<string, PartLook>();
  private uno: UnoLook = { l: false, tx: false };
  private info: RunInfo = { running: false, serial: "", lines: [], soundOn: true, note: null };
  private log = new SerialLog();
  /** How many characters of the sketch's output are already in info.serial. */
  private serialSeen = 0;

  private lookListeners = new Map<string, Set<() => void>>();
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisibility);
  }

  // ---------- subscriptions ----------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getInfo = () => this.info;
  getUno = () => this.uno;

  subscribeLook(id: string, fn: () => void) {
    let set = this.lookListeners.get(id);
    if (!set) this.lookListeners.set(id, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }
  lookOf(id: string): PartLook {
    let l = this.looks.get(id);
    if (!l) this.looks.set(id, (l = {}));
    return l;
  }

  private setLook(id: string, look: PartLook) {
    const old = this.looks.get(id);
    if (old && same(old, look)) return;
    this.looks.set(id, look);
    for (const fn of this.lookListeners.get(id) ?? []) fn();
  }
  private setInfo(patch: Partial<RunInfo>) {
    this.info = { ...this.info, ...patch };
    for (const fn of this.listeners) fn();
  }
  private setUno(u: UnoLook) {
    if (u.l === this.uno.l && u.tx === this.uno.tx) return;
    this.uno = u;
    for (const fn of this.listeners) fn();
  }

  // ---------- control ----------

  get running() {
    return this.sim !== null;
  }

  /** Power up and run the lesson's sketch on this circuit. Call from a click (sound needs one). */
  start(circuit: Circuit, lesson: string) {
    this.stop();
    const behaviour = behaviourFor(lesson);
    if (!behaviour) return;
    this.circuit = circuit;
    this.sim = new Simulation(circuit, createDevices(circuit));
    this.applyInputs();
    this.sim.start(behaviour);
    this.serialSeen = 0;
    this.log.clear();
    this.wakeAudio();
    this.setInfo({ running: true, serial: "", lines: [], note: null });
    this.last = performance.now();
    this.publish();
    this.timer = setInterval(this.tick, STEP_MS);
  }

  /** Stop the sketch: outputs go dark, the inputs keep their positions. `note` says why, when the bench stopped it. */
  stop(note: string | null = null) {
    this.halt();
    if (!this.sim) {
      if (note === null && this.info.note) this.setInfo({ note: null });
      return;
    }
    this.sim.stop();
    this.sim = null;
    this.silence();
    this.setUno({ l: false, tx: false });
    this.setInfo({ running: false, note });
    this.publishIdle();
  }

  /** A new lesson: new parts, nothing running, outputs dark. */
  setCircuit(circuit: Circuit) {
    this.stop();
    this.circuit = circuit;
    this.publishIdle();
  }

  clearSerial() {
    this.log.clear();
    this.setInfo({ serial: "", lines: [] });
  }

  setSound(on: boolean) {
    this.setInfo({ soundOn: on });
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

  press(id: string, down: boolean) {
    const sim = this.sim;
    if (!down && sim) {
      const held = sim.now - (this.pressStart.get(id) ?? -Infinity);
      if (held < MIN_PRESS_MS) {
        this.releaseAt.set(id, sim.now + MIN_PRESS_MS - held); // let go a moment later
        return;
      }
    }
    this.releaseAt.delete(id);
    if (down && sim) this.pressStart.set(id, sim.now);
    this.pressed.set(id, down);
    sim?.device<Button>(id).press(down);
    this.refresh(id);
  }
  turn(id: string, position: number) {
    const p = Math.max(0, Math.min(1, position));
    this.knob.set(id, p);
    this.sim?.device<Potentiometer>(id).turn(p);
    this.refresh(id);
  }
  setDistance(id: string, cm: number | null) {
    this.distance.set(id, cm);
    this.sim?.device<Ultrasonic>(id).setDistance(cm);
    this.refresh(id);
  }
  knobOf(id: string) {
    return this.knob.get(id) ?? 0.5;
  }
  distanceOf(id: string) {
    return this.distance.has(id) ? this.distance.get(id)! : DEFAULT_DISTANCE;
  }

  private refresh(id: string) {
    if (this.sim) this.publish();
    else this.publishIdle(id);
  }

  private applyInputs() {
    if (!this.sim || !this.circuit) return;
    for (const p of this.circuit.partList) {
      if (p.partId === "button") this.sim.device<Button>(p.id).press(this.pressed.get(p.id) ?? false);
      if (p.partId === "pot") this.sim.device<Potentiometer>(p.id).turn(this.knobOf(p.id));
      if (p.partId === "hcsr04") this.sim.device<Ultrasonic>(p.id).setDistance(this.distanceOf(p.id));
    }
  }

  // ---------- the step loop ----------

  private halt() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private tick = () => {
    if (!this.sim) return;
    const t = performance.now();
    const dt = Math.min(MAX_STEP_MS, Math.max(0, t - this.last));
    this.last = t;
    try {
      this.sim.advance(dt);
      for (const [id, at] of this.releaseAt) if (this.sim.now >= at) this.press(id, false);
    } catch (e) {
      console.error(e);
      this.stop(e instanceof Error ? `Stopped: ${e.message}` : "Stopped");
      return;
    }
    this.publish();
  };

  private onVisibility = () => {
    if (!this.sim) return;
    if (document.hidden) {
      this.halt();
      this.silence();
    } else {
      this.last = performance.now(); // no catching up on the time spent away
      this.halt();
      this.timer = setInterval(this.tick, STEP_MS);
    }
  };

  /** What every part shows while the sketch runs. */
  private publish() {
    const sim = this.sim;
    if (!sim || !this.circuit) return;
    for (const p of this.circuit.partList) {
      const id = p.id;
      switch (p.partId) {
        case "led":
          this.setLook(id, { brightness: sim.state<LedState>(id).brightness });
          break;
        case "rgb":
          this.setLook(id, { rgb: sim.state<RgbState>(id) });
          break;
        case "buzzer": {
          const hz = sim.state<BuzzerState>(id).hz;
          this.setLook(id, { hz });
          this.sound(id, hz);
          break;
        }
        case "servo":
          this.setLook(id, { angle: Math.round(sim.state<ServoState>(id).angle * 10) / 10 });
          break;
        case "oled":
          this.setLook(id, { screen: sim.state<OledState>(id) });
          break;
        default:
          this.setLook(id, this.idleLook(p.partId, id));
      }
    }
    this.setUno({ l: sim.unoHigh(13), tx: sim.txLit });
    const fresh = sim.serialCount - this.serialSeen;
    if (fresh > 0) {
      this.serialSeen = sim.serialCount;
      const chunk = sim.serial.slice(-Math.min(fresh, sim.serial.length));
      let text = this.info.serial + chunk;
      if (text.length > 24_000) text = text.slice(text.indexOf("\n", 4_000) + 1); // keep the last few hundred lines
      this.log.add("uno", chunk, sim.now);
      this.setInfo({ serial: text, lines: this.log.snapshot() });
    }
  }

  /** Nothing running: outputs dark, inputs where the student left them. */
  private publishIdle(only?: string) {
    if (!this.circuit) return;
    for (const p of this.circuit.partList) {
      if (only && p.id !== only) continue;
      this.setLook(p.id, this.idleLook(p.partId, p.id));
    }
  }

  private idleLook(partId: string, id: string): PartLook {
    if (partId === "button") return { pressed: this.pressed.get(id) ?? false };
    if (partId === "pot") return { position: this.knobOf(id) };
    if (partId === "hcsr04") return { distance: this.distanceOf(id) };
    if (partId === "servo") return { angle: this.looks.get(id)?.angle ?? 90 }; // the arm stays where it was
    return {};
  }

  // ---------- sound ----------

  private wakeAudio() {
    if (!this.info.soundOn || typeof window === "undefined") return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
    } catch {
      this.audio = null; // no Web Audio: the bench still works, silently
    }
  }

  private sound(id: string, hz: number) {
    const ctx = this.audio;
    if (!ctx || !this.info.soundOn) return;
    let v = this.voices.get(id);
    if (!v) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square"; // a piezo buzzer driven by tone() is a square wave
      gain.gain.value = 0;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      this.voices.set(id, (v = { osc, gain }));
    }
    const now = ctx.currentTime;
    if (hz > 0) v.osc.frequency.setValueAtTime(hz, now);
    v.gain.gain.setTargetAtTime(hz > 0 ? VOLUME : 0, now, 0.004); // short ramps: no clicks
  }

  private silence() {
    const ctx = this.audio;
    if (!ctx) return;
    for (const v of this.voices.values()) v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
  }
}

/** One part's look; the component redraws only when that part changes. */
export function usePartLook(runner: Runner, id: string): PartLook {
  return useSyncExternalStore(
    (fn) => runner.subscribeLook(id, fn),
    () => runner.lookOf(id),
    () => runner.lookOf(id),
  );
}

export function useRunInfo(runner: Runner): RunInfo {
  return useSyncExternalStore(runner.subscribe, runner.getInfo, runner.getInfo);
}

export function useUnoLook(runner: Runner): UnoLook {
  return useSyncExternalStore(runner.subscribe, runner.getUno, runner.getUno);
}

/** The course runner as the bench scene sees it (plan W11, B3). */
export function liveOf(runner: Runner): BenchLive {
  const uno = lookCache((u: UnoLook) => ({ lit: u.l, tx: u.tx }));
  return {
    subscribe: (id, fn) => (id === "uno" ? runner.subscribe(fn) : runner.subscribeLook(id, fn)),
    look: (id) => (id === "uno" ? uno(id, runner.getUno()) : runner.lookOf(id)),
    press: (id, down) => runner.press(id, down),
    turn: (id, p) => runner.turn(id, p),
    knob: (id) => runner.knobOf(id),
  };
}
