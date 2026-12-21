import { describe, expect, it } from "vitest";
import { benchFor, LESSON_WIRING, wireItForMe } from "../wiring";
import { behaviourFor } from "../behaviours";
import { Simulation } from "../../sim/runtime";
import {
  createDevices,
  type Button,
  type BuzzerState,
  type LedState,
  type OledState,
  type Potentiometer,
  type RgbState,
  type ServoState,
  type Ultrasonic,
} from "../../sim/devices";
import type { Circuit } from "../../sim/circuit";

/** The lesson's bench, wired with "Wire it for me", running its sketch. */
function run(lesson: string, edit?: (c: Circuit) => void): Simulation {
  const c = benchFor(lesson);
  wireItForMe(c, lesson);
  edit?.(c);
  const s = new Simulation(c, createDevices(c));
  s.start(behaviourFor(lesson)!);
  return s;
}

/** Advance in frame-sized steps, like the bench does. */
function wait(s: Simulation, ms: number) {
  for (let t = 0; t < ms; t += 16) s.advance(Math.min(16, ms - t));
}

const lines = (s: Simulation) => s.serial.split("\n").filter(Boolean);
const lit = (o: OledState) => o.pixels.reduce((n, p) => n + p, 0);

describe("lesson behaviours on the wired bench", () => {
  it("has a behaviour for every lesson, fresh on every Run", () => {
    for (const id of Object.keys(LESSON_WIRING)) expect(behaviourFor(id), id).toBeDefined();
    expect(behaviourFor("lesson02_serial")).not.toBe(behaviourFor("lesson02_serial"));
  });

  it("1 blink: the LED and the Uno's L LED blink every half second", () => {
    const s = run("lesson01_blink");
    wait(s, 250);
    expect(s.state<LedState>("led").brightness).toBe(1);
    expect(s.unoHigh(13)).toBe(true);
    wait(s, 500);
    expect(s.state<LedState>("led").brightness).toBe(0);
    expect(s.unoHigh(13)).toBe(false);
  });

  it("1 blink: no light when the LED's GND wire is missing", () => {
    const s = run("lesson01_blink", (c) => c.clearWires());
    s.advance(250);
    expect(s.state<LedState>("led").brightness).toBe(0);
    expect(s.unoHigh(13)).toBe(true); // the L LED on the board still blinks
  });

  it("2 serial: prints the greeting, then one line a second", () => {
    const s = run("lesson02_serial");
    wait(s, 2500);
    expect(lines(s).slice(0, 4)).toEqual([
      "Hello from the Uno!",
      "count=1 total=1 half=0.50 even=0",
      "count=2 total=3 half=1.00 even=1",
      "count=3 total=6 half=1.50 even=0",
    ]);
    const t = run("lesson02_serial");
    wait(t, 1010); // a line was printed at 1000 ms
    expect(t.txLit).toBe(true);
    wait(t, 300);
    expect(t.txLit).toBe(false);
  });

  it("3 buttons: each press toggles the LED and prints it", () => {
    const s = run("lesson03_buttons");
    const button = s.device<Button>("button");
    wait(s, 100);
    expect(s.state<LedState>("led").brightness).toBe(0);
    button.press(true);
    wait(s, 100);
    button.press(false);
    wait(s, 100);
    expect(s.state<LedState>("led").brightness).toBe(1);
    button.press(true);
    wait(s, 100);
    button.press(false);
    wait(s, 100);
    expect(s.state<LedState>("led").brightness).toBe(0);
    expect(lines(s)).toEqual(["LED on", "LED off"]);
  });

  it("3 buttons: a button with no power does nothing", () => {
    const s = run("lesson03_buttons", (c) => {
      const w = c.wires.find((x) => x.b === "button:VCC" || x.a === "button:VCC");
      if (w) c.disconnect(w.id);
    });
    s.device<Button>("button").press(true);
    wait(s, 200);
    expect(s.state<LedState>("led").brightness).toBe(0);
  });

  it("4 knob: the readings follow the knob", () => {
    const s = run("lesson04_knob");
    s.device<Potentiometer>("pot").turn(0);
    wait(s, 250);
    expect(lines(s).at(-1)).toBe("raw=0 volts=0.00 percent=0");
    s.device<Potentiometer>("pot").turn(1);
    wait(s, 250);
    expect(lines(s).at(-1)).toBe("raw=1023 volts=5.00 percent=100");
  });

  it("5 colours: red, green, blue, white, then the knob mixes red and blue", () => {
    const s = run("lesson05_colours");
    const rgb = () => s.state<RgbState>("rgb");
    wait(s, 250);
    expect(rgb()).toEqual({ r: 1, g: 0, b: 0 });
    wait(s, 500);
    expect(rgb()).toEqual({ r: 0, g: 1, b: 0 });
    wait(s, 500);
    expect(rgb()).toEqual({ r: 0, g: 0, b: 1 });
    wait(s, 500);
    expect(rgb()).toEqual({ r: 1, g: 1, b: 1 });
    s.device<Potentiometer>("pot").turn(1);
    wait(s, 600);
    expect(rgb()).toEqual({ r: 1, g: 0, b: 0 });
    s.device<Potentiometer>("pot").turn(0);
    wait(s, 50);
    expect(rgb()).toEqual({ r: 0, g: 0, b: 1 });
  });

  it("6 music: plays the tune at the start, and again on a press", () => {
    const s = run("lesson06_music");
    const hz = () => s.state<BuzzerState>("buzzer").hz;
    // each note sounds for 90 % of its beat: collect the notes, one per start
    const notes: number[] = [];
    let was = 0;
    for (let t = 0; t < 1500; t += 10) {
      s.advance(10);
      if (hz() && !was) notes.push(hz());
      was = hz();
    }
    expect(notes).toEqual([262, 262, 392, 392, 440, 440]); // C C G G A A, 300 ms apart
    wait(s, 6000); // the tune is 16 beats of 300 ms
    expect(hz()).toBe(0);
    s.device<Button>("button").press(true);
    wait(s, 100);
    expect(hz()).toBe(262);
  });

  it("7 distance: green far away, orange closer, red too close", () => {
    const s = run("lesson07_distance");
    const sonar = s.device<Ultrasonic>("hcsr04");
    const rgb = () => s.state<RgbState>("rgb");
    sonar.setDistance(null);
    wait(s, 300);
    expect(rgb()).toEqual({ r: 0, g: 1, b: 0 });
    sonar.setDistance(35);
    wait(s, 300);
    expect(rgb().r).toBe(1);
    expect(rgb().g).toBeCloseTo(120 / 255, 3);
    sonar.setDistance(10);
    wait(s, 300);
    expect(rgb()).toEqual({ r: 1, g: 0, b: 0 });
    expect(lines(s).at(-1)).toBe("10 cm");
  });

  it("8 servo: waves, then follows the knob", () => {
    const s = run("lesson08_servo");
    const servo = () => s.state<ServoState>("servo");
    wait(s, 400);
    expect(servo().target).toBe(0);
    wait(s, 500);
    expect(servo().target).toBe(180);
    s.device<Potentiometer>("pot").turn(0.25);
    wait(s, 1000);
    expect(servo().target).toBe(45);
    expect(servo().angle).toBeCloseTo(45, 0);
  });

  it("9 millis: blinks and beeps faster as things come closer", () => {
    const beepsIn = (cm: number) => {
      const s = run("lesson09_millis");
      s.device<Ultrasonic>("hcsr04").setDistance(cm);
      let beeps = 0;
      let was = 0;
      for (let t = 0; t < 2000; t += 5) {
        s.advance(5);
        const hz = s.state<BuzzerState>("buzzer").hz;
        if (hz && !was) beeps++;
        was = hz;
      }
      return { beeps, led: s.state<LedState>("led") };
    };
    const near = beepsIn(10).beeps;
    const far = beepsIn(50).beeps;
    expect(near).toBeGreaterThan(far * 2);
    expect(far).toBeGreaterThanOrEqual(3);
    expect(beepsIn(80).beeps).toBe(0);
  });

  it("10 oled: shows the distance; stays dark when SDA and SCL are swapped", () => {
    const s = run("lesson10_oled");
    s.device<Ultrasonic>("hcsr04").setDistance(42);
    wait(s, 300);
    const on = s.state<OledState>("oled");
    expect(on.on).toBe(true);
    expect(lit(on)).toBeGreaterThan(200);

    const swapped = run("lesson10_oled", (c) => {
      for (const w of [...c.wires]) if (/oled:(SDA|SCL)/.test(w.a + w.b)) c.disconnect(w.id);
      c.connect("uno:A4", "oled:SCL");
      c.connect("uno:A5", "oled:SDA");
    });
    wait(swapped, 300);
    expect(lit(swapped.state<OledState>("oled"))).toBe(0);
    expect(swapped.serial).toBe(""); // like the real library: begin() does not notice
  });

  it("11 radar: SLEEP, a press starts SCAN, something close sets off ALARM, gone for 2 s back to SCAN", () => {
    const s = run("lesson11_radar");
    const sonar = s.device<Ultrasonic>("hcsr04");
    const button = s.device<Button>("button");
    const servo = () => s.state<ServoState>("servo");
    const picture = () => lit(s.state<OledState>("oled"));
    sonar.setDistance(null);
    wait(s, 300);
    const sleep = picture();
    expect(sleep).toBeGreaterThan(0);
    expect(servo().target).toBe(90);

    button.press(true);
    wait(s, 100);
    button.press(false);
    wait(s, 600);
    expect(servo().target).not.toBe(90); // sweeping
    const scan = picture();
    expect(scan).not.toBe(sleep);

    sonar.setDistance(15);
    let beeped = false;
    for (let t = 0; t < 800; t += 10) {
      s.advance(10);
      if (s.state<BuzzerState>("buzzer").hz === 1500) beeped = true;
    }
    expect(beeped).toBe(true);
    const target = servo().target;
    wait(s, 400);
    expect(servo().target).toBe(target); // stays pointed at it

    sonar.setDistance(null);
    wait(s, 2600);
    expect(picture()).toBe(scan); // "SCAN" again
    expect(servo().target).not.toBe(target);
  });
});
