import { describe, expect, it } from "vitest";
import { findSpot, instanceNumber, nextInstanceId, TRAY_PARTS } from "../free";
import { footprint, HOME, type Placement } from "../layout";
import { Circuit } from "../../sim/circuit";
import { createDevices, type LedState } from "../../sim/devices";
import { Simulation } from "../../sim/runtime";
import { behaviourFor } from "../../course/behaviours";
import { wiringProgress } from "../../course/wiring";

function rect(partId: string, p: Placement) {
  const f = footprint(partId);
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
    for (const partId of [...TRAY_PARTS.filter((p) => p !== "breadboard"), "led", "led", "servo", "hcsr04"]) {
      const at = findSpot(partId, taken);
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
});
