"use client";

import { useSyncExternalStore } from "react";
import { Circuit, type Issue, type PinRef } from "@/lib/sim/circuit";
import { getPin } from "@/lib/sim/parts";
import { benchFor, lessonParts, wireItForMe, wiringProgress, type WiringProgress } from "@/lib/course/wiring";
import { pinPosition, type WireRole } from "@/lib/bench/layout";

/** Everything the bench UI shows, rebuilt after each change. */
export interface BenchSnapshot {
  lesson: string;
  circuit: Circuit;
  parts: { id: string; partId: string }[];
  wires: { id: string; a: PinRef; b: PinRef; role: WireRole; index: number }[];
  issues: Issue[];
  progress: WiringProgress;
  /** The pin waiting for its second end, if any. */
  pending: PinRef | null;
  selectedWire: string | null;
  topView: boolean;
}

function roleOf(circuit: Circuit, a: PinRef, b: PinRef): WireRole {
  const kinds = [a, b].map((r) => circuit.pinDef(r).kind);
  if (kinds.some((k) => k === "power5v" || k === "power3v3" || k === "vcc")) return "power";
  if (kinds.some((k) => k === "gnd")) return "ground";
  return "signal";
}

/** The bench's state. One per Workbench; React reads it through useBench(). */
export class BenchStore {
  private circuit: Circuit;
  private lesson: string;
  private pending: PinRef | null = null;
  private selectedWire: string | null = null;
  private topView = false;
  private listeners = new Set<() => void>();
  private snap: BenchSnapshot;

  constructor(lesson: string) {
    this.lesson = lesson;
    this.circuit = benchFor(lesson);
    this.snap = this.build();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snap;

  private changed() {
    this.snap = this.build();
    for (const fn of this.listeners) fn();
  }

  private build(): BenchSnapshot {
    const c = this.circuit;
    let signal = 0;
    return {
      lesson: this.lesson,
      circuit: c,
      parts: c.partList.map((p) => ({ id: p.id, partId: p.partId })),
      wires: c.wires.map((w) => {
        const role = roleOf(c, w.a, w.b);
        return { ...w, role, index: role === "signal" ? signal++ : 0 };
      }),
      issues: c.check(),
      progress: wiringProgress(c, this.lesson),
      pending: this.pending,
      selectedWire: this.selectedWire,
      topView: this.topView,
    };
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
    this.changed();
  }

  /** Click on a pin: first click picks it up, second click makes the wire. */
  clickPin(r: PinRef) {
    this.selectedWire = null;
    if (this.pending === null) this.pending = r;
    else if (this.pending === r) this.pending = null;
    else {
      this.circuit.connect(this.pending, r);
      this.pending = null;
    }
    this.changed();
  }

  cancel() {
    if (this.pending === null && this.selectedWire === null) return;
    this.pending = null;
    this.selectedWire = null;
    this.changed();
  }

  selectWire(id: string | null) {
    this.pending = null;
    this.selectedWire = id;
    this.changed();
  }

  removeSelectedWire() {
    if (!this.selectedWire) return;
    this.circuit.disconnect(this.selectedWire);
    this.selectedWire = null;
    this.changed();
  }

  removeWires() {
    this.circuit.clearWires();
    this.pending = null;
    this.selectedWire = null;
    this.changed();
  }

  wireItForMe() {
    const partOf = (i: string) => this.circuit.partList.find((p) => p.id === i)?.partId;
    const nearestGnd = (partPin: PinRef): PinRef => {
      const to = pinPosition(partPin, partOf);
      const gnds: PinRef[] = ["uno:GND1", "uno:GND2", "uno:GND3"];
      if (!to) return gnds[0];
      const dist = (r: PinRef) => {
        const p = pinPosition(r, partOf)!;
        return Math.hypot(p[0] - to[0], p[2] - to[2]);
      };
      return gnds.reduce((best, r) => (dist(r) < dist(best) ? r : best));
    };
    wireItForMe(this.circuit, this.lesson, nearestGnd);
    this.pending = null;
    this.changed();
  }

  toggleTopView() {
    this.topView = !this.topView;
    this.changed();
  }
}

export function useBench(store: BenchStore): BenchSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** "Uno D13", "LED module SIG": for tooltips and lists. */
export function pinLabel(circuit: Circuit, r: PinRef): string {
  return circuit.describe(r);
}

export function pinHint(circuit: Circuit, r: PinRef): string | undefined {
  const [inst, pin] = r.split(":");
  const part = circuit.partList.find((p) => p.id === inst);
  return part ? getPin(part.partId, pin).hint : undefined;
}
