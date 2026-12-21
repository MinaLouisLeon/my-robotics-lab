import { describe, expect, it } from "vitest";
import { ROBOT_010_LESSONS, ROBOT_010_PARTS, ROBOT_010_WIRES, robotAfter } from "../robot010";
import { robotCircuit } from "../robotSim";

describe("the 0.1.0 robot, lesson by lesson", () => {
  it("has 17 lessons numbered in order", () => {
    expect(ROBOT_010_LESSONS.map((l) => l.n)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
  });

  it("puts every part on the bench once, and every wire once", () => {
    const ids = ROBOT_010_PARTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const wires = ROBOT_010_WIRES.map(([a, b]) => [a, b].sort().join("|"));
    expect(new Set(wires).size).toBe(wires.length);
    expect(ROBOT_010_WIRES).toHaveLength(78);
  });

  it("uses only parts already on the bench (a wire never reaches a part from a later lesson)", () => {
    for (const l of ROBOT_010_LESSONS) {
      const on = new Set(robotAfter(ROBOT_010_LESSONS, l.n).parts.map((p) => p.id));
      for (const [a, b] of l.wires) for (const r of [a, b]) expect(on.has(r.split(":")[0]), `${l.id}: ${r}`).toBe(true);
      for (const p of l.parts) if (p.plug) expect(on.has(p.plug.board), `${l.id}: ${p.id}`).toBe(true);
    }
  });

  it("has no wiring error after any lesson", () => {
    for (const l of ROBOT_010_LESSONS) {
      const { parts, wires } = robotAfter(ROBOT_010_LESSONS, l.n);
      const errors = robotCircuit(parts, wires)
        .check()
        .filter((i) => i.level === "error")
        .map((i) => i.message);
      expect(errors, l.id).toEqual([]);
    }
  });
});

import type { PinRef } from "../../sim/circuit";
import type { Simulation } from "../../sim/runtime";
import type { ServoState } from "../../sim/devices";
import { PushButton, type PixelState } from "../devices";
import { robotSimulation, startSketches } from "../robotSim";

/** The robot as it stands at the end of lesson n, running that lesson's sketches. */
function lessonRun(n: number, drop: PinRef[] = []): Simulation {
  const { parts, wires } = robotAfter(ROBOT_010_LESSONS, n);
  const sim = robotSimulation(robotCircuit(parts, wires.filter(([a, b]) => !drop.includes(a) && !drop.includes(b))));
  startSketches(sim, "0.1.0", ROBOT_010_LESSONS[n - 1].runs);
  return sim;
}
const out = (s: Simulation) => s.serialOf("mega").split("\n");

describe("each lesson's test passes on the robot as built so far", () => {
  it("lesson 1: the meter points read the battery and both 5 V converters", () => {
    const { parts, wires } = robotAfter(ROBOT_010_LESSONS, 1);
    const sim = robotSimulation(robotCircuit(parts, wires));
    for (const m of ROBOT_010_LESSONS[0].meter!) {
      const v = sim.signal(m.at).v ?? 0;
      expect(v, m.label).toBeGreaterThanOrEqual(m.range[0]);
      expect(v, m.label).toBeLessThanOrEqual(m.range[1]);
    }
  });

  it("lesson 2: mega_battery says OK", () => {
    const s = lessonRun(2);
    s.advance(1200);
    expect(out(s)).toContain("Battery: 7.80 V  OK");
  });

  it("lesson 3: colours in order, three notes, each press printed once with its colour and beep", () => {
    const s = lessonRun(3);
    s.advance(100);
    expect(s.state<PixelState>("ws2812")).toMatchObject({ r: 61, g: 0, b: 0 }); // red at brightness 60
    s.advance(3000);
    expect(out(s)).toEqual(expect.arrayContaining(["LED red", "LED green", "LED blue", "LED white", "Speaker: 3 notes", "Press the buttons..."]));
    s.device<PushButton>("pushbutton-2").press(true);
    s.advance(50);
    expect(s.state<PixelState>("ws2812")).toMatchObject({ r: 0, g: 61, b: 0 });
    expect(s.state<{ hz: number }>("speaker").hz).toBe(660);
    s.advance(500); // still held: printed once
    s.device<PushButton>("pushbutton-2").press(false);
    s.advance(100);
    expect(out(s).filter((l) => l === "pressed OK")).toHaveLength(1);
    expect(s.state<PixelState>("ws2812").g).toBe(0);
  });

  it("lesson 3: no beep without the transistor's emitter wire", () => {
    const s = lessonRun(3, ["bb2:TN13"]);
    s.advance(3000); // after the start-up colours and notes
    s.device<PushButton>("pushbutton-1").press(true);
    s.advance(50);
    expect(out(s)).toContain("pressed LEFT");
    expect(s.state<{ hz: number }>("speaker").hz).toBe(0);
  });

  it("lesson 4: the servo sweeps, centres at 90, then goes to a typed angle", () => {
    const s = lessonRun(4);
    s.advance(2600);
    expect(out(s)).toContain("At 90. Type an angle 0-180:");
    s.advance(300);
    expect(s.state<ServoState>("servo").angle).toBeCloseTo(90, 0);
    s.sendSerial("mega", "45\n");
    s.advance(300);
    expect(out(s)).toContain("-> 45");
    expect(s.state<ServoState>("servo").angle).toBeCloseTo(45, 0);
  });
});
