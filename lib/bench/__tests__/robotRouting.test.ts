import { describe, expect, it } from "vitest";
import "../../sim/robotParts";
import { ROBOT_010_PARTS, ROBOT_010_WIRES } from "../../assembly/robot010";
import { ROBOT_010_HOME, ROBOT_MAT } from "../robotLayout";
import { benchPinSpots, footprintOf } from "../pins";
import { pluggedBodies, routeBench } from "../benchRoutes";
import { PITCH, type Placement, type Vec3 } from "../layout";
import type { PinRef } from "../../sim/circuit";

// The whole 0.1.0 robot, routed as the assembly bench routes it (routeBench): the dense case. At home, and with
// parts moved and turned (the wires are routed again after every drop).
const MOVED: Record<string, Placement> = {
  ...ROBOT_010_HOME,
  mega: { x: -7, z: 9, rot: 1 },
  "mini560-body": { x: -6.5, z: -8, rot: 1 },
  esp32: { x: 28.5, z: 13, rot: 0 },
  speaker: { x: 26, z: -6, rot: 0 },
};
const wires = ROBOT_010_WIRES.map(([a, b], i) => ({ id: `w${i}`, a, b }));

function routeAll(home: Record<string, Placement>) {
  const at = (id: string): Placement => home[id] ?? { x: 0, z: 0, rot: 0 };
  const spots = new Map(benchPinSpots(ROBOT_010_PARTS, at).map((s) => [s.ref, s.pos]));
  // the walls the bench keeps wires out of: parts lying on the mat and the breadboards
  const boards: { id: string; at: Placement; w: number; d: number }[] = [];
  const obstacles: { id: string; at: Placement; w: number; d: number }[] = [];
  for (const p of ROBOT_010_PARTS) {
    if (p.on || p.plug) continue;
    const f = footprintOf(p.partId);
    (p.partId.startsWith("breadboard") ? boards : obstacles).push({ id: p.id, at: at(p.id), w: f.w, d: f.d });
  }
  const { under } = pluggedBodies(ROBOT_010_PARTS, at);
  const t0 = performance.now();
  const routes = routeBench({ parts: ROBOT_010_PARTS, placementOf: at, wires, pin: (r: PinRef) => spots.get(r) ?? null, mat: ROBOT_MAT });
  return { routes, ms: performance.now() - t0, boards, obstacles, under };
}

function samples(path: Vec3[], step = 0.05): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
  }
  out.push(path[path.length - 1]);
  return out;
}
const rect = (o: { at: Placement; w: number; d: number }) => {
  const across = o.at.rot % 2 === 1;
  const hw = (across ? o.d : o.w) / 2;
  const hd = (across ? o.w : o.d) / 2;
  return [o.at.x - hw, o.at.x + hw, o.at.z - hd, o.at.z + hd];
};

describe.each([
  ["at home", ROBOT_010_HOME],
  ["with parts moved and turned", MOVED],
])("routing the whole 0.1.0 robot %s", (_, home) => {
  const { routes, ms, boards, obstacles, under } = routeAll(home);
  it("routes every wire, quickly", () => {
    expect(routes.size).toBe(wires.length);
    expect(ms).toBeLessThan(3000);
  });

  it("no wire on the mat runs under a part or a breadboard", () => {
    const walls = [...obstacles, ...boards].map((o) => ({ id: o.id, r: rect(o) }));
    const bad: string[] = [];
    for (const [id, path] of routes) {
      const w = wires.find((x) => x.id === id)!;
      // a wire's own end part: its pad lies on it, so the wire starts inside it
      const own = new Set([w.a, w.b].map((r) => r.slice(0, r.indexOf(":"))));
      const hit = samples(path).find((p) =>
        walls.some(({ id: wid, r }) => !own.has(wid) && p[1] < 0.2 && p[0] > r[0] + 0.05 && p[0] < r[1] - 0.05 && p[2] > r[2] + 0.05 && p[2] < r[3] - 0.05),
      );
      if (hit) bad.push(`${id} ${w.a}->${w.b} @ ${hit.map((v) => v.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  });

  it("no flat wire on a breadboard runs under a plugged part", () => {
    const bad: string[] = [];
    for (const [id, path] of routes) {
      const w = wires.find((x) => x.id === id)!;
      const ends = [path[0], path[path.length - 1]];
      const flat = samples(path.slice(1, -1)).filter((p) => p[1] > 0.8 && p[1] < 1.2 && ends.every((e) => Math.hypot(p[0] - e[0], p[2] - e[2]) > PITCH));
      const hit = flat.find((p) => under(p[0], p[2]));
      if (hit) bad.push(`${id} ${w.a}->${w.b} @ ${hit.map((v) => v.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  });

  it("no two wires lie in each other (only near their pins)", () => {
    const R = 0.105; // two wires' middles closer than this: their bodies (0.11 thick) run into each other
    const cell = (v: number) => Math.floor(v / R);
    const grid = new Map<string, { w: number; p: Vec3 }[]>();
    const all = [...routes].map(([id, path], w) => {
      const ends = [path[0], path[path.length - 1]];
      const pts = samples(path, 0.04).filter((p) => ends.every((e) => Math.hypot(p[0] - e[0], p[2] - e[2]) > 0.45));
      for (const p of pts) {
        const k = `${cell(p[0])},${cell(p[1])},${cell(p[2])}`;
        (grid.get(k) ?? grid.set(k, []).get(k)!).push({ w, p });
      }
      return { id, pts };
    });
    const clashes = new Map<string, string>();
    all.forEach(({ id, pts }, w) => {
      for (const p of pts)
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dz = -1; dz <= 1; dz++)
              for (const o of grid.get(`${cell(p[0]) + dx},${cell(p[1]) + dy},${cell(p[2]) + dz}`) ?? [])
                if (o.w > w && Math.hypot(p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2]) < R) {
                  const key = `${id}/${all[o.w].id}`;
                  if (!clashes.has(key)) clashes.set(key, `${key} @ ${p.map((v) => v.toFixed(2)).join(",")}`);
                }
    });
    expect([...clashes.values()]).toEqual([]);
  });
});
