import { describe, expect, it } from "vitest";
import type { PinRef } from "../../sim/circuit";
import type { Simulation } from "../../sim/runtime";
import { Ultrasonic } from "../../sim/devices";
import { cFormat } from "../sketches/v010";
import { Battery, EspModule, Gyro, LineBoard, Pir, PushButton, TftScreen, type MotorState, type PixelState, type TftState } from "../devices";
import { makeLibraries } from "../libraries";
import { ROBOT_010_PARTS, ROBOT_010_WIRES } from "../robot010";
import { robotCircuit, robotSimulation, startSketches, type SketchOnBoard } from "../robotSim";

function run(runs: SketchOnBoard[], wires: [PinRef, PinRef][] = ROBOT_010_WIRES): Simulation {
  const sim = robotSimulation(robotCircuit(ROBOT_010_PARTS, wires));
  startSketches(sim, "0.1.0", runs);
  return sim;
}
const without = (...pins: string[]) => ROBOT_010_WIRES.filter(([a, b]) => !pins.includes(a) && !pins.includes(b));
const lines = (s: Simulation, board = "mega") => s.serialOf(board).split("\n");

describe("0.1.0 sketches on the simulated robot", () => {
  it("mega_battery reads the pack through the divider and says OK", () => {
    const s = run([{ board: "mega", sketch: "mega_battery" }]);
    s.advance(1500);
    expect(lines(s)).toContain("=== mega_battery ===");
    expect(lines(s)).toContain("Battery: 7.80 V  OK");
  });

  it("mega_battery sees no battery when the switch is off, and LOW when the pack is empty", () => {
    const s = run([{ board: "mega", sketch: "mega_battery" }]);
    s.device<Battery>("battery").on = false;
    s.advance(100);
    expect(lines(s)).toContain("Battery: 0.00 V  (no battery: switch off or divider not wired)");
    s.device<Battery>("battery").on = true;
    s.device<Battery>("battery").volts = 6.2;
    s.advance(1000);
    expect(s.serialOf("mega")).toMatch(/Battery: 6\.\d\d V {2}\(LOW: charge the pack\)/);
  });

  it("mega_motors waits for a command, then turns all four wheels forward, back and both ways", () => {
    const s = run([{ board: "mega", sketch: "mega_motors" }]);
    s.advance(50);
    expect(lines(s)).toContain("Lift the wheels! Commands: 1-4 pick motor, f fwd, b back, a all, s stop");
    expect(s.serialOf("mega")).toMatch(/Battery 7\.80 V -> max PWM 196/);
    const rpm = (id: string) => s.state<MotorState>(id).rpm;
    s.sendSerial("mega", "a");
    s.advance(800);
    expect(lines(s)).toContain("All forward");
    for (const m of ["motor-fl", "motor-rl", "motor-fr", "motor-rr"]) expect(rpm(m)).toBeGreaterThan(100);
    s.advance(1300); // into "All backward"
    for (const m of ["motor-fl", "motor-rl", "motor-fr", "motor-rr"]) expect(rpm(m)).toBeLessThan(-100);
    s.advance(1300); // spin left: left wheels back, right wheels forward
    expect(rpm("motor-fl")).toBeLessThan(-100);
    expect(rpm("motor-fr")).toBeGreaterThan(100);
    s.advance(3000);
    expect(lines(s)).toContain("Done");
    expect(rpm("motor-rr")).toBeCloseTo(0, 0);
  });

  it("mega_motors keeps the wheels still with the battery switched off", () => {
    const s = run([{ board: "mega", sketch: "mega_motors" }]);
    s.device<Battery>("battery").on = false;
    s.advance(50);
    s.sendSerial("mega", "1f");
    s.advance(1500);
    expect(lines(s)).toContain("Battery 0.00 V -> too low or switched off. Motors stay off.");
    expect(s.state<MotorState>("motor-fl").rpm).toBe(0);
  });

  it("the power switch cuts the circuit off the battery, and the battery stays on", () => {
    const s = run([{ board: "mega", sketch: "mega_motors" }]);
    s.setSwitch("switch", false);
    s.advance(50);
    expect(s.device<Battery>("battery").on).toBe(true);
    expect(s.signal("battery:+").v).toBeGreaterThan(7);
    expect(s.signal("switch:2").v ?? 0).toBe(0);
    s.sendSerial("mega", "1f");
    s.advance(1500);
    expect(lines(s)).toContain("Battery 0.00 V -> too low or switched off. Motors stay off.");
    expect(s.state<MotorState>("motor-fl").rpm).toBe(0);
    s.setSwitch("switch", true);
    s.advance(50);
    expect(s.signal("switch:2").v).toBeGreaterThan(7);
  });

  it("mega_motors turns only the motor picked (2 = rear-left)", () => {
    const s = run([{ board: "mega", sketch: "mega_motors" }]);
    s.advance(50);
    s.sendSerial("mega", "2b");
    s.advance(700);
    expect(lines(s)).toContain("Selected M2 rear-left");
    expect(lines(s)).toContain("M2 rear-left backward");
    expect(s.state<MotorState>("motor-rl").rpm).toBeLessThan(-100);
    expect(s.state<MotorState>("motor-fl").rpm).toBe(0);
  });

  it("link_screen_mega + link_screen_uno: reset, boot, ready, then 1000 packets echoed", () => {
    const s = run([
      { board: "uno", sketch: "link_screen_uno" },
      { board: "mega", sketch: "link_screen_mega", startAfter: 1500 },
    ]);
    for (let t = 0; t < 5500; t += 15) s.advance(15);
    const out = s.serialOf("mega");
    expect(out).toMatch(/SCREEN BOOT after 10\d\d ms/);
    expect(out).toMatch(/SCREEN READY after \d+ ms/);
    expect(out).toMatch(/1000 packets, 0 errors, 0 timeouts, \d+ ms/);
    expect(lines(s)).toContain("PASS");
    // the Uno drew its start screen and the byte count on the TFT
    const tft = s.state<TftState>("tft");
    expect(tft.on).toBe(true);
    expect(tft.pixels.some((p) => p === 0xffff)).toBe(true);
  });

  it("link_screen_mega reports the missing reset wire", () => {
    const s = run(
      [
        { board: "uno", sketch: "link_screen_uno" },
        { board: "mega", sketch: "link_screen_mega", startAfter: 1500 },
      ],
      without("mega:D40"),
    );
    s.advance(6000);
    expect(lines(s)).toContain("no SCREEN BOOT within 4 s. Check D40 -> Uno RESET, Uno D1 -> D17, GND.");
  });
});

