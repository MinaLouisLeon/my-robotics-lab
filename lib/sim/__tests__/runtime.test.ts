import { describe, expect, it } from "vitest";
import { Circuit } from "../circuit";
import { Button, createDevices, Potentiometer, Servo, Ultrasonic, type LedState, type RgbState, type BuzzerState, type ServoState } from "../devices";
import { HIGH, LOW, Simulation, arduinoMap, type Behaviour } from "../runtime";

function sim(ids: string[], wires: [string, string][]) {
  const c = new Circuit(["uno", ...ids].map((id) => ({ id, partId: id })));
  for (const [a, b] of wires) c.connect(a as `${string}:${string}`, b as `${string}:${string}`);
  return new Simulation(c, createDevices(c));
}
const LED: [string, string][] = [["uno:D13", "led:SIG"], ["uno:GND1", "led:GND"]];

// Lesson 1, written as a behaviour
const blink: Behaviour = {
  *setup(a) {
    a.pinMode(13, "OUTPUT");
  },
  *loop(a) {
    a.digitalWrite(13, HIGH);
    yield* a.delay(500);
    a.digitalWrite(13, LOW);
    yield* a.delay(500);
  },
};

describe("Simulation", () => {
  it("blinks lesson 1's LED once per second", () => {
    const s = sim(["led"], LED);
    s.start(blink);
    const seen: number[] = [];
    for (const t of [400, 600, 900, 1100]) {
      s.advance(t - s.now);
      seen.push(s.state<LedState>("led").brightness);
    }
    expect(seen).toEqual([1, 0, 0, 1]); // on for 0–500 ms, off for 500–1000 ms, on again
  });

  it("does not light an LED with no way back to GND", () => {
    const s = sim(["led"], [["uno:D13", "led:SIG"]]);
    s.start(blink);
    s.advance(100);
    expect(s.state<LedState>("led").brightness).toBe(0);
  });

  it("toggles on each press of the button (lesson 3 logic)", () => {
    const s = sim(["led", "button"], [...LED, ["uno:5V", "button:VCC"], ["uno:GND2", "button:GND"], ["uno:D2", "button:OUT"]]);
    let ledOn = false;
    let last = LOW;
    s.start({
      *setup(a) {
        a.pinMode(2, "INPUT");
        a.pinMode(13, "OUTPUT");
        a.Serial.begin(9600);
      },
      *loop(a) {
        const b = a.digitalRead(2);
        if (b === HIGH && last === LOW) {
          ledOn = !ledOn;
          a.digitalWrite(13, ledOn);
          a.Serial.println(ledOn ? "LED on" : "LED off");
        }
        if (b !== last) yield* a.delay(50);
        last = b;
      },
    });
    const btn = s.device<Button>("button");
    s.advance(100);
    btn.press(true);
    s.advance(200); // held: only one toggle
    btn.press(false);
    s.advance(200);
    expect(s.state<LedState>("led").brightness).toBe(1);
    btn.press(true);
    s.advance(100);
    btn.press(false);
    s.advance(100);
    expect(s.state<LedState>("led").brightness).toBe(0);
    expect(s.serial).toBe("LED on\nLED off\n");
  });

  it("reads the potentiometer with analogRead and map (lesson 4)", () => {
    const s = sim(["pot"], [["uno:5V", "pot:VCC"], ["uno:A0", "pot:OUT"], ["uno:GND1", "pot:GND"]]);
    const pot = s.device<Potentiometer>("pot");
    const a = s.api;
    pot.turn(0);
    expect(a.analogRead("A0")).toBe(0);
    pot.turn(1);
    expect(a.analogRead(14)).toBe(1023);
    pot.turn(0.5);
    const raw = a.analogRead("A0");
    expect(raw).toBe(512);
    expect(a.map(raw, 0, 1023, 0, 100)).toBe(50);
  });

  it("reads 0 from a potentiometer with no power", () => {
    const s = sim(["pot"], [["uno:A0", "pot:OUT"]]);
    s.device<Potentiometer>("pot").turn(1);
    expect(s.api.analogRead("A0")).toBe(0);
  });

  it("dims with PWM only on ~ pins (lesson 5)", () => {
    const s = sim(["rgb"], [["uno:D5", "rgb:R"], ["uno:D4", "rgb:G"], ["uno:GND1", "rgb:GND"]]);
    s.api.analogWrite(5, 51);
    s.api.analogWrite(4, 100); // no ~: below 128 is LOW
    expect(s.state<RgbState>("rgb")).toEqual({ r: 0.2, g: 0, b: 0 });
    s.api.analogWrite(4, 200);
    expect(s.state<RgbState>("rgb").g).toBe(1);
  });

  it("loses PWM on D3 while tone() is playing (Timer 2)", () => {
    const s = sim(["rgb", "buzzer"], [["uno:D3", "rgb:B"], ["uno:GND1", "rgb:GND"], ["uno:D4", "buzzer:SIG"], ["uno:GND2", "buzzer:GND"]]);
    s.api.tone(4, 440, 300);
    expect(s.state<BuzzerState>("buzzer").hz).toBe(440);
    s.api.analogWrite(3, 100);
    expect(s.state<RgbState>("rgb").b).toBe(0);
    s.advance(400); // the tone has ended
    expect(s.state<BuzzerState>("buzzer").hz).toBe(0);
    s.api.analogWrite(3, 102);
    expect(s.state<RgbState>("rgb").b).toBe(0.4);
  });

  it("measures distance with TRIG and pulseIn (lesson 7)", () => {
    const s = sim(["hcsr04"], [["uno:5V", "hcsr04:VCC"], ["uno:D7", "hcsr04:TRIG"], ["uno:D8", "hcsr04:ECHO"], ["uno:GND1", "hcsr04:GND"]]);
    s.device<Ultrasonic>("hcsr04").setDistance(20);
    const a = s.api;
    a.pinMode(7, "OUTPUT");
    a.pinMode(8, "INPUT");
    const measure = () => {
      a.digitalWrite(7, HIGH);
      a.digitalWrite(7, LOW);
      return Math.floor(a.pulseIn(8, HIGH, 30000) / 58);
    };
    expect(measure()).toBe(20);
    expect(a.pulseIn(8, HIGH, 30000)).toBe(0); // no new TRIG pulse: no echo
    s.device<Ultrasonic>("hcsr04").setDistance(null);
    expect(measure()).toBe(0);
  });

  it("gets no echo when TRIG is not wired", () => {
    const s = sim(["hcsr04"], [["uno:5V", "hcsr04:VCC"], ["uno:D8", "hcsr04:ECHO"], ["uno:GND1", "hcsr04:GND"]]);
    s.device<Ultrasonic>("hcsr04").setDistance(20);
    s.api.digitalWrite(7, HIGH);
    s.api.digitalWrite(7, LOW);
    expect(s.api.pulseIn(8, HIGH, 30000)).toBe(0);
  });

  it("moves the servo towards its angle over time (lesson 8)", () => {
    const s = sim(["servo"], [["uno:GND1", "servo:GND"], ["uno:5V", "servo:VCC"], ["uno:D10", "servo:SIG"]]);
    s.api.servoWrite(10, 0);
    s.advance(50); // 600°/s → 30° in 50 ms
    expect(s.state<ServoState>("servo").angle).toBe(60);
    s.advance(200);
    expect(s.device<Servo>("servo").angle).toBe(0);
  });

  it("prints like Arduino's Serial (floats with 2 decimals, bools as 1/0)", () => {
    const s = sim([], []);
    const a = s.api;
    a.Serial.print("ignored before begin");
    a.Serial.begin(9600);
    a.Serial.print(a.f(1.5));
    a.Serial.print(" ");
    a.Serial.println(true);
    expect(s.serial).toBe("1.50 1\n");
  });

  it("keeps millis() and delay() in step", () => {
    const s = sim([], []);
    const stamps: number[] = [];
    s.start({
      *setup() {},
      *loop(a) {
        stamps.push(a.millis());
        yield* a.delay(100);
      },
    });
    s.advance(350);
    expect(stamps).toEqual([0, 100, 200, 300]);
    expect(s.api.millis()).toBe(350);
  });

  it("uses Arduino's whole-number map()", () => {
    expect(arduinoMap(1023, 0, 1023, 0, 255)).toBe(255);
    expect(arduinoMap(511, 0, 1023, 0, 255)).toBe(127);
  });
});
