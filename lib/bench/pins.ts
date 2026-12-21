// One bench engine (plan W11, step B3): where every part's wire-taking pins are and how big each part is, for every
// part the bench knows: the course's (Uno, 400-hole breadboard, modules) and the robot's (Mega, screen Uno, 830-hole
// breadboard, modules, parts with legs). Pure data + maths: testable without three.js.

import type { PartInstance, PinRef } from "../sim/circuit";
import { bbLocalHoles, footprint as courseFootprint, partLocalPins, toWorld, unoLocalSockets, type Placement, type Vec3 } from "./layout";
import { fromLocal, plugFrame, robotLocalPins, ROBOT_SIZES } from "./robotLayout";

/** A part's pins that take jumper wires, in the part's own frame. */
export function localPins(partId: string): { id: string; pos: Vec3 }[] {
  if (partId === "uno") return unoLocalSockets().filter((s) => s.clickable && s.id).map((s) => ({ id: s.id!, pos: s.pos }));
  if (partId === "breadboard") return bbLocalHoles();
  const robot = robotLocalPins(partId);
  return robot.length ? robot : partLocalPins(partId);
}

/** Size of a part (w along local x, d along local z, h up), for selection frames and keeping it on the mat. */
export function footprintOf(partId: string): { w: number; d: number; h: number } {
  const robot = ROBOT_SIZES[partId];
  if (robot) return robot;
  try {
    return courseFootprint(partId);
  } catch {
    return { w: 2, d: 2, h: 1 };
  }
}

/** A part on the bench: lying at a placement, plugged into a breadboard (its legs place it), or on a board (a shield). */
export type BenchPart = Pick<PartInstance, "id" | "partId" | "plug" | "on">;

/**
 * Every wire-taking pin on the bench, in world space. Parts on another board (a shield) are drawn with that board;
 * `covered` drops pins a shield sits on.
 */
export function benchPinSpots(parts: readonly BenchPart[], placementOf: (id: string) => Placement, covered?: (r: PinRef) => boolean): { ref: PinRef; pos: Vec3 }[] {
  const out: { ref: PinRef; pos: Vec3 }[] = [];
  for (const p of parts) {
    const local = localPins(p.partId);
    if (p.plug) {
      const frame = plugFrame(p as PartInstance, placementOf(p.plug.board));
      if (!frame) continue;
      for (const l of local) out.push({ ref: `${p.id}:${l.id}`, pos: fromLocal(l.pos, frame.center, frame.theta) });
      continue;
    }
    const at = placementOf(p.id);
    for (const l of local) {
      const ref = `${p.id}:${l.id}` as PinRef;
      if (covered?.(ref)) continue;
      out.push({ ref, pos: toWorld(l.pos, at) });
    }
  }
  return out;
}
