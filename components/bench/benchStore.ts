"use client";

import { useSyncExternalStore } from "react";
import { Circuit, type Issue, type PinRef } from "@/lib/sim/circuit";
import { getPin } from "@/lib/sim/parts";
import { benchFor, lessonParts, planWires, wireConnection, wireItForMe, wiringProgress, type Connection, type WiringProgress } from "@/lib/course/wiring";
import { HOME, pinPosition, type Placement, type Vec3, type WireRole } from "@/lib/bench/layout";
import { FREE, findSpot, maxOf, nextInstanceId } from "@/lib/bench/free";

/** A free build, as kept in the browser between visits. */
interface SavedBuild {
  parts: { id: string; partId: string }[];
  wires: { a: PinRef; b: PinRef }[];
  placements: Record<string, Placement>;
}
const SAVE_KEY = "icj.freeBuild.v1";

function emptyBuild(): SavedBuild {
  return { parts: [{ id: "uno", partId: "uno" }, { id: "breadboard", partId: "breadboard" }], wires: [], placements: {} };
}

function loadBuild(): SavedBuild {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const b = JSON.parse(raw) as SavedBuild;
      Circuit.fromJSON(b); // throws if it no longer makes sense (a part that was renamed…)
      if (b.parts.some((p) => p.partId === "uno")) return b;
    }
  } catch {
    // a broken save: start again
  }
  return emptyBuild();
}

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
  /** While in free build: the lesson bench to go back to. While in a lesson: the free build, once there has been one. */
  private parked: { circuit: Circuit; placements: Map<string, Placement> } | null = null;
  private freeBuild: SavedBuild | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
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
    if (this.lesson === FREE) this.scheduleSave();
  }

  get isFree() {
    return this.lesson === FREE;
  }

  private snapshotBuild(): SavedBuild {
    return { ...this.circuit.toJSON(), placements: Object.fromEntries(this.placements) };
  }

  private scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 400);
  }

  private saveNow() {
    clearTimeout(this.saveTimer);
    if (this.lesson !== FREE) return;
    this.freeBuild = this.snapshotBuild();
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.freeBuild));
    } catch {
      // private mode or full: the build lasts for this visit only
    }
  }

  private clearPicks() {
    this.pending = null;
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    this.hintFor = null;
  }

  /** Switch lesson: the lesson's parts on the bench, wires kept where both ends still exist. */
  setLesson(lesson: string) {
    if (lesson === this.lesson) return;
    this.clearPicks();
    if (lesson === FREE) {
      // park the lesson bench, bring out the free build (from this visit, or the last one)
      this.parked = { circuit: this.circuit, placements: this.placements };
      const b = this.freeBuild ?? loadBuild();
      this.lesson = FREE;
      this.circuit = Circuit.fromJSON(b);
      this.placements = new Map(Object.entries(b.placements));
      this.circuitChanged();
      return;
    }
    let old = this.circuit.wires;
    if (this.lesson === FREE) {
      this.saveNow();
      old = this.parked?.circuit.wires ?? [];
      this.placements = this.parked?.placements ?? new Map();
      this.parked = null;
    }
    this.lesson = lesson;
    this.circuit = benchFor(lesson);
    const ids = new Set(lessonParts(lesson));
    for (const w of old) {
      if (ids.has(w.a.split(":")[0]) && ids.has(w.b.split(":")[0])) this.circuit.connect(w.a, w.b);
    }
    this.circuitChanged();
  }

  /** Free build: put one more of a part on the bench, in a free spot. */
  addPart(partId: string) {
    if (!this.isFree) return;
    const parts = this.circuit.partList;
    const have = parts.filter((p) => p.partId === partId).length;
    this.clearPicks();
    if (have >= maxOf(partId)) {
      this.notice = maxOf(partId) === 1 ? "There is already one on the bench." : `That is ${have} already: the most this bench takes.`;
      this.changed();
      return;
    }
    const id = nextInstanceId(parts, partId);
    const at = partId === "breadboard" && !this.overlapsHome("breadboard") ? HOME.breadboard : findSpot(partId, this.snap.parts);
    // a new circuit object, so the runner and the 3D scene see a new bench
    this.circuit = Circuit.fromJSON({ parts: [...parts, { id, partId }], wires: this.circuit.wires });
    this.placements.set(id, at);
    this.selectedPart = id;
    this.circuitChanged();
  }

  private overlapsHome(id: string) {
    const home = HOME[id];
    return this.snap.parts.some((p) => Math.hypot(p.at.x - home.x, p.at.z - home.z) < 6);
  }

  /** Free build: take a part off the bench, with its wires. The Uno stays. */
  removePart(id: string) {
    if (!this.isFree || id === "uno") return;
    const c = Circuit.fromJSON(this.circuit.toJSON());
    c.removePart(id);
    this.circuit = c;
    this.placements.delete(id);
    this.clearPicks();
    this.circuitChanged();
  }

  /** Delete key: the selected wire, or (free build) the selected part. */
  removeSelected() {
    if (this.selectedWire) this.removeSelectedWire();
    else if (this.selectedPart && this.isFree) this.removePart(this.selectedPart);
  }

  /** Free build: everything off the bench but the Uno and the breadboard. */
  clearBuild() {
    if (!this.isFree) return;
    const b = emptyBuild();
    this.circuit = Circuit.fromJSON(b);
    this.placements = new Map();
    this.clearPicks();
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
      this.tryConnect(this.pending, r); // when it fails, the wire stays picked up: try another pin
    }
  }

  /** Adds a wire, or says why not (the same messages for clicks and the keyboard). */
  private tryConnect(a: PinRef, b: PinRef): boolean {
    const why = this.circuit.whyNot(a, b);
    if (why) {
      this.notice = why;
      this.changed();
      return false;
    }
    this.circuit.connect(a, b);
    this.pending = null;
    this.notice = `Wire added: ${this.circuit.describe(a)} → ${this.circuit.describe(b)}.`;
    this.circuitChanged();
    return true;
  }

  /** The keyboard way to add a wire (the wires list on the side panel). */
  connectPins(a: PinRef, b: PinRef): boolean {
    this.clearPicks();
    return this.tryConnect(a, b);
  }

  removeWire(id: string) {
    const w = this.circuit.wires.find((x) => x.id === id);
    if (!w) return;
    this.circuit.disconnect(id);
    if (this.selectedWire === id) this.selectedWire = null;
    this.notice = `Wire removed: ${this.circuit.describe(w.a)} → ${this.circuit.describe(w.b)}.`;
    this.circuitChanged();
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
    this.placements = new Map();
    if (this.isFree) {
      // extra parts have no standard place: lay them out again, one by one
      const taken: { partId: string; at: Placement }[] = [{ partId: "uno", at: HOME.uno }];
      const parts = this.circuit.partList.filter((p) => p.id !== "uno");
      parts.sort((a, b) => (a.partId === "breadboard" ? -1 : b.partId === "breadboard" ? 1 : 0));
      for (const p of parts) {
        const at = p.id === "breadboard" ? HOME.breadboard : findSpot(p.partId, taken);
        this.placements.set(p.id, at);
        taken.push({ partId: p.partId, at });
      }
    }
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
    if (this.isFree) return;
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