describe("robot devices", () => {
  it("a pressed button pulls its pin to GND; the light shows the colour sent; the speaker sounds through the transistor", () => {
    const s = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    let read = -1;
    s.startOn("mega", () => {
      const led = makeLibraries(s, "mega").neoPixel(1, 39);
      return {
        *setup(a) {
          a.pinMode(33, "INPUT_PULLUP");
          led.setPixelColor(0, 0x00ff00);
          led.show();
          a.tone(41, 660);
        },
        *loop(a) {
          read = a.digitalRead(33);
          yield* a.delay(5);
        },
      };
    });
    s.advance(10);
    expect(read).toBe(1);
    s.device<PushButton>("pushbutton-1").press(true);
    s.advance(10);
    expect(read).toBe(0);
    expect(s.state<PixelState>("ws2812")).toEqual({ r: 0, g: 255, b: 0, on: true });
    expect(s.state<{ hz: number }>("speaker").hz).toBe(660);
  });

  it("the gyro answers on I²C at 0x68 only while its wires and power are there", () => {
    const check = (wires: [PinRef, PinRef][]) => {
      const s = robotSimulation(robotCircuit(ROBOT_010_PARTS, wires));
      const { Wire } = makeLibraries(s, "mega");
      Wire.beginTransmission(0x68);
      Wire.write(0x75);
      const ok = Wire.endTransmission(false);
      return ok === 0 && Wire.requestFrom(0x68, 1) === 1 ? Wire.read() : null;
    };
    expect(check(ROBOT_010_WIRES)).toBe(0x68);
    expect(check(without("mega:D21"))).toBeNull();
    expect(check(without("bb2:TP7"))).toBeNull(); // no VCC
  });

  it("the gyro reads a turn to the right as negative Z, about 131 per °/s", () => {
    const g = new Gyro("g");
    g.writeReg(0x6b, 0x01);
    g.turn = 90;
    const raw = ((g.readReg(0x47) << 8) | g.readReg(0x48)) << 16 >> 16;
    expect(raw).toBe(-90 * 131 + Gyro.BIAS_Z);
  });

  it("the servo and the sonar only work with the body's 5 V converter on", () => {
    const s = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    expect(s.ctxOf("servo").supply()).toBe(5);
    s.device<Battery>("battery").on = false;
    expect(s.ctxOf("servo").supply()).toBe(0);
  });

  it("mega_sonar prints the hand's distance, and no echo when nothing is there", () => {
    const s = run([{ board: "mega", sketch: "mega_sonar" }]);
    s.device<Ultrasonic>("hcsr04").setDistance(10);
    s.advance(300);
    expect(lines(s)).toContain("10 cm");
    s.device<Ultrasonic>("hcsr04").setDistance(null);
    s.advance(400);
    expect(lines(s)).toContain("no echo");
  });

  it("mega_sonar hears nothing when ECHO is not wired", () => {
    const s = run([{ board: "mega", sketch: "mega_sonar" }], without("hcsr04:ECHO"));
    s.device<Ultrasonic>("hcsr04").setDistance(10);
    s.advance(300);
    expect(lines(s)).not.toContain("10 cm");
    expect(lines(s)).toContain("no echo");
  });

  it("mega_line reads low over white and high over black", () => {
    const s = run([{ board: "mega", sketch: "mega_line" }]);
    s.advance(200);
    const white = lines(s).filter((l) => l.startsWith("L:")).at(-1)!;
    const [l, m, r] = white.match(/\d+/g)!.map(Number);
    expect(Math.max(l, m, r)).toBeLessThan(100);
    s.device<LineBoard>("line").set("M", true);
    s.advance(300);
    const nums = lines(s).filter((x) => x.startsWith("L:")).at(-1)!.match(/\d+/g)!.map(Number);
    expect(nums[0]).toBeLessThan(100);
    expect(nums[1]).toBeGreaterThan(800);
    expect(nums[2]).toBeLessThan(100);
  });

  it("mega_pir prints MOTION on a wave and quiet a few seconds after", () => {
    const s = run([{ board: "mega", sketch: "mega_pir" }]);
    s.advance(200);
    s.device<Pir>("pir").setMotion(true);
    s.advance(200);
    expect(s.serialOf("mega")).toMatch(/MOTION {3}\(analog (\d+)\)/);
    expect(Number(s.serialOf("mega").match(/MOTION {3}\(analog (\d+)\)/)![1])).toBeGreaterThan(600);
    s.device<Pir>("pir").setMotion(false);
    s.advance(3000);
    expect(s.serialOf("mega")).toMatch(/quiet {3}\(analog \d+\)/);
  });

  it("mega_gyro finds the chip, takes away the zero, and adds up a turn to the right as + yaw", () => {
    const s = run([{ board: "mega", sketch: "mega_gyro" }]);
    s.advance(1500);
    expect(lines(s)).toContain("WHO_AM_I = 0x68");
    expect(lines(s)).toContain("gyro Z zero = -42.00");
    expect(s.serialOf("mega")).toMatch(/accel g {2}x:0\.00 y:0\.00 z:1\.00 {3}yaw:-?0\.0 {3}temp:24\.0 C/);
    s.device<Gyro>("gyro").turn = 90;
    s.advance(1000);
    s.device<Gyro>("gyro").turn = 0;
    s.advance(500);
    const yaw = Number(lines(s).filter((l) => l.startsWith("accel")).at(-1)!.match(/yaw:(-?[\d.]+)/)![1]);
    expect(yaw).toBeGreaterThan(85);
    expect(yaw).toBeLessThan(95);
  });

  it("mega_gyro says FAIL when SDA is not wired", () => {
    const s = run([{ board: "mega", sketch: "mega_gyro" }], without("mega:D20"));
    s.advance(200);
    expect(lines(s)).toContain("FAIL: no answer at 0x68. Check VCC/GND, SDA D20, SCL D21, AD0 -> GND.");
  });

  const tft = (s: Simulation) => s.device<TftScreen>("tft");

  it("uno_tft reads the ID, fills five colours in order and draws the test card upright", () => {
    const s = run([{ board: "uno", sketch: "uno_tft" }]);
    s.advance(100);
    expect(lines(s, "uno")).toContain("TFT ID = 0x9341");
    expect(lines(s, "uno")).toContain("Size: 320 x 240");
    expect(tft(s).pixels[120 * 320 + 160]).toBe(0xf800); // red first
    s.advance(3200);
    const fills = lines(s, "uno").filter((l) => l.startsWith("fill "));
    expect(fills).toEqual(["fill red", "fill green", "fill blue", "fill white", "fill black"]);
    expect(lines(s, "uno")).toContain("Done: check the test card.");
    const px = (x: number, y: number) => tft(s).pixels[y * 320 + x];
    expect(px(15, 15)).toBe(0xf800);
    expect(px(85, 15)).toBe(0x07e0);
    expect(px(155, 15)).toBe(0x001f);
    expect(px(0, 120)).toBe(0xffff); // the frame
    expect(px(300, 120)).toBe(0x0000);
  });

  it("uno_touch finds the two plates, then prints raw values only while pressed", () => {
    const s = run([{ board: "uno", sketch: "uno_touch" }]);
    s.advance(200);
    const out = lines(s, "uno");
    const plates = out.filter((l) => l.startsWith("plate "));
    expect(plates).toHaveLength(2);
    expect(plates[0]).toMatch(/^plate 1: A2 <-> D8 {2}\(reading (\d+)\)$/);
    expect(plates[1]).toMatch(/^plate 2: A3 <-> D9 {2}\(reading (\d+)\)$/);
    for (const l of plates) expect(Number(l.match(/reading (\d+)/)![1])).toBeLessThan(300);
    expect(out).toContain("Use: XP=D8 XM=A2 YP=A3 YM=D9");
    s.advance(300);
    expect(s.serialOf("uno")).not.toMatch(/raw x:/);

    const corner = (x: number, y: number) => {
      tft(s).touch = { x, y };
      s.advance(100);
      tft(s).touch = null;
      s.advance(100);
      const m = s.serialOf("uno").trim().split("\n").filter((l) => l.startsWith("raw")).at(-1)!.match(/raw x:(\d+) y:(\d+) pressure:(\d+)/)!;
      expect(Number(m[3])).toBeGreaterThan(100);
      return `${m[1]},${m[2]}`;
    };
    const seen = new Set([corner(5, 5), corner(314, 5), corner(5, 234), corner(314, 234)]);
    expect(seen.size).toBe(4);
    // the dot is drawn where it was pressed
    expect(tft(s).pixels[234 * 320 + 314]).toBe(0x07e0);
  });

  it("uno_touch finds the wrong pins when the screen is pressed while it starts", () => {
    const sim = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    sim.device<TftScreen>("tft").touch = { x: 160, y: 120 };
    startSketches(sim, "0.1.0", [{ board: "uno", sketch: "uno_touch" }]);
    sim.advance(200);
    expect(sim.serialOf("uno")).not.toContain("Use: XP=D8 XM=A2 YP=A3 YM=D9");
  });

  it("uno_sd finds a FAT32 card, writes, reads back, lists and passes", () => {
    const s = run([{ board: "uno", sketch: "uno_sd" }]);
    s.advance(100);
    const out = lines(s, "uno");
    expect(out).toContain("Card type: SDHC");
    expect(out).toContain("Format: FAT32");
    expect(out).toContain("Size: 15193 MB");
    expect(out).toContain("Write + read back: OK");
    expect(out).toContain("  ICJTEST.TXT  31 bytes");
    expect(out).toContain("PASS");
    expect(tft(s).card.files).toHaveLength(0); // the test file is deleted again
  });

  it("uno_sd says no card when the slot is empty, and asks for FAT32 on an unformatted card", () => {
    let sim = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    sim.device<TftScreen>("tft").card.inserted = false;
    startSketches(sim, "0.1.0", [{ board: "uno", sketch: "uno_sd" }]);
    sim.advance(100);
    expect(lines(sim, "uno")).toContain("FAIL: no card (is it pushed in fully? 2-32 GB?)");
    sim = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    sim.device<TftScreen>("tft").card.fat = 0;
    startSketches(sim, "0.1.0", [{ board: "uno", sketch: "uno_sd" }]);
    sim.advance(100);
    expect(lines(sim, "uno")).toContain("FAIL: no FAT16/FAT32 partition. Format the card as FAT32.");
  });

  it("cFormat formats like the ESP32's printf", () => {
    expect(cFormat("%02X:%02X", 0x34, 0x5)).toBe("34:05");
    expect(cFormat("0x%04X  %s", 0x3660, "ok")).toBe("0x3660  ok");
    expect(cFormat("%.1f MB at %lu Hz", 8, 80000000)).toBe("8.0 MB at 80000000 Hz");
    expect(cFormat("error 0x%x, %ux%u, 100%%", 0x20001, 640, 480)).toBe("error 0x20001, 640x480, 100%");
  });

  it("esp_identity prints the chip, 8 MB flash, PSRAM and PASS", () => {
    const s = run([{ board: "esp32", sketch: "esp_identity" }]);
    s.advance(300);
    const out = lines(s, "esp32");
    expect(out).toContain("=== esp_identity ===");
    expect(out).toContain("Chip:      ESP32-S3 rev 0, 2 cores, 240 MHz");
    expect(out).toContain("Flash:     8388608 bytes (8.0 MB) at 80000000 Hz");
    expect(s.serialOf("esp32")).toMatch(/PSRAM: {5}found, 8388608 bytes \(8\.0 MB\), free \d+/);
    expect(out).toContain("MAC:       34:85:18:A1:B2:C3");
    expect(out).toContain("PASS");
    s.advance(5000);
    expect(lines(s, "esp32")).toContain("alive, 5 s");
  });

  it("esp_camera finds the OV3660, takes 5 pictures and opens the test WiFi", () => {
    const s = run([{ board: "esp32", sketch: "esp_camera" }]);
    s.advance(1500);
    const out = lines(s, "esp32");
    expect(out).toContain("PSRAM: found");
    expect(out).toContain("Sensor PID: 0x3660  (OV3660, as expected)");
    const pics = out.filter((l) => l.startsWith("picture "));
    expect(pics).toHaveLength(5);
    for (const p of pics) expect(p).toMatch(/^picture \d: 640x480, 1\d{4} bytes$/);
    expect(new Set(pics.map((p) => p.split(", ")[1])).size).toBeGreaterThan(1);
    expect(out).toContain('WiFi "iCJ-cam-test" ready: open http://192.168.4.1');
  });

  it("esp_camera says FAIL when the camera ribbon is out", () => {
    const sim = robotSimulation(robotCircuit(ROBOT_010_PARTS, ROBOT_010_WIRES));
    sim.device<EspModule>("esp32").camera = false;
    startSketches(sim, "0.1.0", [{ board: "esp32", sketch: "esp_camera" }]);
    sim.advance(1500);
    const out = lines(sim, "esp32");
    expect(out).toContain("FAIL: camera init error 0x20001 (pins or camera cable)");
    expect(out.some((l) => l.startsWith("picture"))).toBe(false);
    expect(out).toContain('WiFi "iCJ-cam-test" ready: open http://192.168.4.1');
  });

  const BRAIN: SketchOnBoard[] = [
    { board: "esp32", sketch: "link_brain_esp" },
    { board: "mega", sketch: "link_brain_mega", startAfter: 1500 },
  ];

  it("link_brain: the Mega gets the module's ID and 1000 clean echoes through the 1 k / 2 k divider", () => {
    const s = run(BRAIN);
    s.advance(6000);
    const out = lines(s);
    expect(out).toContain("Asked ?ID, answer:");
    expect(out).toContain("ID ESP32-S3 rev0 flash=8MB psram=8MB");
    expect(s.serialOf("mega")).toMatch(/1000 packets, 0 errors, 0 timeouts, \d+ ms/);
    expect(out).toContain("PASS");
    expect(lines(s, "esp32")).toContain("=== link_brain_esp: echoing on GPIO3/GPIO40 at 250000 ===");
  });

  it("link_brain: the module hears nothing when the divider's 1 k is missing, or answers nothing with TX off D15", () => {
    let s = run(BRAIN, without("esp32:TX"));
    for (let t = 0; t < 55; t++) s.advance(1000); // 1000 timeouts of 50 ms, in the bench's small steps
    expect(lines(s)).toContain("  (nothing: the module does not answer)");
    expect(s.serialOf("mega")).toMatch(/1000 packets, 0 errors, 1000 timeouts/);
    const noDivider = ROBOT_010_PARTS.filter((p) => p.id !== "r1k-brain");
    const sim = robotSimulation(robotCircuit(noDivider, ROBOT_010_WIRES));
    startSketches(sim, "0.1.0", BRAIN);
    for (let t = 0; t < 55; t++) sim.advance(1000);
    expect(lines(sim)).toContain("  (nothing: the module does not answer)");
    s = sim;
    expect(s.serialOf("mega")).toMatch(/CHECK/);
  });
});
