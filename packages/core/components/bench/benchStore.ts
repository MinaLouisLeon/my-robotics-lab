"use client";

import { useSyncExternalStore } from "react";
import { Circuit, type Issue, type PartInstance, type PinRef } from "../../lib/sim/circuit";
import { getPart, getPin } from "../../lib/sim/parts";
import "../../lib/sim/robotParts";
import { benchFor, lessonParts, planWires, wireConnection, wireItForMe, wiringProgress, type Connection, type WiringProgress } from "../../lib/course/wiring";
import { HOME, MAT, pinPosition, type Placement, type Vec3, type WireRole } from "../../lib/bench/layout";
import { FREE, findSpot, freeMat, maxOf, nextInstanceId, snapPlug, snapsIn } from "../../lib/bench/free";

/** A free build, as kept in the browser between visits. */
interface SavedBuild {
  /** With `plug` (legs in breadboard holes) and `on` (a shield on its board). */
  parts: PartInstance[];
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
      return b; // the Uno can be taken off now: any bench that still makes sense comes back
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
  parts: { id: string; partId: string; at: Placement; plug?: PartInstance["plug"]; on?: string }[];
  /** The mat: free build grows it when a robot part comes on the bench. */
  mat: { w: number; d: number; center: Vec3 };
  wires: { id: string; a: PinRef; b: PinRef; role: WireRole; index: number }[];
  issues: Issue[];
  progress: WiringProgress;
  /** The pin waiting for its second end, if any. */
  pending: PinRef | null;
  selectedWire: string | null;
  /** The wire's end that was clicked (on a pin or a hole) to pick the wire: "Move this end" moves it. */
  selectedEnd: PinRef | null;
  /** The wire end being moved: the next pin or hole clicked takes it. */
  moving: PinRef | null;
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
  private selectedEnd: PinRef | null = null;
  private moving: { wire: string; keep: PinRef; from: PinRef } | null = null;
  private selectedPart: string | null = null;
  private notice: string | null = null;
  private topView = false;
  private hint: BenchSnapshot["hint"] = null;
  /** The connection "Show me" is pointing at; the hint follows it until it is made. */
  private hintFor: Connection | null = null;
  private hintCount = 0;
  /** When the last drag ended: the click the browser sends right after must not deselect the part. */
  private dragEndedAt = -Infinity;
  /** The part being dragged (free build: a part with legs is dropped into the breadboard under it). */
  private dragging: string | null = null;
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
      parts: this.circuit.partList.map((p) => ({ id: p.id, partId: p.partId, at: this.placementOf(p.id), plug: p.plug, on: p.on })),
      mat: this.lesson === FREE ? freeMat(this.circuit.partList) : MAT,
      pending: this.pending,
      selectedWire: this.selectedWire,
      selectedEnd: this.selectedEnd,
      moving: this.moving?.from ?? null,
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
    this.selectedEnd = null;
    this.moving = null;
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
    if (getPart(partId).mount) {
      // a shield goes on its board (the screen on a Uno)
      // the screen shield's board is the robot's screen Uno: on a free bench, the Uno
      const fits = (boardPartId: string) => boardPartId === getPart(partId).mount!.board || (boardPartId === "uno" && getPart(partId).mount!.board === "uno-screen");
      const board = parts.find((p) => fits(p.partId) && !parts.some((s) => s.on === p.id));
      if (!board) {
        this.notice = `The ${getPart(partId).name} goes on an Arduino Uno with nothing on it: add one first.`;
        this.changed();
        return;
      }
      this.circuit = Circuit.fromJSON({ parts: [...parts, { id, partId, on: board.id }], wires: this.circuit.wires });
      this.notice = `${getPart(partId).name} pressed onto the ${this.circuit.nameOf(board.id)}.`;
      this.circuitChanged();
      return;
    }
    const mat = freeMat([...parts, { id, partId }]);
    const taken = this.snap.parts.filter((p) => !p.plug && !p.on);
    const at = partId === "breadboard" && !this.overlapsHome("breadboard") ? HOME.breadboard : findSpot(partId, taken, mat);
    // a new circuit object, so the runner and the 3D scene see a new bench
    this.circuit = Circuit.fromJSON({ parts: [...parts, { id, partId }], wires: this.circuit.wires });
    this.placements.set(id, at);
    this.selectedPart = id;
    if (snapsIn(partId)) this.notice = `Drag the ${getPart(partId).name} onto an 830-hole breadboard: its legs go into the nearest free holes.`;
    this.circuitChanged();
  }

  private overlapsHome(id: string) {
    const home = HOME[id];
    return this.snap.parts.some((p) => Math.hypot(p.at.x - home.x, p.at.z - home.z) < 6);
  }

  /** Free build: take a part off the bench, with its wires (and the shield on it). Parts plugged into it are unplugged, lying beside. */
  removePart(id: string) {
    if (!this.isFree) return;
    const c = Circuit.fromJSON(this.circuit.toJSON());
    const unplugged = c.partList.filter((p) => p.plug?.board === id);
    for (const p of unplugged) {
      const host = this.placementOf(id);
      this.placements.set(p.id, { x: host.x, z: host.z + 4, rot: 0 });
    }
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
    this.selectedEnd = null;
    this.selectedPart = null;
    this.notice = null;
    if (this.moving) {
      this.moveEndTo(r);
      return;
    }
    if (this.pending === null) {
      const w = this.circuit.wireAt(r);
      if (w) {
        // a pin or hole with a wire in it: pick that wire, by this end
        this.selectedWire = w.id;
        this.selectedEnd = r;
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
    const id = this.dragging;
    this.dragging = null;
    const inst = id ? this.circuit.partList.find((p) => p.id === id) : undefined;
    if (!this.isFree || !inst || inst.plug || !snapsIn(inst.partId)) return;
    const parts = this.circuit.partList;
    const wires = this.circuit.wires.map((w) => [w.a, w.b] as [PinRef, PinRef]);
    const plug = snapPlug(inst, this.placementOf(inst.id), parts, wires, this.placementOf);
    const name = getPart(inst.partId).name;
    if (!plug) {
      const overBoard = parts.some((b) => b.partId === "breadboard830" && Math.hypot(this.placementOf(b.id).x - this.placementOf(inst.id).x, this.placementOf(b.id).z - this.placementOf(inst.id).z) < 9);
      this.notice = overBoard ? `No room for the ${name} there: it would sit on another part or share a hole. Try another spot.` : null;
      this.changed();
      return;
    }
    this.circuit = Circuit.fromJSON({ parts: parts.map((p) => (p.id === inst.id ? { ...p, plug } : p)), wires: this.circuit.wires });
    this.placements.delete(inst.id);
    this.notice = `${name} plugged in at ${Object.values(plug.holes).join(", ")}.`;
    this.circuitChanged();
  }

  cancel() {
    if (this.justDragged()) return;
    if (this.pending === null && this.selectedWire === null && this.selectedPart === null && this.notice === null && this.moving === null) return;
    this.pending = null;
    this.selectedEnd = null;
    this.moving = null;
    this.selectedWire = null;
    this.selectedPart = null;
    this.notice = null;
    this.changed();
  }

  selectWire(id: string | null) {
    this.pending = null;
    this.selectedEnd = null;
    this.moving = null;
    this.selectedPart = null;
    this.notice = null;
    this.selectedWire = id;
    this.changed();
  }

  selectPart(id: string | null) {
    this.pending = null;
    this.selectedEnd = null;
    this.moving = null;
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
    this.dragging = id;
    const inst = this.circuit.partList.find((q) => q.id === id);
    if (inst?.plug && this.isFree) {
      // pulled out of the breadboard: it lies on the mat until it is dropped again
      this.circuit = Circuit.fromJSON({ parts: this.circuit.partList.map((q) => (q.id === id ? { id: q.id, partId: q.partId } : q)), wires: this.circuit.wires });
      this.placements.set(id, { x, z, rot: 0 });
      this.circuitChanged();
      return;
    }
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
      const all = this.circuit.partList;
      const mat = freeMat(all);
      const hasUno = all.some((p) => p.id === "uno");
      const taken: { partId: string; at: Placement }[] = hasUno ? [{ partId: "uno", at: HOME.uno }] : [];
      const parts = all.filter((p) => p.id !== "uno" && !p.plug && !p.on);
      const first = (q: { partId: string }) => (q.partId.startsWith("breadboard") ? 0 : ["mega", "esp32"].includes(q.partId) ? 1 : 2);
      parts.sort((a, b) => first(a) - first(b));
      for (const p of parts) {
        const at = p.id === "breadboard" && hasUno ? HOME.breadboard : findSpot(p.partId, taken, mat);
        this.placements.set(p.id, at);
        taken.push({ partId: p.partId, at });
      }
    }
    this.changed();
  }

  /** "Move this end": the picked end lifts; the next pin or hole clicked takes it. */
  moveSelectedEnd() {
    const w = this.circuit.wires.find((x) => x.id === this.selectedWire);
    const from = this.selectedEnd;
    if (!w || !from) return;
    this.moving = { wire: w.id, keep: from === w.a ? w.b : w.a, from };
    this.selectedWire = null;
    this.selectedEnd = null;
    this.pending = null;
    this.notice = `Moving the end at ${this.circuit.describe(from)}: click its new pin or hole (Esc cancels).`;
    this.changed();
  }

  private moveEndTo(r: PinRef) {
    const m = this.moving!;
    this.moving = null;
    const w = this.circuit.wires.find((x) => x.id === m.wire);
    if (!w || r === m.from) {
      this.changed();
      return;
    }
    this.circuit.disconnect(w.id);
    const why = this.circuit.whyNot(m.keep, r);
    if (why) {
      this.circuit.connect(w.a, w.b); // put it back as it was
      this.notice = why;
    } else {
      this.circuit.connect(m.keep, r);
      this.notice = `Wire moved: ${this.circuit.describe(m.keep)} → ${this.circuit.describe(r)}.`;
    }
    this.circuitChanged();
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
