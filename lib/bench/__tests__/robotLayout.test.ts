import { describe, expect, it } from "vitest";
import { Circuit, type PinRef } from "../../sim/circuit";
import { ROBOT_010_PARTS, ROBOT_010_WIRES } from "../../assembly/robot010";
import { bb830LocalHoles, megaLocalSockets, plugFrame, robotFootprint, ROBOT_010_HOME, ROBOT_MAT } from "../robotLayout";
import { benchPinSpots } from "../pins";
import type { Placement } from "../layout";

const robot = () => {
  const c = new Circuit(ROBOT_010_PARTS);
  for (const [a, b] of ROBOT_010_WIRES) c.connect(a, b);
  return c;
};
const at = (id: string): Placement => ROBOT_010_HOME[id] ?? { x: 0, z: 0, rot: 0 };

describe("robot bench layout", () => {
  it("every wire of the 0.1.0 robot has both ends on the bench", () => {
    const c = robot();
    const spots = new Map(benchPinSpots(c.partList, at, (r) => !!c.coveredBy(r)).map((s) => [s.ref, s.pos]));
    const missing = ROBOT_010_WIRES.flat().filter((r) => !spots.has(r as PinRef));
    expect(missing).toEqual([]);
  });

  it("the 830-hole breadboard has 830 holes, all in different places", () => {
    const holes = bb830LocalHoles();
    expect(holes).toHaveLength(830);
    expect(new Set(holes.map((h) => h.pos.map((v) => v.toFixed(3)).join())).size).toBe(830);
  });

  it("the Mega's sockets are all in different places", () => {
    const s = megaLocalSockets();
    expect(new Set(s.map((x) => x.pos.map((v) => v.toFixed(3)).join())).size).toBe(s.length);
    expect(s.filter((x) => x.clickable).map((x) => x.id)).toEqual(expect.arrayContaining(["D53", "A15", "VIN", "GND5"]));
  });

  it("a plugged part sits between its legs, legs on the board's top", () => {
    const gyro = ROBOT_010_PARTS.find((p) => p.id === "gyro")!;
    const f = plugFrame(gyro, at("bb2"))!;
    const xs = ["INT", "AD0", "XCL", "XDA", "SDA", "SCL", "GND", "VCC"].map((l) => f.legs[l][0]);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    for (const l of Object.values(f.legs)) expect(Math.abs(l[1])).toBeLessThan(1e-9);
  });

  it("parts on the mat do not overlap and stay on the mat", () => {
    const boxes = Object.entries(ROBOT_010_HOME).map(([id, p]) => {
      const partId = ROBOT_010_PARTS.find((x) => x.id === id)!.partId;
      const f = robotFootprint(partId);
      const [w, d] = p.rot % 2 ? [f.d, f.w] : [f.w, f.d];
      return { id, x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - d / 2, z1: p.z + d / 2 };
    });
    for (const b of boxes) {
      expect(b.x0).toBeGreaterThan(ROBOT_MAT.center[0] - ROBOT_MAT.w / 2);
      expect(b.x1).toBeLessThan(ROBOT_MAT.center[0] + ROBOT_MAT.w / 2);
      expect(b.z0).toBeGreaterThan(ROBOT_MAT.center[2] - ROBOT_MAT.d / 2);
      expect(b.z1).toBeLessThan(ROBOT_MAT.center[2] + ROBOT_MAT.d / 2);
    }
    const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1).map((b) => `${a.id}/${b.id}`));
    expect(overlaps).toEqual([]);
  });

  it("every part on the mat has a home", () => {
    const placed = ROBOT_010_PARTS.filter((p) => !p.plug && !p.on).map((p) => p.id);
    expect(placed.filter((id) => !ROBOT_010_HOME[id])).toEqual([]);
  });
});
