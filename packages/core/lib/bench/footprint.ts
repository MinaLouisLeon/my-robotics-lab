// Where the parts plugged into a breadboard lie, and what is wrong with it (plan W11): parts that overlap, wire ends
// in a hole hidden under a part, and holes used twice. Pure data + maths, like robotLayout.ts.
//
// Each plugged part's body is an outline in its plug frame (robotLayout.plugFrame: local x along the legs' columns,
// local z towards row J), sized from its 3D model.

import type { PartInstance, PinRef } from "../sim/circuit";
import { getPart, legPins } from "../sim/parts";
import { toWorld, type Placement, type Vec3 } from "./layout";
import { bb830Hole, GY521, MX1508, plugFrame, toLocal, type PlugFrame } from "./robotLayout";

/** A body outline in the plug frame: a box, a disc, or a capsule between two legs (resistors lying flat). */
export type Outline =
  | { kind: "box"; x0: number; x1: number; z0: number; z1: number }
  | { kind: "disc"; x: number; z: number; r: number }
  | { kind: "capsule"; a: [number, number]; b: [number, number]; r: number };

const box = (cx: number, cz: number, w: number, d: number): Outline => ({ kind: "box", x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });

/** The body of a plugged part, in its frame. Sizes follow components/assembly/scene/RobotPartModels.tsx. */
export function outlineOf(partId: string, frame: PlugFrame): Outline | null {
  const legs = Object.values(frame.legs);
  switch (partId) {
    case "mx1508":
      return { kind: "box", x0: MX1508.x0, x1: MX1508.x1, z0: MX1508.z0, z1: MX1508.z1 };
    case "gyro":
      return { kind: "box", x0: -GY521.w / 2, x1: GY521.w / 2, z0: GY521.z0, z1: GY521.z1 };
    case "pushbutton":
      return box(0, 0, 1.2, 1.2);
    case "ws2812":
      return { kind: "disc", x: 0, z: 0, r: 0.29 };
    case "2n2222":
      return box(0, 0, 0.5, 0.5);
    case "cap470":
      return { kind: "disc", x: 0, z: 0, r: 0.5 };
    case "cap100n":
      return box(0, 0, 0.5, 0.2);
    default:
      // resistors and anything else with two free legs: the body and legs lie along the line between the legs
      if (legs.length === 2) return { kind: "capsule", a: [legs[0][0], legs[0][2]], b: [legs[1][0], legs[1][2]], r: 0.11 };
      return null;
  }
}

/** Is a point (in the plug frame, x / z) inside the outline? */
export function inside(o: Outline, x: number, z: number): boolean {
  if (o.kind === "box") return x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1;
  if (o.kind === "disc") return Math.hypot(x - o.x, z - o.z) <= o.r;
  const [ax, az] = o.a;
  const [bx, bz] = o.b;
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz)) <= o.r;
}

/** Points spread over an outline (every `step` cm), in the plug frame. */
function samples(o: Outline, step = 0.04): [number, number][] {
  const out: [number, number][] = [];
  let x0: number, x1: number, z0: number, z1: number;
  if (o.kind === "box") [x0, x1, z0, z1] = [o.x0, o.x1, o.z0, o.z1];
  else if (o.kind === "disc") [x0, x1, z0, z1] = [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r];
  else [x0, x1, z0, z1] = [Math.min(o.a[0], o.b[0]) - o.r, Math.max(o.a[0], o.b[0]) + o.r, Math.min(o.a[1], o.b[1]) - o.r, Math.max(o.a[1], o.b[1]) + o.r];
  for (let x = x0; x <= x1 + 1e-9; x += step) for (let z = z0; z <= z1 + 1e-9; z += step) if (inside(o, x, z)) out.push([x, z]);
  return out;
}

function fromFrame(f: PlugFrame, x: number, z: number): Vec3 {
  const c = Math.cos(f.theta);
  const s = Math.sin(f.theta);
  return [f.center[0] + x * c + z * s, f.center[1], f.center[2] - x * s + z * c];
}

export type FootprintIssue =
  | { kind: "overlap"; parts: [string, string] }
  | { kind: "under"; part: string; hole: PinRef }
  | { kind: "shared"; hole: PinRef; users: string[] };

interface Body {
  id: string;
  board: string;
  frame: PlugFrame;
  outline: Outline;
  legHoles: Set<string>;
}

/**
 * Everything wrong with how the plugged parts lie: two bodies on each other, a wire end or another part's leg in a
 * hole under a body, a hole taking two things (a leg and a wire, or two wires).
 */
export function footprintIssues(parts: readonly PartInstance[], wires: readonly [PinRef, PinRef][], placementOf: (id: string) => Placement): FootprintIssue[] {
  const issues: FootprintIssue[] = [];
  const bodies: Body[] = [];
  for (const p of parts) {
    if (!p.plug) continue;
    const frame = plugFrame(p, placementOf(p.plug.board));
    if (!frame) continue;
    const outline = outlineOf(p.partId, frame);
    if (!outline) continue;
    const legHoles = new Set(legPins(getPart(p.partId)).map((l) => `${p.plug!.board}:${p.plug!.holes[l]}`));
    bodies.push({ id: p.id, board: p.plug.board, frame, outline, legHoles });
  }

  // bodies on each other
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const [a, b] = [bodies[i], bodies[j]];
      if (a.board !== b.board) continue;
      const hit = samples(a.outline).some(([x, z]) => {
        const w = fromFrame(a.frame, x, z);
        const l = toLocal(w, b.frame.center, b.frame.theta);
        return inside(b.outline, l[0], l[2]);
      });
      if (hit) issues.push({ kind: "overlap", parts: [a.id, b.id] });
    }
  }

  // what goes into each hole: legs and wire ends
  const users = new Map<string, string[]>();
  const take = (hole: string, who: string) => users.set(hole, [...(users.get(hole) ?? []), who]);
  for (const b of bodies) for (const h of b.legHoles) take(h, `${b.id} leg`);
  for (const p of parts) if (p.plug && !bodies.some((b) => b.id === p.id)) for (const l of legPins(getPart(p.partId))) take(`${p.plug.board}:${p.plug.holes[l]}`, `${p.id} leg`);
  const boards = new Set(parts.filter((p) => p.partId === "breadboard830").map((p) => p.id));
  for (const [a, b] of wires) for (const end of [a, b]) if (boards.has(end.split(":")[0])) take(end, `wire ${a} → ${b}`);
  for (const [hole, who] of users) if (who.length > 1) issues.push({ kind: "shared", hole: hole as PinRef, users: who });

  // holes hidden under a body (its own legs' holes are fine)
  for (const hole of users.keys()) {
    const [board, id] = hole.split(":");
    const local = bb830Hole(id);
    if (!local) continue;
    const w = toWorld(local, placementOf(board));
    for (const b of bodies) {
      if (b.board !== board || b.legHoles.has(hole)) continue;
      const l = toLocal(w, b.frame.center, b.frame.theta);
      if (inside(b.outline, l[0], l[2])) issues.push({ kind: "under", part: b.id, hole: hole as PinRef });
    }
  }
  return issues;
}
