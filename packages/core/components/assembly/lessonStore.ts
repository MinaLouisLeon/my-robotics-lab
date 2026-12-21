"use client";

// The open assembly lesson on the bench (plan W10 step A5): what the student has plugged in and wired, the pin
// waiting for its second end, and the steps. The robot bench and the steps panel read one snapshot from here.

import { useSyncExternalStore } from "react";
import type { Circuit, Issue, PartInstance, PinRef } from "../../lib/sim/circuit";
import type { RobotLesson } from "../../lib/assembly/robot010";
import { fixedWires, lessonCircuit, lessonSteps, NO_WORK, stepDone, wireKey, type AssemblyStep, type LessonWork } from "../../lib/assembly/lessonSteps";

export interface LessonSnapshot {
  lesson: RobotLesson;
  circuit: Circuit;
  steps: AssemblyStep[];
  done: boolean[];
  /** Small parts of this lesson still to plug in (they hover over their holes). */
  floating: PartInstance[];
  issues: Issue[];
  pending: PinRef | null;
  /** Pins to point at ("Show me"). */
  hint: PinRef[];
  /** A wire the student added (can be removed). */
  removable: Set<string>;
  notice: string | null;
  /** Every plug and wire step done and no wiring error: Run may start. */
  ready: boolean;
  /** Counts "Start over"s: the bench puts every moved part back when it changes. */
  resets: number;
  /** Counts "Show me"s: the camera glides to the hint each time. */
  hintN: number;
}

export class LessonStore {
  private work: LessonWork = NO_WORK;
  private pending: PinRef | null = null;
  private hint: PinRef[] = [];
  private notice: string | null = null;
  private resets = 0;
  private hintN = 0;
  private snap: LessonSnapshot;
  private listeners = new Set<() => void>();
  /** Called when the circuit changes (the runner stops and takes the new one). */
  private onCircuit: ((c: Circuit) => void) | null = null;

  constructor(
    private lessons: readonly RobotLesson[],
    private n: number,
  ) {
    this.snap = this.build();
  }

  /** Tell `fn` about every new circuit, starting with the current one. Returns the way to stop. */
  watchCircuit(fn: (c: Circuit) => void): () => void {
    this.onCircuit = fn;
    fn(this.snap.circuit);
    return () => {
      if (this.onCircuit === fn) this.onCircuit = null;
    };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;

  private build(): LessonSnapshot {
    const lesson = this.lessons.find((l) => l.n === this.n)!;
    const circuit = lessonCircuit(this.lessons, this.n, this.work);
    const steps = lessonSteps(lesson);
    const done = steps.map((s) => stepDone(s, circuit, this.work));
    const issues = circuit.check();
    const errors = issues.some((i) => i.level === "error");
    return {
      lesson,
      circuit,
      steps,
      done,
      floating: lesson.parts.filter((p) => p.plug && !this.work.plugged.includes(p.id)),
      issues,
      pending: this.pending,
      hint: this.hint,
      removable: new Set(this.work.wires.map(([a, b]) => wireKey(a, b))),
      notice: this.notice,
      ready: done.every((d, i) => d || steps[i].kind === "run") && !errors,
      resets: this.resets,
      hintN: this.hintN,
    };
  }

  private update(circuitChanged: boolean) {
    this.snap = this.build();
    if (circuitChanged) this.onCircuit?.(this.snap.circuit);
    for (const fn of this.listeners) fn();
  }

  // ---------- the student's hands ----------

  /** Click a pin: the first end, then the second end makes the wire. */
  clickPin(r: PinRef) {
    this.hint = [];
    if (!this.pending) {
      this.pending = r;
      this.notice = null;
      this.update(false);
      return;
    }
    const a = this.pending;
    this.pending = null;
    if (a === r) {
      this.update(false);
      return;
    }
    const why = this.snap.circuit.whyNot(a, r);
    if (why) {
      this.notice = why;
      this.update(false);
      return;
    }
    this.work = { ...this.work, wires: [...this.work.wires, [a, r]] };
    this.notice = null;
    this.update(true);
  }

  cancel() {
    this.pending = null;
    this.hint = [];
    this.update(false);
  }

  /** Removes a wire the student added (earlier lessons' wires stay). */
  removeWire(a: PinRef, b: PinRef) {
    const key = wireKey(a, b);
    if (fixedWires(this.lessons, this.n).has(key)) return;
    this.work = { ...this.work, wires: this.work.wires.filter(([x, y]) => wireKey(x, y) !== key) };
    this.update(true);
  }

  /** Moves one end of a wire the student added (from → to). Says why not, and keeps the wire, when it can't. */
  moveWireEnd(a: PinRef, b: PinRef, from: PinRef, to: PinRef) {
    const key = wireKey(a, b);
    if (fixedWires(this.lessons, this.n).has(key) || to === from) return;
    const keep = from === a ? b : a;
    const without = { ...this.work, wires: this.work.wires.filter(([x, y]) => wireKey(x, y) !== key) };
    const why = lessonCircuit(this.lessons, this.n, without).whyNot(keep, to);
    if (why) {
      this.notice = why;
      this.update(false);
      return;
    }
    this.work = { ...without, wires: [...without.wires, [keep, to]] };
    this.notice = null;
    this.update(true);
  }

  plug(id: string) {
    if (this.work.plugged.includes(id)) return;
    this.work = { ...this.work, plugged: [...this.work.plugged, id] };
    this.hint = [];
    this.update(true);
  }

  /** "Show me": point at the step's two pins (or the part's first hole). */
  showMe(step: AssemblyStep) {
    if (step.kind === "wire") this.hint = [step.a, step.b];
    else if (step.kind === "plug" && step.part.plug) {
      const first = Object.values(step.part.plug.holes)[0];
      this.hint = [`${step.part.plug.board}:${first}` as PinRef];
    } else this.hint = [];
    this.hintN++;
    this.update(false);
  }

  /** "Do it for me" for one step. */
  doStep(step: AssemblyStep) {
    if (step.kind === "plug") this.plug(step.part.id);
    else if (step.kind === "wire" && !stepDone(step, this.snap.circuit, this.work)) {
      this.work = { ...this.work, wires: [...this.work.wires, [step.a, step.b]] };
      this.hint = [];
      this.update(true);
    }
  }

  /** "Build it for me": every plug and wire step. */
  doAll() {
    const plugged = new Set(this.work.plugged);
    const wires = [...this.work.wires];
    for (const s of this.snap.steps) {
      if (s.kind === "plug") plugged.add(s.part.id);
    }
    const trial = lessonCircuit(this.lessons, this.n, { plugged: [...plugged], wires });
    for (const s of this.snap.steps) {
      if (s.kind === "wire" && !stepDone(s, trial, { plugged: [...plugged], wires })) wires.push([s.a, s.b]);
    }
    this.work = { plugged: [...plugged], wires };
    this.hint = [];
    this.pending = null;
    this.update(true);
  }

  /** Start the lesson over: nothing plugged, no wires of its own. */
  reset() {
    this.work = NO_WORK;
    this.pending = null;
    this.hint = [];
    this.notice = null;
    this.resets++;
    this.update(true);
  }
}

export function useLesson(store: LessonStore): LessonSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
