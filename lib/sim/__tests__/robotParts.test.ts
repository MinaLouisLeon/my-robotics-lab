import { describe, expect, it } from "vitest";
import { Circuit, type PinRef } from "../circuit";
import { getPart, PARTS } from "../parts";
import { ROBOT_PARTS } from "../robotParts";
import { ROBOT_010_PARTS, ROBOT_010_WIRES } from "../../assembly/robot010";

const codes = (c: Circuit) => c.check().map((i) => `${i.level}:${i.code}`);
const wire = (c: Circuit, pairs: [string, string][]) => {
  for (const [a, b] of pairs) {
    const why = c.whyNot(a as PinRef, b as PinRef);
    if (why) throw new Error(`${a} → ${b}: ${why}`);
    c.connect(a as PinRef, b as PinRef);
  }
};

const plug = (board: string, holes: Record<string, string>) => ({ board, holes });
const ROBOT = ROBOT_010_PARTS;
const ROBOT_WIRES = ROBOT_010_WIRES;

describe("robot parts", () => {
  it("every robot part has unique pin ids and is found by getPart", () => {
    for (const p of ROBOT_PARTS) {
      expect(getPart(p.id)).toBe(p);
      expect(new Set(p.pins.map((x) => x.id)).size).toBe(p.pins.length);
    }
  });

  it("stays out of the course's parts tray", () => {
    for (const p of ROBOT_PARTS) expect(PARTS.some((x) => x.id === p.id)).toBe(false);
  });

  it("the Mega has 54 digital pins, 16 analog inputs, I²C on D20 / D21", () => {
    const mega = getPart("mega");
    expect(mega.pins.filter((p) => p.kind === "digital")).toHaveLength(54);
    expect(mega.pins.filter((p) => p.kind === "analog")).toHaveLength(16);
    expect(mega.pins.find((p) => p.i2c === "SDA")?.id).toBe("D20");
    expect(mega.pins.find((p) => p.i2c === "SCL")?.id).toBe("D21");
  });
});

describe("the whole 0.1.0 robot", () => {
  it("wires up with no problems at all", () => {
    const c = new Circuit(ROBOT);
    wire(c, ROBOT_WIRES);
    expect(c.check()).toEqual([]);
  });

  it("joins every GND into one net", () => {
    const c = new Circuit(ROBOT);
    wire(c, ROBOT_WIRES);
    for (const r of ["esp32:GND", "uno:GND2", "mega:GND4", "mini560-body:OUT-", "gyro:AD0"] as PinRef[]) expect(c.connected("battery:-", r)).toBe(true);
    expect(c.connected("mini560-body:OUT+", "mini560-brain:OUT+")).toBe(false);
  });
});

