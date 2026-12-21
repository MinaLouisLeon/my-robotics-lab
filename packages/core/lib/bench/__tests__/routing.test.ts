import { describe, expect, it } from "vitest";
import { routeWires, toPlacementLocal, type RouteBoard, type RouteInput } from "../routing";
import { toWorld, type Vec3 } from "../layout";

// A small breadboard at the mat's left, a second one beside it, and a board (obstacle) to the right.
const hole = (id: string): Vec3 | null => {
  const m = /^([A-J])(\d+)$/.exec(id);
  if (!m) return null;
  const row = m[1].charCodeAt(0) - 65;
  return [(Number(m[2]) - 10) * 0.254, 0.85, (row < 5 ? row - 5 : row - 4) * 0.254];
};
const board = (id: string, x: number): RouteBoard => ({ id, at: { x, z: 0, rot: 0 }, w: 5, d: 5.5, top: 0.85, lanes: [-1.65, 0, 1.65], hole });
const boards = [board("bb1", -10), board("bb2", -4)];
const mega = { id: "mega", at: { x: 8, z: 0, rot: 0 }, w: 10, d: 5 };
const pins: Record<string, Vec3> = { "mega:D2": [5, 1.2, -2], "mega:D3": [5.3, 1.2, -2] };

function input(wires: RouteInput["wires"]): RouteInput {
  return {
    wires,
    pin: (r) => {
      if (pins[r]) return pins[r];
      const [b, h] = r.split(":");
      const bd = boards.find((x) => x.id === b);
      const l = bd && hole(h);
      return bd && l ? toWorld(l, bd.at) : null;
    },
    obstacles: [mega],
    boards,
    mat: { w: 40, d: 24, center: [0, 0, 0] },
  };
}

const inside = (p: Vec3, o: typeof mega) => Math.abs(p[0] - o.at.x) < o.w / 2 && Math.abs(p[2] - o.at.z) < o.d / 2;
/** Samples every segment of a path every 0.1 cm. */
function samples(path: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.1));
    for (let k = 0; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
  }
  return out;
}

describe("wire routing", () => {
  it("round-trips world ↔ local for every turn", () => {
    for (let rot = 0; rot < 4; rot++) {
      const at = { x: 3, z: -2, rot };
      const p: Vec3 = [1.5, 0.4, -0.7];
      const back = toPlacementLocal(toWorld(p, at), at);
      back.forEach((v, i) => expect(v).toBeCloseTo(p[i]));
    }
  });

  it("a wire on one breadboard lies flat and ends at its holes", () => {
    const r = routeWires(input([{ id: "w", a: "bb1:A3", b: "bb1:J14" }])).get("w")!;
    expect(r[0]).toEqual(input([]).pin("bb1:A3"));
    expect(r[r.length - 1]).toEqual(input([]).pin("bb1:J14"));
    for (const p of r.slice(1, -1)) expect(p[1]).toBeLessThan(0.85 + 0.25);
  });

  it("a wire between side-by-side breadboards lies flat across the gap", () => {
    const r = routeWires(input([{ id: "w", a: "bb1:C5", b: "bb2:C5" }])).get("w")!;
    for (const p of r) expect(p[1]).toBeLessThan(0.85 + 0.25);
    expect(r[r.length - 1][0]).toBeCloseTo(input([]).pin("bb2:C5")![0]);
  });

  it("a wire to a board runs low and never over the board until its pin", () => {
    const r = routeWires(input([{ id: "w", a: "bb2:A20", b: "mega:D2" }])).get("w")!;
    expect(r[r.length - 1]).toEqual(pins["mega:D2"]);
    // everything but the last rise to the pin stays off the board's footprint
    const body = samples(r.slice(0, -3));
    expect(body.some((p) => inside(p, mega))).toBe(false);
    expect(Math.max(...r.map((p) => p[1]))).toBeLessThan(1.6);
  });

  it("wires going the same way bundle side by side, not on top of each other", () => {
    const m = routeWires(
      input([
        { id: "a", a: "bb2:A20", b: "mega:D2" },
        { id: "b", a: "bb2:A21", b: "mega:D3" },
      ]),
    );
    const a = m.get("a")!.filter((p) => p[1] < 0.1);
    const b = m.get("b")!.filter((p) => p[1] < 0.1);
    expect(a.length).toBeGreaterThan(1);
    const same = a.filter((p) => b.some((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.05));
    expect(same.length).toBeLessThan(a.length);
  });

  it("a wire with a missing pin gets no path", () => {
    expect(routeWires(input([{ id: "w", a: "bb1:A3", b: "nope:X" }])).has("w")).toBe(false);
  });
});
