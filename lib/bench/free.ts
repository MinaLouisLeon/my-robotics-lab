// Free build: the student chooses the parts. Pure logic (ids, limits, where a new part
// lands), tested without three.js. The bench UI is in components/bench.

import type { PartInstance } from "../sim/circuit";
import { PARTS } from "../sim/parts";
import { footprint, MAT, type Placement } from "./layout";

/** The `lesson` value the bench uses for free build. */
export const FREE = "free";

/** How many of each part the tray hands out. One Uno (it stays) and one breadboard. */
export function maxOf(partId: string): number {
  if (partId === "uno" || partId === "breadboard") return 1;
  return 4;
}

/** Parts the tray offers, in catalogue order (the Uno is always on the bench). */
export const TRAY_PARTS: string[] = ["breadboard", ...PARTS.map((p) => p.id).filter((id) => id !== "uno" && id !== "breadboard")];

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
  const f = footprint(partId);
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
export function findSpot(partId: string, taken: readonly { partId: string; at: Placement }[]): Placement {
  const busy = taken.map((t) => rect(t.partId, t.at, 0.6));
  const x0 = MAT.center[0] - MAT.w / 2;
  const z0 = MAT.center[2] - MAT.d / 2;
  const candidates: Placement[] = [];
  for (let z = z0; z <= z0 + MAT.d; z += 0.5) {
    for (let x = x0; x <= x0 + MAT.w; x += 0.5) {
      const rot = partId === "breadboard" ? 1 : z > 0 ? 2 : 0;
      candidates.push({ x, z, rot });
    }
  }
  // nearest the Uno, a little in favour of the row behind it (where the lessons put modules)
  const score = (p: Placement) => Math.hypot(p.x, p.z) + (p.z > 0 ? 1 : 0);
  candidates.sort((a, b) => score(a) - score(b));
  for (const c of candidates) {
    const r = rect(partId, c, 0);
    const inside = r[0] >= x0 + 0.5 && r[2] <= x0 + MAT.w - 0.5 && r[1] >= z0 + 0.5 && r[3] <= z0 + MAT.d - 0.5;
    if (inside && !busy.some((b) => overlaps(r, b))) return c;
  }
  return { x: MAT.center[0], z: 0, rot: 0 }; // the mat is full: put it on top, the student can move it
}
