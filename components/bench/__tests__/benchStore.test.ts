import { describe, expect, it } from "vitest";
import { BenchStore } from "../benchStore";
import { FREE } from "@/lib/bench/free";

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

    s.removePart("uno"); // the Uno stays
    expect(s.getSnapshot().parts[0].id).toBe("uno");
  });

  it("stops at the limit, and only one breadboard", () => {
    const s = new BenchStore("lesson01_blink");
    s.setLesson(FREE);
    s.addPart("breadboard");
    expect(s.getSnapshot().notice).toMatch(/already one/);
    for (let i = 0; i < 5; i++) s.addPart("buzzer");
    expect(s.getSnapshot().parts.filter((p) => p.partId === "buzzer")).toHaveLength(4);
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
