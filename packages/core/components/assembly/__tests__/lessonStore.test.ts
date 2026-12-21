import { describe, expect, it } from "vitest";
import { ROBOT_010_LESSONS } from "../../../lib/assembly/robot010";
import { LessonStore } from "../lessonStore";

describe("an assembly lesson on the bench", () => {
  it("starts with the earlier lessons built and this lesson's small parts still to plug in", () => {
    const s = new LessonStore(ROBOT_010_LESSONS, 3).getSnapshot();
    expect(s.floating.map((p) => p.id)).toContain("ws2812");
    expect(s.circuit.partList.some((p) => p.id === "r10k")).toBe(true); // from lesson 2
    expect(s.circuit.partList.some((p) => p.id === "servo")).toBe(false); // lesson 4
    expect(s.ready).toBe(false);
  });

  it("ticks a wire step for any hole of the right strip, clicked in either order", () => {
    const store = new LessonStore(ROBOT_010_LESSONS, 2);
    store.plug("r10k");
    store.plug("r4k7");
    store.clickPin("bb1:D55"); // same column half as B55
    store.clickPin("mega:A15");
    const s = store.getSnapshot();
    expect(s.done.slice(0, 3)).toEqual([true, true, true]);
    expect(s.ready).toBe(true);
  });

  it("refuses a second wire in a taken pin and says why", () => {
    const store = new LessonStore(ROBOT_010_LESSONS, 2);
    store.clickPin("mega:VIN"); // already wired in lesson 1
    store.clickPin("bb1:A30");
    expect(store.getSnapshot().notice).toBeTruthy();
  });

  it("builds the whole lesson for you, with no wiring error", () => {
    for (const l of ROBOT_010_LESSONS) {
      const store = new LessonStore(ROBOT_010_LESSONS, l.n);
      store.doAll();
      const s = store.getSnapshot();
      expect(s.ready, l.id).toBe(true);
      expect(s.floating).toEqual([]);
    }
  });

  it("lets you remove your own wire but not an earlier lesson's", () => {
    const store = new LessonStore(ROBOT_010_LESSONS, 4);
    store.doAll();
    store.removeWire("servo:SIG", "mega:D31");
    expect(store.getSnapshot().ready).toBe(false);
    store.removeWire("mega:VIN", "bb1:TP5");
    expect(store.getSnapshot().circuit.connected("mega:VIN", "bb1:TP5")).toBe(true);
  });
});
