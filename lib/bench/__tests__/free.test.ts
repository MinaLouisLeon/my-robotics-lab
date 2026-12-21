import { describe, expect, it } from "vitest";
import { findSpot, freeMat, instanceNumber, maxOf, nextInstanceId, snapPlug, TRAY_PARTS } from "../free";
import { HOME, MAT, type Placement } from "../layout";
import { footprintOf } from "../pins";
import { ROBOT_MAT } from "../robotLayout";
import type { PartInstance } from "../../sim/circuit";
import { Circuit } from "../../sim/circuit";
import { createDevices, type LedState } from "../../sim/devices";
import { Simulation } from "../../sim/runtime";
import { behaviourFor } from "../../course/behaviours";
import { wiringProgress } from "../../course/wiring";

function rect(partId: string, p: Placement) {
  const f = footprintOf(partId);
  const [w, d] = p.rot % 2 === 0 ? [f.w, f.d] : [f.d, f.w];
  return [p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2];
}

describe("free build", () => {
  it("the first of a part keeps the part id; later ones are numbered, and freed ids come back", () => {
    const parts = [{ id: "uno", partId: "uno" }];
    expect(nextInstanceId(parts, "led")).toBe("led");
    parts.push({ id: "led", partId: "led" });
    expect(nextInstanceId(parts, "led")).toBe("led-2");
    parts.push({ id: "led-2", partId: "led" });
    expect(nextInstanceId(parts, "led")).toBe("led-3");
    expect(nextInstanceId(parts.filter((p) => p.id !== "led"), "led")).toBe("led");
    expect(instanceNumber("led-2", "led")).toBe("2");
    expect(instanceNumber("hcsr04", "hcsr04")).toBe("");
  });

  it("names a second part with its number", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "led", partId: "led" },
      { id: "led-2", partId: "led" },
    ]);
    expect(c.describe("led:SIG")).toBe("5 mm LED module SIG");
    expect(c.describe("led-2:SIG")).toBe("5 mm LED module 2 SIG");
  });

  it("puts new parts where nothing else is", () => {
    const taken: { partId: string; at: Placement }[] = [
      { partId: "uno", at: HOME.uno },
      { partId: "breadboard", at: HOME.breadboard },
    ];
    for (const partId of [...TRAY_PARTS.filter((p) => p !== "breadboard" && p !== "uno"), "led", "led", "servo", "hcsr04"]) {
      const at = findSpot(partId, taken, ROBOT_MAT);
      const r = rect(partId, at);
      for (const t of taken) {
        const o = rect(t.partId, t.at);
        const overlap = r[0] < o[2] && o[0] < r[2] && r[1] < o[3] && o[1] < r[3];
        expect(overlap, `${partId} at ${JSON.stringify(at)} on ${t.partId}`).toBe(false);
      }
      taken.push({ partId, at });
    }
  });

  it("removing a part takes its wires with it", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "led", partId: "led" },
      { id: "led-2", partId: "led" },
    ]);
    c.connect("uno:D13", "led-2:SIG");
    c.connect("uno:GND1", "led:GND");
    c.removePart("led-2");
    expect(c.wires.map((w) => [w.a, w.b])).toEqual([["uno:GND1", "led:GND"]]);
  });

  it("two LEDs on one Uno pin, through the breadboard, both blink with lesson 1's sketch", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "breadboard", partId: "breadboard" },
      { id: "led", partId: "led" },
      { id: "led-2", partId: "led" },
    ]);
    c.connect("uno:D13", "breadboard:A5");
    c.connect("breadboard:B5", "led:SIG");
    c.connect("breadboard:C5", "led-2:SIG");
    c.connect("uno:GND1", "breadboard:BN1");
    c.connect("breadboard:BN2", "led:GND");
    c.connect("breadboard:BN3", "led-2:GND");
    expect(c.check().filter((i) => i.level === "error")).toEqual([]);
    // the sketch's wiring list counts as done: the first LED has the id it expects
    expect(wiringProgress(c, "lesson01_blink").complete).toBe(true);

    const s = new Simulation(c, createDevices(c));
    s.start(behaviourFor("lesson01_blink")!);
    for (let t = 0; t < 250; t += 16) s.advance(16);
    expect(s.state<LedState>("led").brightness).toBe(1);
    expect(s.state<LedState>("led-2").brightness).toBe(1);
  });

  it("a sketch whose parts are missing is not ready", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "led-2", partId: "led" },
    ]);
    c.connect("uno:D13", "led-2:SIG");
    expect(wiringProgress(c, "lesson01_blink").complete).toBe(false);
  });

  it("offers every board and part, one of each board", () => {
    for (const id of ["uno", "mega", "esp32", "breadboard830", "tft", "mx1508", "motor", "gyro", "led"]) expect(TRAY_PARTS).toContain(id);
    expect(TRAY_PARTS).not.toContain("uno-screen");
    expect(new Set(TRAY_PARTS).size).toBe(TRAY_PARTS.length);
    expect(maxOf("mega")).toBe(1);
    expect(maxOf("breadboard830")).toBe(4);
  });

  it("the mat grows when a robot part comes on the bench", () => {
    expect(freeMat([{ partId: "uno" }, { partId: "led" }])).toBe(MAT);
    expect(freeMat([{ partId: "uno" }, { partId: "mega" }])).toBe(ROBOT_MAT);
  });

  it("a dropped part snaps its legs into the free holes nearest the drop, never on another part", () => {
    const at: Record<string, Placement> = { bb: { x: 0, z: 0, rot: 0 } };
    const placementOf = (id: string) => at[id] ?? { x: 50, z: 50, rot: 0 };
    const parts: PartInstance[] = [{ id: "bb", partId: "breadboard830" }];
    const first = snapPlug({ id: "gyro", partId: "gyro" }, { x: 0, z: 0.5, rot: 0 }, parts, [], placementOf);
    expect(first?.board).toBe("bb");
    expect(Object.keys(first!.holes).length).toBe(8);
    parts.push({ id: "gyro", partId: "gyro", plug: first! });
    // a second one dropped in the same spot goes beside it
    const second = snapPlug({ id: "gyro-2", partId: "gyro" }, { x: 0, z: 0.5, rot: 0 }, parts, [], placementOf);
    expect(second).not.toBeNull();
    const used = new Set(Object.values(first!.holes));
    expect(Object.values(second!.holes).some((h) => used.has(h))).toBe(false);
    // off the board: nothing
    expect(snapPlug({ id: "x", partId: "gyro" }, { x: 30, z: 0, rot: 0 }, parts, [], placementOf)).toBeNull();
    // parts with no legs never snap
    expect(snapPlug({ id: "l", partId: "led" }, { x: 0, z: 0, rot: 0 }, parts, [], placementOf)).toBeNull();
  });
});