describe("robot wiring checks", () => {
  it("the TFT shield covers the Uno except D0, D1, RESET, VIN and two GND", () => {
    const c = new Circuit([{ id: "uno", partId: "uno-screen" }, { id: "tft", partId: "tft", on: "uno" }, { id: "mega", partId: "mega" }]);
    expect(c.whyNot("mega:D2", "uno:D5")).toMatch(/under the 2.4" TFT shield/);
    expect(c.whyNot("mega:D16", "uno:D0")).toBeNull();
    expect(c.whyNot("mega:D40", "uno:RESET")).toBeNull();
    expect(() => c.addPart({ id: "tft-2", partId: "tft", on: "uno" })).toThrow(/already has a shield/);
    expect(() => new Circuit([{ id: "tft", partId: "tft" }])).toThrow(/pressed onto/);
    c.removePart("uno");
    expect(c.partList.map((p) => p.id)).toEqual(["mega"]);
  });

  it("two supplies on one wire", () => {
    const c = new Circuit([{ id: "mega", partId: "mega" }, { id: "battery", partId: "battery" }]);
    wire(c, [["mega:5V", "battery:+"]]);
    expect(codes(c)).toContain("error:two-supplies");
  });

  it("the brain's 5 V input on the battery is too high, the Mega's VIN on 5 V too low", () => {
    const c = new Circuit([{ id: "esp32", partId: "esp32" }, { id: "battery", partId: "battery" }, { id: "mega", partId: "mega" }, { id: "uno", partId: "uno-screen" }]);
    wire(c, [
      ["battery:+", "esp32:5V"],
      ["uno:5V", "mega:VIN"],
    ]);
    expect(codes(c)).toContain("error:voltage-high");
    expect(codes(c)).toContain("warning:voltage-low");
  });

  it("a servo on the battery is too high", () => {
    const c = new Circuit([{ id: "servo", partId: "servo" }, { id: "battery", partId: "battery" }]);
    wire(c, [["battery:+", "servo:VCC"]]);
    expect(codes(c)).toContain("error:voltage-high");
  });

  it("the Mega's 5 V TX straight into the brain's RX: needs the divider", () => {
    const c = new Circuit([{ id: "esp32", partId: "esp32" }, { id: "mega", partId: "mega" }]);
    wire(c, [["mega:D14", "esp32:RX"]]);
    expect(c.check().find((i) => i.code === "logic-level")?.message).toMatch(/3.3 V pin.*1 kΩ \/ 2 kΩ divider/);
  });

  it("the brain's TX straight into the Mega is fine (3.3 V is a HIGH for the Mega)", () => {
    const c = new Circuit([{ id: "esp32", partId: "esp32" }, { id: "mega", partId: "mega" }]);
    wire(c, [["esp32:TX", "mega:D15"]]);
    expect(c.check()).toEqual([]);
  });

  it("a motor on a board pin, on the battery, and a driver output on a pin", () => {
    const c = new Circuit([
      { id: "mega", partId: "mega" },
      { id: "motor", partId: "motor" },
      { id: "motor-2", partId: "motor" },
      { id: "battery", partId: "battery" },
      { id: "bb", partId: "breadboard830" },
      { id: "mx1508", partId: "mx1508", plug: plug("bb", { MA1: "C11", MA2: "C12", MB1: "C13", MB2: "C14", IN1: "G11", IN2: "G12", IN3: "G13", IN4: "G14" }) },
    ]);
    wire(c, [
      ["mega:D4", "motor:1"],
      ["battery:+", "motor-2:1"],
      ["bb:A11", "mega:D5"],
    ]);
    expect(codes(c)).toEqual(expect.arrayContaining(["error:motor-pin", "warning:motor-pin", "error:motor-output"]));
  });

  it("a reversed 470 µF capacitor", () => {
    const c = new Circuit([{ id: "bb", partId: "breadboard830" }, { id: "cap470", partId: "cap470", plug: plug("bb", { "-": "TP1", "+": "TN1" }) }, { id: "battery", partId: "battery" }]);
    wire(c, [
      ["battery:+", "bb:TP2"],
      ["battery:-", "bb:TN2"],
    ]);
    expect(codes(c).filter((x) => x === "error:cap-reversed")).toHaveLength(2);
  });

  it("the gyro on the wrong Mega pins names D20 / D21", () => {
    const c = new Circuit([
      { id: "mega", partId: "mega" },
      { id: "bb", partId: "breadboard830" },
      { id: "gyro", partId: "gyro", plug: plug("bb", { VCC: "A5", GND: "A6", SCL: "A7", SDA: "A8", XDA: "A9", XCL: "A10", AD0: "A11", INT: "A12" }) },
    ]);
    wire(c, [
      ["bb:B8", "mega:A4"],
      ["bb:B5", "mega:5V"],
      ["bb:B6", "mega:GND1"],
    ]);
    expect(c.check().find((i) => i.code === "i2c-pin")?.message).toBe("GY-521 SDA only works on the Mega's SDA pin (D20).");
  });

  it("names robot pins for people", () => {
    const c = new Circuit([{ id: "mega", partId: "mega" }, { id: "bb2", partId: "breadboard830" }, { id: "r1k-brain", partId: "r1k" }, { id: "esp32", partId: "esp32" }]);
    expect(c.describe("mega:GND3")).toBe("Mega GND");
    expect(c.describe("mega:D14")).toBe("Mega D14");
    expect(c.describe("esp32:RX")).toBe("ESP32 module RX");
    expect(c.describe("bb2:TP4")).toBe("Breadboard + rail (top), hole 4");
    expect(c.describe("r1k-brain:2")).toBe("Resistor 1 kΩ brain 2");
  });

  it("messages say 'a board pin' once other boards are on the bench", () => {
    const c = new Circuit([{ id: "mega", partId: "mega" }, { id: "pir", partId: "pir" }]);
    wire(c, [["pir:OUT", "mega:5V"]]);
    expect(c.check().find((i) => i.code === "output-to-power")?.message).toMatch(/wire it to a board pin/);
  });

  it("names robot pins for people (legs too)", () => {
    const c = new Circuit([{ id: "bb", partId: "breadboard830" }, { id: "r1k", partId: "r1k", plug: plug("bb", { "1": "A1", "2": "A5" }) }]);
    expect(c.holeOf("r1k:1")).toBe("bb:A1");
    expect(c.legAt("bb:A5")).toBe("r1k:2");
  });
});

describe("legs in breadboard holes", () => {
  const bench = () => new Circuit([{ id: "bb", partId: "breadboard830" }, { id: "mega", partId: "mega" }, { id: "2n2222", partId: "2n2222" }, { id: "r1k", partId: "r1k" }]);

  it("a leg in a hole is connected to its column with no wire", () => {
    const c = bench();
    expect(c.plugIn("r1k", plug("bb", { "1": "A1", "2": "A5" }))).toBe(true);
    wire(c, [["mega:D41", "bb:E1"]]);
    expect(c.connected("mega:D41", "r1k:1")).toBe(true);
    expect(c.connected("mega:D41", "r1k:2")).toBe(false);
  });

  it("a leg takes no jumper, and a hole with a leg takes no wire", () => {
    const c = bench();
    expect(c.whyNot("mega:D41", "r1k:1")).toMatch(/is a leg: plug the Resistor 1 kΩ into the breadboard/);
    c.plugIn("r1k", plug("bb", { "1": "A1", "2": "A5" }));
    expect(c.whyNot("mega:D41", "bb:A1")).toMatch(/already has the Resistor 1 kΩ's leg in it/);
    expect(c.plugIn("2n2222", plug("bb", { E: "A1", B: "A2", C: "A3" }))).toBe(false);
  });

  it("a fixed footprint fits as drawn or turned half round, nowhere else", () => {
    const c = bench();
    expect(c.whyNotPlug("2n2222", plug("bb", { E: "A10", B: "A11", C: "A12" }))).toBeNull();
    expect(c.whyNotPlug("2n2222", plug("bb", { E: "A12", B: "A11", C: "A10" }))).toBeNull();
    expect(c.whyNotPlug("2n2222", plug("bb", { E: "A10", B: "A12", C: "A14" }))).toMatch(/do not match/);
    expect(c.whyNotPlug("2n2222", plug("bb", { E: "TP1", B: "TP2", C: "TP3" }))).toMatch(/middle holes/);
  });

  it("bendable legs reach only so far", () => {
    const c = bench();
    expect(c.whyNotPlug("r1k", plug("bb", { "1": "A1", "2": "A13" }))).toBeNull();
    expect(c.whyNotPlug("r1k", plug("bb", { "1": "A1", "2": "A30" }))).toMatch(/do not reach/);
  });

  it("both legs of a resistor in one column: a warning", () => {
    const c = bench();
    c.plugIn("r1k", plug("bb", { "1": "A3", "2": "D3" }));
    expect(codes(c)).toContain("warning:legs-joined");
  });

  it("taking a breadboard away unplugs its parts", () => {
    const c = bench();
    c.plugIn("r1k", plug("bb", { "1": "A1", "2": "A5" }));
    c.removePart("bb");
    expect(c.partList.find((p) => p.id === "r1k")?.plug).toBeUndefined();
  });
});
