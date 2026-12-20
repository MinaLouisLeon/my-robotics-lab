import { describe, expect, it } from "vitest";
import { Circuit } from "../circuit";

const bench = (...ids: string[]) => new Circuit(["uno", ...ids].map((id) => ({ id, partId: id })));
const codes = (c: Circuit) => c.check().map((i) => `${i.level}:${i.code}`);

describe("Circuit wires", () => {
  it("adds and removes wires, ignoring self and duplicate wires", () => {
    const c = bench("led");
    expect(c.connect("uno:D13", "led:SIG")).not.toBeNull();
    expect(c.connect("led:SIG", "uno:D13")).toBeNull(); // same wire the other way
    expect(c.connect("uno:D13", "uno:D13")).toBeNull();
    expect(c.wires).toHaveLength(1);
    c.disconnect(c.wires[0].id);
    expect(c.wires).toHaveLength(0);
  });

  it("rejects pins that do not exist", () => {
    const c = bench("led");
    expect(() => c.connect("uno:D14", "led:SIG")).toThrow();
    expect(() => c.connect("uno:D13", "servo:SIG")).toThrow();
  });

  it("treats the Uno's three GND pins as one", () => {
    const c = bench("led");
    c.connect("uno:GND3", "led:GND");
    expect(c.connected("uno:GND1", "led:GND")).toBe(true);
  });

  it("removes a part's wires with the part", () => {
    const c = bench("led", "buzzer");
    c.connect("uno:D13", "led:SIG");
    c.connect("uno:D4", "buzzer:SIG");
    c.removePart("led");
    expect(c.wires.map((w) => w.b)).toEqual(["buzzer:SIG"]);
  });

  it("saves and loads", () => {
    const c = bench("led");
    c.connect("uno:D13", "led:SIG");
    const copy = Circuit.fromJSON(JSON.parse(JSON.stringify(c.toJSON())));
    expect(copy.connected("uno:D13", "led:SIG")).toBe(true);
  });
});

describe("Circuit checks", () => {
  it("finds no problem in a correct circuit", () => {
    const c = bench("led", "button");
    c.connect("uno:D13", "led:SIG");
    c.connect("uno:GND1", "led:GND");
    c.connect("uno:5V", "button:VCC");
    c.connect("uno:GND2", "button:GND");
    c.connect("uno:D2", "button:OUT");
    expect(c.check()).toEqual([]);
  });

  it("finds a short circuit: 5V to GND", () => {
    const c = bench();
    c.connect("uno:5V", "uno:GND1");
    expect(codes(c)).toContain("error:short");
  });

  it("finds a short through a part: VCC and GND of the same part on 5V and GND swapped", () => {
    const c = bench("pot");
    c.connect("uno:5V", "pot:VCC");
    c.connect("pot:VCC", "uno:GND1");
    expect(codes(c)).toContain("error:short");
  });

  it("finds VCC wired to GND", () => {
    const c = bench("button");
    c.connect("uno:GND1", "button:VCC");
    c.connect("uno:D2", "button:OUT");
    expect(codes(c)).toContain("error:vcc-to-gnd");
  });

  it("finds a part's GND wired to 5V", () => {
    const c = bench("led");
    c.connect("uno:5V", "led:GND");
    expect(codes(c)).toContain("error:gnd-to-power");
  });

  it("finds an output wired to power", () => {
    const c = bench("pot");
    c.connect("uno:5V", "pot:OUT");
    expect(codes(c)).toContain("error:output-to-power");
  });

  it("finds two outputs on one wire", () => {
    const c = bench("button", "pot");
    c.connect("uno:D2", "button:OUT");
    c.connect("uno:D2", "pot:OUT");
    expect(codes(c)).toContain("error:two-outputs");
  });

  it("warns about a part with no power", () => {
    const c = bench("button");
    c.connect("uno:D2", "button:OUT");
    const issues = c.check();
    expect(issues.map((i) => i.code)).toEqual(["no-power", "no-power"]);
    expect(issues.every((i) => i.level === "warning")).toBe(true);
  });

  it("warns about a Uno pin wired straight to 5V", () => {
    const c = bench();
    c.connect("uno:D7", "uno:5V");
    expect(codes(c)).toEqual(["warning:pin-to-power"]);
  });

  it("checks I²C pins", () => {
    const c = bench("oled");
    c.connect("uno:A3", "oled:SDA");
    expect(codes(c)).toContain("error:i2c-pin");
    c.clearWires();
    c.connect("uno:A4", "oled:SDA");
    c.connect("uno:A5", "oled:SCL");
    c.connect("uno:5V", "oled:VCC");
    c.connect("uno:GND1", "oled:GND");
    expect(c.check()).toEqual([]);
  });

  it("lists errors before warnings", () => {
    const c = bench("button");
    c.connect("uno:D2", "button:OUT");
    c.connect("uno:5V", "uno:GND1");
    expect(c.check()[0].level).toBe("error");
  });
});
