import { describe, expect, it } from "vitest";
import { Circuit } from "../../sim/circuit";
import { LOW, Simulation, type Behaviour } from "../../sim/runtime";
import { ROBOT_BOARDS } from "../boards";
import { ROBOT_010_PARTS, ROBOT_010_WIRES } from "../robot010";

function robot(wires = ROBOT_010_WIRES) {
  const c = new Circuit(ROBOT_010_PARTS);
  for (const [a, b] of wires) c.connect(a, b);
  return new Simulation(c, [], { boards: ROBOT_BOARDS });
}

const idle: Behaviour = {
  *setup() {},
  *loop(a) {
    yield* a.delay(1000);
  },
};

describe("the robot's three boards", () => {
  it("runs a core for the Mega, the screen Uno and the ESP32-S3", () => {
    expect(robot().cores.map((c) => c.id)).toEqual(["mega", "uno", "esp32"]);
  });

  it("reads the battery through the 10 k / 4.7 k divider on A15", () => {
    const s = robot();
    let raw = -1;
    s.startOn("mega", {
      *setup(a) {
        raw = a.analogRead("A15");
      },
      *loop(a) {
        yield* a.delay(1000);
      },
    });
    s.advance(1);
    // 7.4 V × 4.7 / 14.7 = 2.37 V → 484 of 1023
    expect(raw).toBe(484);
  });

  it("takes what is typed in the Serial Monitor once the sketch has begun its port", () => {
    const s = robot();
    s.startOn("mega", {
      *setup(a) {
        a.Serial.begin(115200);
      },
      *loop(a) {
        while (a.Serial.available()) a.Serial.print(String.fromCharCode(a.Serial.read()).toUpperCase());
        yield* a.delay(1);
      },
    });
    s.advance(1);
    s.sendSerial("mega", "abc");
    s.advance(10);
    expect(s.serialOf("mega")).toBe("ABC");
  });

  it("passes bytes Mega TX3 → 1 k / 2 k divider → ESP RX, and back on ESP TX → Mega RX3", () => {
    const s = robot();
    s.startOn("esp32", {
      *setup(a) {
        a.Serial1.begin(250000);
      },
      *loop(a) {
        while (a.Serial1.available()) a.Serial1.write(a.Serial1.read());
        yield* a.spin();
      },
    });
    s.startOn("mega", {
      *setup(a) {
        a.Serial.begin(115200);
        a.Serial3.begin(250000);
        yield* a.delay(5);
        a.Serial3.print("?ID\n");
      },
      *loop(a) {
        while (a.Serial3.available()) a.Serial.write(a.Serial3.read());
        yield* a.spin();
      },
    });
    s.advance(20);
    expect(s.serialOf("mega")).toBe("?ID\n");
    // the divider brings the Mega's 5 V down to 3.3 V on the ESP's pin
    expect(s.signal("esp32:RX").v).toBeCloseTo(3.33, 1);
  });

  it("loses the brain link when the divider's 1 k resistor is missing", () => {
    const s = robot(ROBOT_010_WIRES.filter(([a]) => a !== "mega:D14"));
    s.startOn("esp32", {
      *setup(a) {
        a.Serial1.begin(250000);
      },
      *loop(a) {
        while (a.Serial1.available()) a.Serial1.write(a.Serial1.read());
        yield* a.spin();
      },
    });
    s.startOn("mega", {
      *setup(a) {
        a.Serial.begin(115200);
        a.Serial3.begin(250000);
        a.Serial3.print("?ID\n");
      },
      *loop(a) {
        while (a.Serial3.available()) a.Serial.write(a.Serial3.read());
        yield* a.spin();
      },
    });
    s.advance(20);
    expect(s.serialOf("mega")).toBe("");
  });

  it("garbles bytes sent at the wrong speed", () => {
    const s = robot();
    let got = "";
    s.startOn("uno", {
      *setup(a) {
        a.Serial.begin(9600);
      },
      *loop(a) {
        while (a.Serial.available()) got += String.fromCharCode(a.Serial.read());
        yield* a.spin();
      },
    });
    s.startOn("mega", {
      *setup(a) {
        a.Serial2.begin(500000);
        yield* a.delay(1); // the Uno opens its port first
        a.Serial2.print("hello");
      },
      *loop(a) {
        yield* a.delay(100);
      },
    });
    s.advance(10);
    expect(got).toHaveLength(5);
    expect(got).not.toBe("hello");
  });

  it("restarts the screen Uno when the Mega pulls D40 (its RESET) low", () => {
    const s = robot();
    let boots = 0;
    s.startOn("uno", {
      *setup() {
        boots++;
      },
      *loop(a) {
        yield* a.delay(1000);
      },
    });
    s.startOn("mega", {
      *setup(a) {
        yield* a.delay(100);
        a.pinMode(40, "OUTPUT");
        a.digitalWrite(40, LOW);
        yield* a.delay(10);
        a.pinMode(40, "INPUT");
      },
      *loop(a) {
        yield* a.delay(1000);
      },
    });
    s.advance(50);
    expect(boots).toBe(1);
    s.advance(100); // held in reset, then let go: it boots after the bootloader's wait
    expect(boots).toBe(1);
    s.advance(1100);
    expect(boots).toBe(2);
  });

  it("idles cleanly with all three boards running", () => {
    const s = robot();
    for (const id of ["mega", "uno", "esp32"]) s.startOn(id, idle);
    s.advance(5000);
    expect(s.now).toBe(5000);
  });
});
