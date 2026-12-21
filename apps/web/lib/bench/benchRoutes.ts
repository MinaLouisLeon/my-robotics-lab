// The wires' paths for a whole bench (plan W12): what the router sees, built from the parts where they lie. The bench
// (Bench3D) and the tests route through this one function, so the tests cover what the bench draws.

import type { PartInstance, PinRef } from "../sim/circuit";
import { inside, outlineOf, type Outline } from "./footprint";
import type { Placement, Vec3 } from "./layout";
import { footprintOf, localPins, type BenchPart } from "./pins";
import { GY521, MX1508, plugFrame, toLocal } from "./robotLayout";
import { LANES_400, LANES_830, routeWires, type RouteBoard, type RouteObstacle } from "./routing";

/** How high a plugged part's body reaches above the breadboard's top (cm), for a wire that has to go over it. */
const PLUGGED_TOP: Record<string, number> = {
  mx1508: MX1508.y + MX1508.pcb + 0.3,
  gyro: GY521.y + GY521.pcb + 0.2,
  cap470: 1.3,
  pushbutton: 0.6,
  ws2812: 0.4,
  "2n2222": 0.5,
  cap100n: 0.5,
};
const M = 0.06; // a wire's half thickness: it keeps clear of a part's edge too

export interface BenchRouteInput {
  parts: readonly BenchPart[];
  placementOf: (id: string) => Placement;
  wires: readonly { id: string; a: PinRef; b: PinRef }[];
  pin: (r: PinRef) => Vec3 | null;
  mat: { w: number; d: number; center: Vec3 };
}

/** Plugged parts' bodies, for "is this point under one" (with a wire's half thickness) and "how high is it". */
export function pluggedBodies(parts: readonly BenchPart[], placementOf: (id: string) => Placement) {
  const bodies: { o: Outline; c: Vec3; t: number; top: number; id: string }[] = [];
  for (const p of parts) {
    if (p.on || !p.plug) continue;
    const boardAt = placementOf(p.plug.board);
    const frame = plugFrame(p as PartInstance, boardAt);
    const o = frame && outlineOf(p.partId, frame);
    const board = parts.find((q) => q.id === p.plug!.board);
    const top = (board ? footprintOf(board.partId).h : 0.85) + (PLUGGED_TOP[p.partId] ?? 0.35);
    if (frame && o) bodies.push({ o, c: frame.center, t: frame.theta, top, id: p.id });
  }
  const hits = (x: number, z: number, { o, c, t }: (typeof bodies)[number]) =>
    [
      [0, 0],
      [M, 0],
      [-M, 0],
      [0, M],
      [0, -M],
    ].some(([ox, oz]) => {
      const l = toLocal([x + ox, 0, z + oz], c, t);
      return inside(o, l[0], l[2]);
    });
  return {
    bodies,
    under: (x: number, z: number) => bodies.some((b) => hits(x, z, b)),
    over: (x: number, z: number) => bodies.reduce((h, b) => (hits(x, z, b) ? Math.max(h, b.top) : h), 0),
  };
}

/** Every wire's path on this bench. */
export function routeBench({ parts, placementOf, wires, pin, mat }: BenchRouteInput): Map<string, Vec3[]> {
  const boards: RouteBoard[] = [];
  const obstacles: RouteObstacle[] = [];
  for (const p of parts) {
    if (p.on || p.plug) continue;
    const f = footprintOf(p.partId);
    const at = placementOf(p.id);
    if (p.partId.startsWith("breadboard")) {
      const holes = new Map(localPins(p.partId).map((l) => [l.id, l.pos]));
      boards.push({ id: p.id, at, w: f.w, d: f.d, top: f.h, lanes: p.partId === "breadboard" ? LANES_400 : LANES_830, hole: (h) => holes.get(h) ?? null });
    } else obstacles.push({ id: p.id, at, w: f.w, d: f.d });
  }
  const { under, over } = pluggedBodies(parts, placementOf);
  return routeWires({ wires, pin, obstacles, boards, mat, under, over });
}
