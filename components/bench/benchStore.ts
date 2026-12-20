"use client";

import { useSyncExternalStore } from "react";
import { Circuit, type Issue, type PinRef } from "@/lib/sim/circuit";
import { getPin } from "@/lib/sim/parts";
import { benchFor, lessonParts, planWires, wireConnection, wireItForMe, wiringProgress, type Connection, type WiringProgress } from "@/lib/course/wiring";
import { HOME, pinPosition, type Placement, type Vec3, type WireRole } from "@/lib/bench/layout";

/** Everything the bench UI shows. */
export interface BenchSnapshot {
  lesson: string;
  circuit: Circuit;
  parts: { id: string; partId: string; at: Placement }[];
  wires: { id: string; a: PinRef; b: PinRef; role: WireRole; index: number }[];
  issues: Issue[];
  progress: WiringProgress;
  /** The pin waiting for its second end, if any. */
  pending: PinRef | null;
  selectedWire: string | null;
  selectedPart: string | null;
  /** A short message for the student, e.g. why a wire was not added. */
  notice: string | null;
  topView: boolean;
  /** "Show me": pins to point at, and where the camera should look. */
  hint: { pins: PinRef[]; focus: Vec3; n: number } | null;
}

function roleOf(circuit: Circuit, a: PinRef, b: PinRef): WireRole {
  // a wire to the breadboard takes the role of what is on that rail / column
  const kinds = [...circuit.netOf(a), ...circuit.netOf(b)].map((r) => circuit.pinDef(r).kind);
  if (kinds.some((k) => k === "power5v" || k === "power3v3" || k === "vcc")) return "power";
  if (kinds.some((k) => k === "gnd")) return "ground";
  return "signal";
}

/** The bench's state. One per Workbench; React reads it through useBench(). */
export class BenchStore {
  private circuit: Circuit;
  private lesson: string;
  private placements = new Map<string, Placement>();
  private pending: PinRef | null = null;
  private selectedWire: string | null = null;
  private selectedPart: string | null = null;
  private notice: string | null = null;
  private topView = false;
  private hint: BenchSnapshot["hint"] = null;
  /** The connection "Show me" is pointing at; the hint follows it until it is made. */
  private hintFor: Connection | null = null;
  private hintCount = 0;
  /** When the last drag ended: the click the browser sends right after must not deselect the part. */
  private dragEndedAt = -Infinity;
  private listeners = new Set<() => void>();
  private derived!: Pick<BenchSnapshot, "wires" | "issues" | "progress">;
  private snap!: BenchSnapshot;

