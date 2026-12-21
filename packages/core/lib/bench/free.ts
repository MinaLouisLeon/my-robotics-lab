// Free build: the student chooses the parts. Pure logic (ids, limits, where a new part
// lands), tested without three.js. The bench UI is in components/bench.

import type { PartInstance, PinRef, Plug } from "../sim/circuit";
import { getPart, holeName, legPins, PARTS } from "../sim/parts";
import { ROBOT_PARTS } from "../sim/robotParts";
import { MAT, type Placement, type Vec3 } from "./layout";
import { ROBOT_MAT } from "./robotLayout";
import { footprintOf, localPins } from "./pins";
import { toPlacementLocal } from "./routing";
import { footprintIssues } from "./footprint";

/** The `lesson` value the bench uses for free build. */
export const FREE = "free";

/** Boards that run sketches: one of each on a free bench. */
export const FREE_BOARDS = ["uno", "mega", "esp32"];

/** How many of each part the tray hands out: one of each board and of the screen shield (it goes on the Uno), four of the rest. */
export function maxOf(partId: string): number {
  if (FREE_BOARDS.includes(partId) || partId === "tft") return 1;
  return 4;
}

/** Robot parts the tray does not offer: the screen Uno is the course's Uno here. */
const NOT_IN_TRAY = new Set(["uno-screen"]);

/** Parts the tray offers: boards, breadboards, then the course's parts and the robot's, in catalogue order. */
export const TRAY_PARTS: string[] = [
  ...FREE_BOARDS,
  "breadboard",
  "breadboard830",
  ...PARTS.map((p) => p.id).filter((id) => id !== "uno" && id !== "breadboard"),
  ...ROBOT_PARTS.map((p) => p.id).filter((id) => !FREE_BOARDS.includes(id) && id !== "breadboard830" && !NOT_IN_TRAY.has(id)),
];

const COURSE_IDS = new Set(PARTS.map((p) => p.id));

/** The free bench's mat: the course's, until a robot part is on it; then the robot's (bigger). */
export function freeMat(parts: readonly { partId: string }[]): { w: number; d: number; center: Vec3 } {
  return parts.some((p) => !COURSE_IDS.has(p.partId)) ? ROBOT_MAT : MAT;
}

/** Parts that plug into a breadboard by their legs (the motor's leads are wired instead). */
export function snapsIn(partId: string): boolean {
  return partId !== "motor" && legPins(getPart(partId)).length > 0;
}

/**
 * The instance id for one more of a part. The first of each kind is the part id itself
 * ("led"), so the lesson sketches and their wiring lists work on a free bench; later ones
 * are "led-2", "led-3"… A freed id is handed out again.
 */
export function nextInstanceId(parts: readonly PartInstance[], partId: string): string {
  const used = new Set(parts.map((p) => p.id));
  if (!used.has(partId)) return partId;
  for (let n = 2; ; n++) if (!used.has(`${partId}-${n}`)) return `${partId}-${n}`;
}

/** "2" for "led-2", "" for "led": the number shown after the part's name. */
export function instanceNumber(instance: string, partId: string): string {
  return instance.startsWith(partId + "-") ? instance.slice(partId.length + 1) : "";
}

/** A part's rectangle on the mat (x0, z0, x1, z1), with a little room around it. */
function rect(partId: string, p: Placement, margin: number): [number, number, number, number] {
  const f = footprintOf(partId);
  const [w, d] = p.rot % 2 === 0 ? [f.w, f.d] : [f.d, f.w];
  return [p.x - w / 2 - margin, p.z - d / 2 - margin, p.x + w / 2 + margin, p.z + d / 2 + margin];
}

