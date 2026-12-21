import { describe, expect, it } from "vitest";
import { Circuit } from "../../sim/circuit";
import type { LedState } from "../../sim/devices";
import { freeSimulation, LESSON_SKETCH, startSketches } from "../robotSim";

describe("free build: several boards in one run", () => {
  it("a Uno lesson sketch and a Mega test sketch run together", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "mega", partId: "mega" },
      { id: "led", partId: "led" },
    ]);
    c.connect("uno:D13", "led:SIG");
    c.connect("uno:GND1", "led:GND");
    const sim = freeSimulation(c);
    expect(sim.cores.map((k) => k.id).sort()).toEqual(["mega", "uno"]);
    startSketches(sim, "0.1.0", [
      { board: "uno", sketch: `${LESSON_SKETCH}lesson01_blink` },
      { board: "mega", sketch: "mega_battery" },
    ]);
    for (let t = 0; t < 300; t += 15) sim.advance(15);
    expect(sim.state<LedState>("led").brightness).toBe(1);
    for (let t = 0; t < 1500; t += 15) sim.advance(15);
    expect(sim.serialOf("mega").length).toBeGreaterThan(0);
  });

  it("the screen shield goes on the course's Uno", () => {
    const c = new Circuit([
      { id: "uno", partId: "uno" },
      { id: "tft", partId: "tft", on: "uno" },
    ]);
    expect(c.coveredBy("uno:D13")).not.toBeNull();
    expect(() => freeSimulation(c)).not.toThrow();
  });

  it("no board on the bench: the simulator says so", () => {
    expect(() => freeSimulation(new Circuit([{ id: "led", partId: "led" }]))).toThrow(/no board/i);
  });

  it("a sketch that is not ported is refused by name", () => {
    const sim = freeSimulation(new Circuit([{ id: "uno", partId: "uno" }]));
    expect(() => startSketches(sim, "0.1.0", [{ board: "uno", sketch: `${LESSON_SKETCH}nope` }])).toThrow(/nope/);
  });
});

describe("free build: sketches per board", () => {
  it("offers each board only the sketches written for it", async () => {
    const { robotSketchesFor } = await import("../robotSim");
    expect(robotSketchesFor("mega")).toContain("mega_motors");
    expect(robotSketchesFor("mega")).toContain("link_screen_mega");
    expect(robotSketchesFor("mega").some((n) => n.startsWith("uno_") || n.startsWith("esp_"))).toBe(false);
    expect(robotSketchesFor("uno")).toEqual(["uno_tft", "uno_touch", "uno_sd", "link_screen_uno"]);
    expect(robotSketchesFor("esp32")).toEqual(["esp_identity", "esp_camera", "link_brain_esp"]);
    expect(robotSketchesFor("led")).toEqual([]);
  });
});