  constructor(lesson: string) {
    this.lesson = lesson;
    this.circuit = benchFor(lesson);
    this.circuitChanged(false);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snap;

  placementOf = (instance: string): Placement => this.placements.get(instance) ?? HOME[instance] ?? HOME.uno;

  /** Wires, problems and progress only change when the circuit does (not while dragging). */
  private circuitChanged(notify = true) {
    const c = this.circuit;
    this.planHint(); // after a wire, point at the next one of the same connection (or stop)
    let signal = 0;
    this.derived = {
      wires: c.wires.map((w) => {
        const role = roleOf(c, w.a, w.b);
        return { ...w, role, index: role === "signal" ? signal++ : 0 };
      }),
      issues: c.check(),
      progress: wiringProgress(c, this.lesson),
    };
    this.changed(notify);
  }

  private changed(notify = true) {
    this.snap = {
      ...this.derived,
      lesson: this.lesson,
      circuit: this.circuit,
      parts: this.circuit.partList.map((p) => ({ id: p.id, partId: p.partId, at: this.placementOf(p.id) })),
      pending: this.pending,
      selectedWire: this.selectedWire,
      selectedPart: this.selectedPart,
      notice: this.notice,
      topView: this.topView,
      hint: this.hint,
    };
    if (notify) for (const fn of this.listeners) fn();
  }

  /** Switch lesson: the lesson's parts on the bench, wires kept where both ends still exist. */
  setLesson(lesson: string) {
    const old = this.circuit.wires;
    this.lesson = lesson;
    this.circuit = benchFor(lesson);
    const ids = new Set(lessonParts(lesson));
    for (const w of old) {
      if (ids.has(w.a.split(":")[0]) && ids.has(w.b.split(":")[0])) this.circuit.connect(w.a, w.b);
    }
    this.pending = null;
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    this.hintFor = null;
    this.circuitChanged();
  }

  /** Click on a pin: first click picks it up, second click makes the wire. */
  clickPin(r: PinRef) {
    if (this.justDragged()) return; // the click that ends a drag over a hole is not a pin click
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    if (this.pending === null) {
      if (this.circuit.wireAt(r)) {
        this.notice = `${this.circuit.describe(r)} already has a wire. Click the wire to remove it, or share the pin through the breadboard.`;
      } else this.pending = r;
      this.changed();
    } else if (this.pending === r) {
      this.pending = null;
      this.changed();
    } else {
      const why = this.circuit.whyNot(this.pending, r);
      if (why) {
        this.notice = why;
        this.changed();
        return;
      }
      this.circuit.connect(this.pending, r);
      this.pending = null;
      this.circuitChanged();
    }
  }

  private justDragged() {
    return performance.now() - this.dragEndedAt < 250;
  }

  /** A drag just finished (the part stays selected). */
  endDrag() {
    this.dragEndedAt = performance.now();
  }

  cancel() {
    if (this.justDragged()) return;
    if (this.pending === null && this.selectedWire === null && this.selectedPart === null && this.notice === null) return;
    this.pending = null;
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    this.changed();
  }

  selectWire(id: string | null) {
    this.pending = null;
    this.selectedPart = null;
    this.notice = null;
    this.selectedWire = id;
    this.changed();
  }

  selectPart(id: string | null) {
    this.pending = null;
    this.selectedWire = null;
    this.notice = null;
    this.selectedPart = id;
    this.changed();
  }

  /**
   * "Show me": point at the next wire to add for a connection (both ends; with a breadboard,
   * Uno pin → rail hole first, then rail → part). Returns false when there is nothing to add.
   */
  showMe(c: Connection): boolean {
    this.hintFor = c;
    this.pending = null;
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    this.planHint();
    this.changed();
    return this.hint !== null;
  }

  private planHint() {
    const c = this.hintFor;
    const plan = c ? planWires(this.circuit, c, this.placementOf) : [];
    if (plan.length === 0) {
      this.hint = null;
      this.hintFor = null;
      return;
    }
    const pins = plan[0];
    const partOf = (i: string) => this.circuit.partList.find((p) => p.id === i)?.partId;
    const ends = pins.map((r) => pinPosition(r, partOf, this.placementOf)).filter((v): v is Vec3 => v !== null);
    const mid = (k: 0 | 2) => ends.reduce((a, v) => a + v[k], 0) / Math.max(1, ends.length);
    this.hint = { pins, focus: [mid(0), 0, mid(2)], n: ++this.hintCount };
  }

  clearHint() {
    if (!this.hint) return;
    this.hint = null;
    this.hintFor = null;
    this.changed();
  }

  /** "Wire this one for me": the wires for one connection. */
  wireOne(c: Connection) {
    wireConnection(this.circuit, c, this.placementOf);
    this.pending = null;
    this.notice = null;
    this.circuitChanged();
  }

  /** Drag a part: its wires follow. */
  movePart(id: string, x: number, z: number) {
    const p = this.placementOf(id);
    this.placements.set(id, { ...p, x, z });
    this.changed();
  }

  rotatePart(id: string) {
    const p = this.placementOf(id);
    this.placements.set(id, { ...p, rot: (p.rot + 1) % 4 });
    this.changed();
  }

  /** Put every part back where the standard bench has it. */
  resetLayout() {
    this.placements.clear();
    this.changed();
  }

  removeSelectedWire() {
    if (!this.selectedWire) return;
    this.circuit.disconnect(this.selectedWire);
    this.selectedWire = null;
    this.circuitChanged();
  }

  removeWires() {
    this.circuit.clearWires();
    this.pending = null;
    this.selectedWire = null;
    this.notice = null;
    this.circuitChanged();
  }

  wireItForMe() {
    wireItForMe(this.circuit, this.lesson, this.placementOf);
    this.pending = null;
    this.notice = null;
    this.circuitChanged();
  }

  toggleTopView() {
    this.topView = !this.topView;
    this.changed();
  }
}

export function useBench(store: BenchStore): BenchSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function pinHint(circuit: Circuit, r: PinRef): string | undefined {
  const [inst, pin] = r.split(":");
  const part = circuit.partList.find((p) => p.id === inst);
  return part ? getPin(part.partId, pin).hint : undefined;
}