function overlaps(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

/**
 * Where a new part goes: the free spot on the mat nearest the Uno that keeps clear of every
 * part already there. Behind the Uno it faces it (rot 0), in front it is turned round (rot 2),
 * like the standard bench.
 */
export function findSpot(partId: string, taken: readonly { partId: string; at: Placement }[], mat: { w: number; d: number; center: Vec3 } = MAT): Placement {
  const MAT_ = mat;
  const busy = taken.map((t) => rect(t.partId, t.at, 0.6));
  const x0 = MAT_.center[0] - MAT_.w / 2;
  const z0 = MAT_.center[2] - MAT_.d / 2;
  const candidates: Placement[] = [];
  for (let z = z0; z <= z0 + MAT_.d; z += 0.5) {
    for (let x = x0; x <= x0 + MAT_.w; x += 0.5) {
      const rot = partId === "breadboard" ? 1 : partId === "breadboard830" ? 0 : z > 0 ? 2 : 0;
      candidates.push({ x, z, rot });
    }
  }
  // nearest the Uno, a little in favour of the row behind it (where the lessons put modules)
  const score = (p: Placement) => Math.hypot(p.x, p.z) + (p.z > 0 ? 1 : 0);
  candidates.sort((a, b) => score(a) - score(b));
  for (const c of candidates) {
    const r = rect(partId, c, 0);
    const inside = r[0] >= x0 + 0.5 && r[2] <= x0 + MAT_.w - 0.5 && r[1] >= z0 + 0.5 && r[3] <= z0 + MAT_.d - 0.5;
    if (inside && !busy.some((b) => overlaps(r, b))) return c;
  }
  return { x: MAT_.center[0], z: 0, rot: 0 }; // the mat is full: put it on top, the student can move it
}

/**
 * Free build: where a part with legs goes when it is dropped at `at`: on the 830-hole breadboard under it, its legs in the free
 * holes nearest the drop, keeping the part's leg pattern. Null when it is not over a breadboard, or nowhere near
 * fits (it would sit on another part, or share a hole).
 */
export function snapPlug(
  part: { id: string; partId: string },
  at: Placement,
  parts: readonly PartInstance[],
  wires: readonly [PinRef, PinRef][],
  placementOf: (id: string) => Placement,
): Plug | null {
  if (!snapsIn(part.partId)) return null;
  const legs = legPins(getPart(part.partId));
  const def = getPart(part.partId).legs!;
  const offsets: [number, number][] = "pattern" in def ? legs.map((l) => def.pattern[l]) : legs.map((_, i) => [i, 0]);
  for (const b of parts) {
    if (b.partId !== "breadboard830") continue; // parts with legs are drawn on the 830-hole board
    const bat = placementOf(b.id);
    const f = footprintOf(b.partId);
    const local = toPlacementLocal([at.x, 0, at.z], bat);
    if (Math.abs(local[0]) > f.w / 2 || Math.abs(local[2]) > f.d / 2) continue;
    const holes = new Map(localPins(b.partId).filter((h) => /^[A-J]\d+$/.test(h.id)).map((h) => [h.id, h.pos]));
    // every anchor (row, column) whose legs all land in holes, nearest the drop first
    const tries: { plug: Plug; dist: number }[] = [];
    for (let row = 0; row < 10; row++) {
      for (let col = 1; col <= 63; col++) {
        const names = offsets.map(([dc, dr]) => holeName(row + dr, col + dc));
        if (names.some((n) => !n || !holes.has(n))) continue;
        const pos = names.map((n) => holes.get(n!)!);
        const cx = pos.reduce((s, p) => s + p[0], 0) / pos.length;
        const cz = pos.reduce((s, p) => s + p[2], 0) / pos.length;
        tries.push({ plug: { board: b.id, holes: Object.fromEntries(legs.map((l, i) => [l, names[i]!])) }, dist: Math.hypot(cx - local[0], cz - local[2]) });
      }
    }
    tries.sort((x, y) => x.dist - y.dist);
    const others = parts.filter((p) => p.id !== part.id);
    const before = footprintIssues(others, wires, placementOf).length;
    for (const t of tries) {
      const placed: PartInstance = { id: part.id, partId: part.partId, plug: t.plug };
      if (footprintIssues([...others, placed], wires, placementOf).length === before) return t.plug;
    }
    return null;
  }
  return null;
}
