import { describe, expect, it } from "vitest";
import { BenchStore } from "../benchStore";
import { FREE } from "../../../lib/bench/free";

describe("bench store: free build", () => {
  it("starts with the Uno and the breadboard, adds and removes parts", () => {
    const s = new BenchStore("lesson01_blink");
    s.setLesson(FREE);
    expect(s.getSnapshot().parts.map((p) => p.id)).toEqual(["uno", "breadboard"]);

    s.addPart("led");
    s.addPart("led");
    const snap = s.getSnapshot();
    expect(snap.parts.map((p) => p.id)).toEqual(["uno", "breadboard", "led", "led-2"]);
    expect(snap.selectedPart).toBe("led-2");
    const [a, b] = [snap.parts[2].at, snap.parts[3].at];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.5); // not on top of each other

    s.clickPin("uno:D13");
    s.clickPin("led-2:SIG");
    expect(s.getSnapshot().wires).toHaveLength(1);
    s.selectPart("led-2");
    s.removeSelected();
    expect(s.getSnapshot().parts.map((p) => p.id)).toEqual(["uno", "breadboard", "led"]);
    expect(s.getSnapshot().wires).toHaveLength(0);

    s.removePart("uno"); // the Uno can go too now (plan W11, B5)
    expect(s.getSnapshot().parts.map((p) => p.id)).toEqual(["breadboard", "led"]);
  });

  it("stops at the limit: one of each board, four of the rest", () => {
    const s = new BenchStore("lesson01_blink");
    s.setLesson(FREE);
    s.addPart("uno");
    expect(s.getSnapshot().notice).toMatch(/already one/);
    for (let i = 0; i < 5; i++) s.addPart("breadboard");
    expect(s.getSnapshot().parts.filter((p) => p.partId === "breadboard")).toHaveLength(4);
    for (let i = 0; i < 5; i++) s.addPart("buzzer");
    expect(s.getSnapshot().parts.filter((p) => p.partId === "buzzer")).toHaveLength(4);
  });

  it("robot parts: the mat grows, the screen goes on the Uno, legs snap into the 830 board", () => {
    const s = new BenchStore("lesson01_blink");
    s.setLesson(FREE);
    s.clearBuild();
    const small = s.getSnapshot().mat;
    s.addPart("mega");
    expect(s.getSnapshot().mat.w).toBeGreaterThan(small.w);
    s.addPart("tft");
    expect(s.getSnapshot().parts.find((p) => p.id === "tft")?.on).toBe("uno");
    s.addPart("breadboard830");
    s.addPart("gyro");
    const bb = s.getSnapshot().parts.find((p) => p.id === "breadboard830")!.at;
    s.movePart("gyro", bb.x, bb.z);
    s.endDrag();
    expect(s.getSnapshot().parts.find((p) => p.id === "gyro")?.plug?.board).toBe("breadboard830");
    // pulled out again: it lies on the mat
    s.movePart("gyro", bb.x, bb.z + 12);
    expect(s.getSnapshot().parts.find((p) => p.id === "gyro")?.plug).toBeUndefined();
    // the Uno goes, its shield with it
    s.removePart("uno");
    expect(s.getSnapshot().parts.some((p) => p.id === "tft")).toBe(false);
  });

  it("keeps the free build and the lesson bench apart", () => {
    const s = new BenchStore("lesson01_blink");
    s.clickPin("uno:D13");
    s.clickPin("led:SIG");
    s.setLesson(FREE);
    s.addPart("servo");
    s.setLesson("lesson01_blink");
    expect(s.getSnapshot().parts.map((p) => p.id)).toEqual(["uno", "led"]);
    expect(s.getSnapshot().wires).toHaveLength(1); // the lesson's wire is back
    s.setLesson(FREE);
    expect(s.getSnapshot().parts.map((p) => p.id)).toContain("servo");
  });

  it("tidy lays extra parts out without piling them on the Uno", () => {
    const s = new BenchStore("lesson01_blink");
    s.setLesson(FREE);
    for (let i = 0; i < 3; i++) s.addPart("led");
    s.resetLayout();
    const at = s.getSnapshot().parts.map((p) => `${p.at.x},${p.at.z}`);
    expect(new Set(at).size).toBe(at.length);
  });

  it("adds and removes wires from the keyboard, with the same messages as clicks", () => {
    const s = new BenchStore("lesson03_buttons");
    expect(s.connectPins("uno:D13", "led:SIG")).toBe(true);
    expect(s.getSnapshot().notice).toBe("Wire added: Uno D13 → 5 mm LED module SIG.");
    expect(s.connectPins("uno:D13", "button:OUT")).toBe(false);
    expect(s.getSnapshot().notice).toMatch(/Uno D13 already has a wire/);
    expect(s.connectPins("uno:5V", "breadboard:BP3")).toBe(true);
    expect(s.getSnapshot().notice).toBe("Wire added: Uno 5V → Breadboard + rail (bottom), hole 3.");
    const id = s.getSnapshot().wires[0].id;
    s.removeWire(id);
    expect(s.getSnapshot().wires).toHaveLength(1);
  });

  it("a failed click keeps the wire picked up", () => {
    const s = new BenchStore("lesson03_buttons");
    s.connectPins("uno:D13", "led:SIG");
    s.clickPin("uno:D2");
    s.clickPin("led:SIG"); // taken
    expect(s.getSnapshot().pending).toBe("uno:D2");
    s.clickPin("button:OUT");
    expect(s.getSnapshot().pending).toBeNull();
    expect(s.getSnapshot().wires).toHaveLength(2);
  });
});

describe("bench store: picking a wire by its end", () => {
  it("a click on a wired pin picks the wire; Move this end puts that end on the next pin", () => {
    const s = new BenchStore("lesson03_buttons");
    expect(s.connectPins("uno:D13", "led:SIG")).toBe(true);
    s.clickPin("led:SIG");
    const snap = s.getSnapshot();
    expect(snap.selectedWire).toBe(snap.wires[0].id);
    expect(snap.selectedEnd).toBe("led:SIG");
    s.moveSelectedEnd();
    expect(s.getSnapshot().moving).toBe("led:SIG");
    s.clickPin("button:OUT");
    const w = s.getSnapshot().wires;
    expect(w).toHaveLength(1);
    expect([w[0].a, w[0].b].sort()).toEqual(["button:OUT", "uno:D13"]);
  });

  it("a move that is not allowed keeps the wire where it was", () => {
    const s = new BenchStore("lesson03_buttons");
    s.connectPins("uno:D13", "led:SIG");
    s.connectPins("uno:D12", "button:OUT");
    s.clickPin("led:SIG");
    s.moveSelectedEnd();
    s.clickPin("button:OUT"); // already has a wire
    const ends = s.getSnapshot().wires.map((x) => [x.a, x.b].sort().join(" "));
    expect(ends).toContain("led:SIG uno:D13");
    expect(s.getSnapshot().notice).toMatch(/already has a wire/);
  });
});
