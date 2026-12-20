// The 0.1.0 robot's test sketches as the simulator runs them (plan W10 step A4): each .ino in the robot
// project's v0.1.0/tests translated line by line, printing the same text. Keep them in step with the files.
//
// Translation rules (as the course's behaviours.ts, plus):
// - A busy wait (`while (!Serial2.available()) {}`, `continue`) does `yield* a.spin()` on each pass.
// - Serial.print(float, 2) → print(a.f(x), 2); print(n, HEX) → print(n, HEX).
// - Unsigned C maths (uint16_t, (uint8_t) casts) → Math.trunc, and & 0xff where a byte wraps.
// - Libraries come from `lib`: lib.tft() is the sketch's MCUFRIEND_kbv tft, lib.Wire, lib.neoPixel().
import { HEX, HIGH, LOW, type Arduino, type Behaviour, type SerialApi, type SketchStep } from "../../sim/runtime";
import { ESP_OK, FILE_WRITE, SD_CARD_TYPE_SD1, SD_CARD_TYPE_SD2, SD_CARD_TYPE_SDHC, type Libraries, type TouchScreen } from "../libraries";

export type RobotSketch = (lib: Libraries) => Behaviour;

/**
 * Stream.parseInt(): skips what is not a digit or "-", reads the digits, stops at the first other character.
 * Waits up to 1 s for each character (setTimeout's default); 0 when nothing came.
 */
function* parseInt(a: Arduino, port: SerialApi): Generator<{ wait: number }, number, void> {
  const next = function* (): Generator<{ wait: number }, number, void> {
    const t0 = a.millis();
    while (a.millis() - t0 < 1000) {
      const c = port.peek();
      if (c >= 0) return c;
      yield* a.spin();
    }
    return -1;
  };
  let c = yield* next();
  while (c >= 0 && !(c === 45 || (c >= 48 && c <= 57))) {
    port.read();
    c = yield* next();
  }
  if (c < 0) return 0;
  let neg = false;
  let value = 0;
  if (c === 45) {
    neg = true;
    port.read();
  }
  while (true) {
    c = yield* next();
    if (c < 48 || c > 57) break;
    value = value * 10 + (c - 48);
    port.read();
  }
  return neg ? -value : value;
}

/** The ESP32 core's Serial.printf: %s %c %d %i %u %ld %lu %x %X %f (flags 0 and -, width, .precision). */
export function cFormat(fmt: string, ...args: (string | number)[]): string {
  let n = 0;
  return fmt.replace(/%([-0]*)(\d*)(?:\.(\d+))?(?:l|ll|h|hh)?([sdiuxXcf%])/g, (_m, flags: string, width: string, prec: string | undefined, conv: string) => {
    if (conv === "%") return "%";
    const v = args[n++];
    let out: string;
    switch (conv) {
      case "s":
        out = String(v);
        break;
      case "c":
        out = String.fromCharCode(Number(v));
        break;
      case "f":
        out = Number(v).toFixed(prec === undefined ? 6 : Number(prec));
        break;
      case "x":
        out = (Number(v) >>> 0).toString(16);
        break;
      case "X":
        out = (Number(v) >>> 0).toString(16).toUpperCase();
        break;
      case "u":
        out = String(Math.trunc(Number(v)) >>> 0);
        break;
      default:
        out = String(Math.trunc(Number(v)));
    }
    const w = Number(width || 0);
    if (out.length >= w) return out;
    if (flags.includes("-")) return out.padEnd(w);
    if (flags.includes("0") && conv !== "s") return out.startsWith("-") ? "-" + out.slice(1).padStart(w - 1, "0") : out.padStart(w, "0");
    return out.padStart(w);
  });
}

// ---------- mega_battery ----------

const mega_battery: RobotSketch = () => {
  const PIN_BATTERY = "A15";
  const VREF_MV = 5000.0;
  const R_TOP = 10000.0;
  const R_BOTTOM = 4700.0;

  const readBatteryMv = (a: Arduino) => {
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += a.analogRead(PIN_BATTERY);
    const atPin = (sum / 16.0) * VREF_MV / 1023.0;
    return Math.trunc((atPin * (R_TOP + R_BOTTOM)) / R_BOTTOM);
  };

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== mega_battery ===");
      a.Serial.println("Full pack ~8.4 V, nominal 7.4 V, empty ~6.4 V.");
    },
    *loop(a) {
      const mv = readBatteryMv(a);
      a.Serial.print("Battery: ");
      a.Serial.print(a.f(mv / 1000.0), 2);
      a.Serial.print(" V  ");
      if (mv < 1000) a.Serial.println("(no battery: switch off or divider not wired)");
      else if (mv < 6400) a.Serial.println("(LOW: charge the pack)");
      else if (mv > 8700) a.Serial.println("(too high: check the divider resistors)");
      else a.Serial.println("OK");
      yield* a.delay(1000);
    },
  };
};

// ---------- mega_buttons_led_speaker ----------

const mega_buttons_led_speaker: RobotSketch = (lib) => {
  const PIN_BTN = [33, 35, 37];
  const BTN_NAME = ["LEFT", "OK", "RIGHT"];
  const BTN_COLOR = [0xff0000, 0x00ff00, 0x0000ff];
  const BTN_TONE = [440, 660, 880];
  const PIN_LED = 39;
  const PIN_SPEAKER = 41;

  const led = lib.neoPixel(1, PIN_LED);
  const lastState = [false, false, false];
  const lastChange = [0, 0, 0];

  const show = (rgb: number) => {
    led.setPixelColor(0, rgb);
    led.show();
  };

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== mega_buttons_led_speaker ===");
      for (let i = 0; i < 3; i++) a.pinMode(PIN_BTN[i], "INPUT_PULLUP");
      led.begin();
      led.setBrightness(60);

      const seq = [0xff0000, 0x00ff00, 0x0000ff, 0xffffff];
      const seqName = ["red", "green", "blue", "white"];
      for (let i = 0; i < 4; i++) {
        a.Serial.print("LED ");
        a.Serial.println(seqName[i]);
        show(seq[i]);
        yield* a.delay(500);
      }
      show(0);
      a.Serial.println("Speaker: 3 notes");
      a.tone(PIN_SPEAKER, 523, 150);
      yield* a.delay(200);
      a.tone(PIN_SPEAKER, 659, 150);
      yield* a.delay(200);
      a.tone(PIN_SPEAKER, 784, 250);
      yield* a.delay(300);
      a.Serial.println("Press the buttons...");
    },
    *loop(a) {
      for (let i = 0; i < 3; i++) {
        const pressed = a.digitalRead(PIN_BTN[i]) === LOW;
        if (pressed !== lastState[i] && a.millis() - lastChange[i] > 30) {
          // 30 ms debounce
          lastState[i] = pressed;
          lastChange[i] = a.millis();
          if (pressed) {
            a.Serial.print("pressed ");
            a.Serial.println(BTN_NAME[i]);
            show(BTN_COLOR[i]);
            a.tone(PIN_SPEAKER, BTN_TONE[i], 120);
          } else {
            show(0);
          }
        }
      }
    },
  };
};

// ---------- mega_servo ----------

const mega_servo: RobotSketch = () => {
  const PIN_SERVO1 = 31;
  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== mega_servo ===");
      for (let ang = 0; ang <= 180; ang += 5) {
        a.servoWrite(PIN_SERVO1, ang);
        yield* a.delay(30);
      }
      for (let ang = 180; ang >= 0; ang -= 5) {
        a.servoWrite(PIN_SERVO1, ang);
        yield* a.delay(30);
      }
      a.servoWrite(PIN_SERVO1, 90);
      a.Serial.println("At 90. Type an angle 0-180:");
    },
    *loop(a) {
      if (a.Serial.available()) {
        const ang = yield* parseInt(a, a.Serial);
        if (ang >= 0 && ang <= 180) {
          a.servoWrite(PIN_SERVO1, ang);
          a.Serial.print("-> ");
          a.Serial.println(ang);
        }
        while (a.Serial.available()) a.Serial.read();
      }
    },
  };
};

// ---------- mega_sonar ----------

const mega_sonar: RobotSketch = () => {
  const PIN_TRIG = "A2";
  const PIN_ECHO = "A10";

  function* readCm(a: Arduino): Generator<{ wait: number }, number, void> {
    a.digitalWrite(PIN_TRIG, LOW);
    yield* a.delayMicroseconds(2);
    a.digitalWrite(PIN_TRIG, HIGH);
    yield* a.delayMicroseconds(10);
    a.digitalWrite(PIN_TRIG, LOW);
    const us = a.pulseIn(PIN_ECHO, HIGH, 25000); // 25 ms ≈ 4.3 m
    if (us === 0) return -1;
    return Math.trunc(us / 58);
  }

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.pinMode(PIN_TRIG, "OUTPUT");
      a.pinMode(PIN_ECHO, "INPUT");
      a.Serial.println("\n=== mega_sonar ===");
    },
    *loop(a) {
      const cm = yield* readCm(a);
      if (cm < 0) a.Serial.println("no echo");
      else {
        a.Serial.print(cm);
        a.Serial.println(" cm");
      }
      yield* a.delay(200);
    },
  };
};

// ---------- mega_line ----------

const mega_line: RobotSketch = () => {
  const PIN_L = "A0";
  const PIN_M = "A1";
  const PIN_R = "A8";
  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== mega_line ===");
    },
    *loop(a) {
      a.Serial.print("L:");
      a.Serial.print(a.analogRead(PIN_L));
      a.Serial.print(" M:");
      a.Serial.print(a.analogRead(PIN_M));
      a.Serial.print(" R:");
      a.Serial.println(a.analogRead(PIN_R));
      yield* a.delay(150);
    },
  };
};

// ---------- mega_pir ----------

const mega_pir: RobotSketch = () => {
  const PIN_PIR = "A4";
  let last = false;
  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.pinMode(PIN_PIR, "INPUT");
      a.Serial.println("\n=== mega_pir ===  (settling time ~1 min after power-on)");
    },
    *loop(a) {
      const now = a.digitalRead(PIN_PIR) === HIGH;
      if (now !== last) {
        last = now;
        a.Serial.print(now ? "MOTION" : "quiet");
        a.Serial.print("   (analog ");
        a.Serial.print(a.analogRead(PIN_PIR));
        a.Serial.println(")");
      }
      yield* a.delay(50);
    },
  };
};

// ---------- mega_gyro ----------

const mega_gyro: RobotSketch = (lib) => {
  const Wire = lib.Wire;
  const MPU = 0x68;
  let gyroZeroZ = 0;
  let yaw = 0;
  let lastUs = 0;
  let lastPrint = 0;

  const writeReg = (reg: number, val: number) => {
    Wire.beginTransmission(MPU);
    Wire.write(reg);
    Wire.write(val);
    Wire.endTransmission();
  };
  const readRegs = (reg: number, buf: number[], n: number) => {
    Wire.beginTransmission(MPU);
    Wire.write(reg);
    if (Wire.endTransmission(false) !== 0) return false;
    if (Wire.requestFrom(MPU, n) !== n) return false;
    for (let i = 0; i < n; i++) buf[i] = Wire.read();
    return true;
  };
  const be16 = (b: number[], i = 0) => {
    const v = ((b[i] << 8) | b[i + 1]) & 0xffff;
    return v >= 0x8000 ? v - 0x10000 : v;
  };

  return {
    *setup(a) {
      a.Serial.begin(115200);
      Wire.begin();
      Wire.setWireTimeout(3000, true);
      a.Serial.println("\n=== mega_gyro ===");

      const who = [0];
      if (!readRegs(0x75, who, 1)) {
        a.Serial.println("FAIL: no answer at 0x68. Check VCC/GND, SDA D20, SCL D21, AD0 -> GND.");
        while (true) yield* a.spin();
      }
      a.Serial.print("WHO_AM_I = 0x");
      a.Serial.println(who[0], HEX);

      writeReg(0x6b, 0x01); // wake up, clock = gyro X
      writeReg(0x1a, 0x03); // low-pass ~44 Hz
      writeReg(0x1b, 0x00); // gyro ±250 °/s  (131 LSB per °/s)
      writeReg(0x1c, 0x00); // accel ±2 g     (16384 LSB per g)
      yield* a.delay(100);

      a.Serial.println("Keep still: measuring gyro zero...");
      let sum = 0;
      const b = [0, 0];
      for (let i = 0; i < 200; i++) {
        readRegs(0x47, b, 2);
        sum += be16(b);
        yield* a.delay(5);
      }
      gyroZeroZ = sum / 200.0;
      a.Serial.print("gyro Z zero = ");
      a.Serial.println(a.f(gyroZeroZ));
      lastUs = a.micros();
    },
    *loop(a) {
      const b: number[] = new Array(14).fill(0);
      if (!readRegs(0x3b, b, 14)) {
        a.Serial.println("read error");
        yield* a.delay(500);
        return;
      }
      const ax = be16(b, 0) / 16384.0;
      const ay = be16(b, 2) / 16384.0;
      const az = be16(b, 4) / 16384.0;
      const tempC = be16(b, 6) / 340.0 + 36.53;
      const gz = (be16(b, 12) - gyroZeroZ) / 131.0;

      const now = a.micros();
      yaw -= (gz * (now - lastUs)) / 1e6; // turning right = positive yaw (Z axis points up)
      lastUs = now;

      if (a.millis() - lastPrint >= 250) {
        lastPrint = a.millis();
        a.Serial.print("accel g  x:");
        a.Serial.print(a.f(ax), 2);
        a.Serial.print(" y:");
        a.Serial.print(a.f(ay), 2);
        a.Serial.print(" z:");
        a.Serial.print(a.f(az), 2);
        a.Serial.print("   yaw:");
        a.Serial.print(a.f(yaw), 1);
        a.Serial.print("   temp:");
        a.Serial.print(a.f(tempC), 1);
        a.Serial.println(" C");
      }
      yield* a.delay(5);
    },
  };
};

// ---------- mega_motors ----------

const mega_motors: RobotSketch = () => {
  const PWM_PIN = [4, 6, 8, 12]; // M1 front-left, M2 rear-left, M3 front-right, M4 rear-right
  const DIR_PIN = [22, 24, 26, 28];
  const NAME = ["M1 front-left", "M2 rear-left", "M3 front-right", "M4 rear-right"];
  const PIN_BATTERY = "A15";
  const MOTOR_MAX_MV = 6000; // TT motors are 3-6 V motors
  const TEST_POWER = 70; // % of the 6 V limit

  let selected = 0;
  let maxPwm = 0;

  const batteryMv = (a: Arduino) => {
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += a.analogRead(PIN_BATTERY);
    return Math.trunc((((sum / 16.0) * 5000.0) / 1023.0) * 14700.0 / 4700.0) & 0xffff;
  };

  // speed -100..100 (%). MX1508: forward = DIR low + PWM; reverse = DIR high + inverted PWM.
  const motor = (a: Arduino, m: number, speed: number) => {
    const pwm = Math.trunc((Math.abs(speed) * maxPwm) / 100) & 0xff;
    if (speed >= 0) {
      a.digitalWrite(DIR_PIN[m], LOW);
      a.analogWrite(PWM_PIN[m], pwm);
    } else {
      a.digitalWrite(DIR_PIN[m], HIGH);
      a.analogWrite(PWM_PIN[m], 255 - pwm);
    }
  };

  const stopAll = (a: Arduino) => {
    for (let m = 0; m < 4; m++) {
      a.digitalWrite(DIR_PIN[m], LOW);
      a.analogWrite(PWM_PIN[m], 0);
    }
  };

  const updateLimit = (a: Arduino) => {
    const mv = batteryMv(a);
    a.Serial.print("Battery ");
    a.Serial.print(a.f(mv / 1000.0), 2);
    a.Serial.print(" V -> ");
    if (mv < 5000) {
      a.Serial.println("too low or switched off. Motors stay off.");
      maxPwm = 0;
      return false;
    }
    maxPwm = Math.min(255, Math.trunc((255 * MOTOR_MAX_MV) / mv));
    a.Serial.print("max PWM ");
    a.Serial.println(maxPwm);
    return true;
  };

  function* runFor(a: Arduino, ms: number): SketchStep {
    yield* a.delay(ms);
    stopAll(a);
    yield* a.delay(300);
  }

  return {
    *setup(a) {
      a.Serial.begin(115200);
      for (let m = 0; m < 4; m++) {
        a.pinMode(DIR_PIN[m], "OUTPUT");
        a.pinMode(PWM_PIN[m], "OUTPUT");
      }
      stopAll(a);
      a.Serial.println("\n=== mega_motors ===");
      a.Serial.println("Lift the wheels! Commands: 1-4 pick motor, f fwd, b back, a all, s stop");
      updateLimit(a);
    },
    *loop(a) {
      if (!a.Serial.available()) return;
      const c = String.fromCharCode(a.Serial.read());
      if (c >= "1" && c <= "4") {
        selected = c.charCodeAt(0) - "1".charCodeAt(0);
        a.Serial.print("Selected ");
        a.Serial.println(NAME[selected]);
        return;
      }
      if (c === "s") {
        stopAll(a);
        a.Serial.println("Stop");
        return;
      }
      if (c !== "f" && c !== "b" && c !== "a") return;
      if (!updateLimit(a)) return;

      if (c === "f" || c === "b") {
        a.Serial.print(NAME[selected]);
        a.Serial.println(c === "f" ? " forward" : " backward");
        motor(a, selected, c === "f" ? TEST_POWER : -TEST_POWER);
        yield* runFor(a, 1000);
      } else {
        a.Serial.println("All forward");
        for (let m = 0; m < 4; m++) motor(a, m, TEST_POWER);
        yield* runFor(a, 1000);
        a.Serial.println("All backward");
        for (let m = 0; m < 4; m++) motor(a, m, -TEST_POWER);
        yield* runFor(a, 1000);
        a.Serial.println("Spin left");
        motor(a, 0, -TEST_POWER);
        motor(a, 1, -TEST_POWER);
        motor(a, 2, TEST_POWER);
        motor(a, 3, TEST_POWER);
        yield* runFor(a, 1000);
        a.Serial.println("Spin right");
        motor(a, 0, TEST_POWER);
        motor(a, 1, TEST_POWER);
        motor(a, 2, -TEST_POWER);
        motor(a, 3, -TEST_POWER);
        yield* runFor(a, 1000);
      }
      a.Serial.println("Done");
    },
  };
};

// ---------- uno_tft ----------

const uno_tft: RobotSketch = (lib) => {
  const tft = lib.tft();
  const BLACK = 0x0000;
  const RED = 0xf800;
  const GREEN = 0x07e0;
  const BLUE = 0x001f;
  const WHITE = 0xffff;
  const YELLOW = 0xffe0;
  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== uno_tft ===");
      let id = tft.readID();
      a.Serial.print("TFT ID = 0x");
      a.Serial.println(id, HEX);
      if (id === 0x0000 || id === 0xffff || id === 0xd3d3) {
        a.Serial.println("Bad ID: check the shield is pressed fully onto the Uno. Trying 0x9341 anyway.");
        id = 0x9341;
      }
      tft.begin(id);
      tft.setRotation(1); // landscape
      a.Serial.print("Size: ");
      a.Serial.print(tft.width());
      a.Serial.print(" x ");
      a.Serial.println(tft.height());

      const fills = [RED, GREEN, BLUE, WHITE, BLACK];
      const names = ["red", "green", "blue", "white", "black"];
      for (let i = 0; i < 5; i++) {
        a.Serial.print("fill ");
        a.Serial.println(names[i]);
        tft.fillScreen(fills[i]);
        yield* a.delay(600);
      }

      // test card
      tft.drawRect(0, 0, tft.width(), tft.height(), WHITE);
      tft.fillRect(10, 10, 60, 40, RED);
      tft.fillRect(80, 10, 60, 40, GREEN);
      tft.fillRect(150, 10, 60, 40, BLUE);
      tft.setTextColor(WHITE);
      tft.setTextSize(3);
      tft.setCursor(10, 70);
      tft.print("iCodeJuniors");
      tft.setTextSize(2);
      tft.setCursor(10, 110);
      tft.print("TFT ID 0x");
      tft.print(id, HEX);
      tft.setCursor(10, 140);
      tft.print(tft.width());
      tft.print(" x ");
      tft.print(tft.height());
      tft.setTextColor(YELLOW);
      tft.setCursor(10, 200);
      tft.print("eyes go here  ( o   o )");
      a.Serial.println("Done: check the test card.");
    },
    *loop() {},
  };
};

// ---------- uno_touch ----------

const uno_touch: RobotSketch = (lib) => {
  const tft = lib.tft();
  const ANALOG_CANDIDATES = ["A1", "A2", "A3"];
  const DIGITAL_CANDIDATES = [6, 7, 8, 9];
  const pairA: string[] = [];
  const pairD: number[] = [];
  let found = 0; // pair i = analog pin pairA[i] joined to digital pin pairD[i] by a touch plate
  let ts: TouchScreen | null = null;
  let XP = 0;
  let XM = "";
  let YP = "";
  let YM = 0;

  const aName = (p: string) => (p === "A1" ? "A1" : p === "A2" ? "A2" : p === "A3" ? "A3" : "A?");

  // A touch plate is a ~300-1000 ohm resistor between its 2 pins. With the analog pin pulled up
  // (~35 kohm inside the chip) and the digital pin LOW, a joined pair reads very low (< 100).
  // Every shield pin (A0-A4, D2-D9) is parked with a pull-up so the screen stays deselected
  // (CS A3 and RD A0 high) and cannot drive D6-D9 during the scan.
  const SHIELD_PINS: (string | number)[] = ["A0", "A1", "A2", "A3", "A4", 2, 3, 4, 5, 6, 7, 8, 9];
  const parkShieldPins = (a: Arduino) => {
    for (let i = 0; i < 13; i++) a.pinMode(SHIELD_PINS[i], "INPUT_PULLUP");
  };

  function* findTouchPins(a: Arduino): SketchStep {
    for (let ai = 0; ai < 3; ai++) {
      for (let d = 0; d < 4; d++) {
        parkShieldPins(a);
        a.pinMode(DIGITAL_CANDIDATES[d], "OUTPUT");
        a.digitalWrite(DIGITAL_CANDIDATES[d], LOW);
        yield* a.delay(2);
        a.analogRead(ANALOG_CANDIDATES[ai]); // first read after a channel switch is thrown away
        const v = a.analogRead(ANALOG_CANDIDATES[ai]);
        if (v < 300 && found < 2) {
          pairA[found] = ANALOG_CANDIDATES[ai];
          pairD[found] = DIGITAL_CANDIDATES[d];
          a.Serial.print("plate ");
          a.Serial.print(found + 1);
          a.Serial.print(": ");
          a.Serial.print(aName(pairA[found]));
          a.Serial.print(" <-> D");
          a.Serial.print(pairD[found]);
          a.Serial.print("  (reading ");
          a.Serial.print(v);
          a.Serial.println(")");
          found++;
        }
      }
    }
    parkShieldPins(a); // tft.begin() sets the pins up for the screen again
  }

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== uno_touch ===  (don't touch the screen yet)");
      yield* findTouchPins(a);
      const id = tft.readID();
      tft.begin(id === 0 || id === 0xffff || id === 0xd3d3 ? 0x9341 : id);
      tft.setRotation(1);
      tft.fillScreen(0x0000);
      tft.setTextColor(0xffff);
      tft.setTextSize(2);
      tft.setCursor(10, 10);

      if (found !== 2) {
        a.Serial.println("FAIL: did not find 2 touch plates. Check the shield is seated; don't touch while starting.");
        tft.print("Touch pins NOT found");
        while (true) yield* a.spin();
      }
      // plate 1 = X (XM analog, XP digital), plate 2 = Y (YP analog, YM digital). Swapped X/Y is fine for now.
      XM = pairA[0];
      XP = pairD[0];
      YP = pairA[1];
      YM = pairD[1];
      ts = lib.touchScreen(XP, YP, XM, YM, 300);
      a.Serial.print("Use: XP=D");
      a.Serial.print(XP);
      a.Serial.print(" XM=");
      a.Serial.print(aName(XM));
      a.Serial.print(" YP=");
      a.Serial.print(aName(YP));
      a.Serial.print(" YM=D");
      a.Serial.println(YM);
      tft.print("Touch the 4 corners");
      a.Serial.println("Now press the screen (corners: TL, TR, BL, BR)...");
    },
    *loop(a) {
      const p = ts!.getPoint();
      a.pinMode(XM, "OUTPUT"); // shared with the screen: give them back after every read
      a.pinMode(YP, "OUTPUT");
      if (p.z > 100 && p.z < 1000) {
        a.Serial.print("raw x:");
        a.Serial.print(p.x);
        a.Serial.print(" y:");
        a.Serial.print(p.y);
        a.Serial.print(" pressure:");
        a.Serial.println(p.z);
        const sx = a.map(p.x, 100, 920, 0, tft.width()); // rough guess until calibrated
        const sy = a.map(p.y, 100, 920, 0, tft.height());
        tft.fillCircle(a.constrain(sx, 0, tft.width() - 1), a.constrain(sy, 0, tft.height() - 1), 3, 0x07e0);
        yield* a.delay(60);
      }
    },
  };
};

// ---------- uno_sd ----------

const uno_sd: RobotSketch = (lib) => {
  const PIN_SD_CS = 10;
  const card = lib.sdCard();
  const volume = lib.sdVolume();
  const SD = lib.SD;

  const listRoot = (a: Arduino) => {
    const root = SD.open("/")!;
    a.Serial.println("Root folder:");
    while (true) {
      const f = root.openNextFile();
      if (!f) break;
      a.Serial.print("  ");
      a.Serial.print(f.name());
      if (f.isDirectory()) a.Serial.println("/");
      else {
        a.Serial.print("  ");
        a.Serial.print(f.size());
        a.Serial.println(" bytes");
      }
      f.close();
    }
    root.close();
  };

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial.println("\n=== uno_sd ===");
      a.pinMode(PIN_SD_CS, "OUTPUT");

      if (!card.init(0, PIN_SD_CS)) {
        a.Serial.println("FAIL: no card (is it pushed in fully? 2-32 GB?)");
        return;
      }
      a.Serial.print("Card type: ");
      switch (card.type()) {
        case SD_CARD_TYPE_SD1:
          a.Serial.println("SD1");
          break;
        case SD_CARD_TYPE_SD2:
          a.Serial.println("SD2");
          break;
        case SD_CARD_TYPE_SDHC:
          a.Serial.println("SDHC");
          break;
        default:
          a.Serial.println("unknown");
      }
      if (!volume.init(card)) {
        a.Serial.println("FAIL: no FAT16/FAT32 partition. Format the card as FAT32.");
        return;
      }
      a.Serial.print("Format: FAT");
      a.Serial.println(volume.fatType());
      if (volume.fatType() !== 32) a.Serial.println("CHECK: v1 expects FAT32");
      const mb = Math.trunc((volume.blocksPerCluster() * volume.clusterCount()) / 2048);
      a.Serial.print("Size: ");
      a.Serial.print(mb);
      a.Serial.println(" MB");

      if (!SD.begin(PIN_SD_CS)) {
        a.Serial.println("FAIL: SD.begin");
        return;
      }
      const name = "ICJTEST.TXT";
      SD.remove(name);
      let f = SD.open(name, FILE_WRITE);
      if (!f) {
        a.Serial.println("FAIL: cannot write (card locked?)");
        return;
      }
      f.print("iCodeJuniors SD test 0123456789");
      f.close();

      f = SD.open(name);
      const buf = f ? f.read(39) : "";
      const n = buf.length;
      if (f) f.close();
      const ok = n === 31 && buf === "iCodeJuniors SD test 0123456789";
      a.Serial.println(ok ? "Write + read back: OK" : "FAIL: read back does not match");

      listRoot(a);
      SD.remove(name);
      a.Serial.println(ok ? "PASS" : "CHECK the messages above");
    },
    *loop() {},
  };
};

// ---------- esp_identity ----------

const esp_identity: RobotSketch = (lib) => {
  const { ESP, psramFound } = lib.esp;
  return {
    *setup(a) {
      a.Serial.begin(115200);
      // while (!Serial && millis() < 3000) {}: the bench's USB is always there
      yield* a.delay(200);
      a.Serial.println("\n=== esp_identity ===");
      a.Serial.print(cFormat("Chip:      %s rev %d, %d cores, %lu MHz\n", ESP.getChipModel(), ESP.getChipRevision(), ESP.getChipCores(), ESP.getCpuFreqMHz()));
      a.Serial.print(cFormat("Flash:     %lu bytes (%.1f MB) at %lu Hz\n", ESP.getFlashChipSize(), ESP.getFlashChipSize() / 1048576.0, ESP.getFlashChipSpeed()));
      if (psramFound()) {
        a.Serial.print(cFormat("PSRAM:     found, %lu bytes (%.1f MB), free %lu\n", ESP.getPsramSize(), ESP.getPsramSize() / 1048576.0, ESP.getFreePsram()));
      } else {
        a.Serial.println("PSRAM:     NOT found  (try PSRAM: QSPI PSRAM)");
      }
      a.Serial.print(cFormat("Heap:      %lu bytes free\n", ESP.getFreeHeap()));
      const mac = ESP.getEfuseMac();
      const byte = (shift: number) => Number((mac >> BigInt(shift)) & BigInt(0xff));
      a.Serial.print(cFormat("MAC:       %02X:%02X:%02X:%02X:%02X:%02X\n", byte(0), byte(8), byte(16), byte(24), byte(32), byte(40)));
      a.Serial.print(cFormat("SDK:       %s\n", ESP.getSdkVersion()));

      const ok = ESP.getChipModel().indexOf("S3") >= 0 && ESP.getFlashChipSize() >= 8 * 1048576 && psramFound();
      a.Serial.println(ok ? "PASS" : "CHECK the values above");
    },
    *loop(a) {
      yield* a.delay(5000);
      a.Serial.print(cFormat("alive, %lu s\n", Math.trunc(a.millis() / 1000)));
    },
  };
};

// ---------- esp_camera ----------

const esp_camera: RobotSketch = (lib) => {
  const { psramFound, WiFi, server } = lib.esp;
  // ELEGOO ESP32-S3 module = ESP32-S3-EYE camera wiring
  const PWDN_GPIO_NUM = -1;
  const RESET_GPIO_NUM = -1;
  const XCLK_GPIO_NUM = 15;
  const SIOD_GPIO_NUM = 4;
  const SIOC_GPIO_NUM = 5;
  const Y2_GPIO_NUM = 11;
  const Y3_GPIO_NUM = 9;
  const Y4_GPIO_NUM = 8;
  const Y5_GPIO_NUM = 10;
  const Y6_GPIO_NUM = 12;
  const Y7_GPIO_NUM = 18;
  const Y8_GPIO_NUM = 17;
  const Y9_GPIO_NUM = 16;
  const VSYNC_GPIO_NUM = 6;
  const HREF_GPIO_NUM = 7;
  const PCLK_GPIO_NUM = 13;
  let cameraOk = false;

  const startCamera = (a: Arduino) => {
    const err = lib.esp.esp_camera_init({
      pin_d: [Y2_GPIO_NUM, Y3_GPIO_NUM, Y4_GPIO_NUM, Y5_GPIO_NUM, Y6_GPIO_NUM, Y7_GPIO_NUM, Y8_GPIO_NUM, Y9_GPIO_NUM],
      pin_xclk: XCLK_GPIO_NUM,
      pin_pclk: PCLK_GPIO_NUM,
      pin_vsync: VSYNC_GPIO_NUM,
      pin_href: HREF_GPIO_NUM,
      pin_sccb_sda: SIOD_GPIO_NUM,
      pin_sccb_scl: SIOC_GPIO_NUM,
      pin_pwdn: PWDN_GPIO_NUM,
      pin_reset: RESET_GPIO_NUM,
      xclk_freq_hz: 20000000,
      // JPEG, VGA, quality 12, 2 buffers in PSRAM, grab the latest
    });
    if (err !== ESP_OK) {
      a.Serial.print(cFormat("FAIL: camera init error 0x%x (pins or camera cable)\n", err));
      return false;
    }
    const pid = lib.esp.sensorPid();
    a.Serial.print(cFormat("Sensor PID: 0x%04X  %s\n", pid, pid === 0x3660 ? "(OV3660, as expected)" : "(CHECK: not OV3660)"));
    // OV3660: brightness +1, saturation -2
    return true;
  };

  return {
    *setup(a) {
      a.Serial.begin(115200);
      // while (!Serial && millis() < 3000) {}: the bench's USB is always there
      yield* a.delay(200);
      a.Serial.println("\n=== esp_camera ===");
      a.Serial.print(cFormat("PSRAM: %s\n", psramFound() ? "found" : "NOT found (camera limited to 1 small buffer)"));

      cameraOk = startCamera(a);
      if (cameraOk) {
        for (let i = 1; i <= 5; i++) {
          const fb = lib.esp.esp_camera_fb_get();
          if (fb) a.Serial.print(cFormat("picture %d: %ux%u, %u bytes\n", i, fb.width, fb.height, fb.len));
          else a.Serial.print(cFormat("picture %d: FAILED\n", i));
          yield* a.delay(200);
        }
      }

      WiFi.softAP("iCJ-cam-test", "icodejuniors");
      a.Serial.print(cFormat('WiFi "iCJ-cam-test" ready: open http://%s\n', WiFi.softAPIP()));
      server.on("/", () => {});
      server.on("/jpg", () => {});
      server.begin();
    },
    *loop(a) {
      server.handleClient();
      yield* a.delay(2);
    },
  };
};

// ---------- link_brain_esp ----------

const link_brain_esp: RobotSketch = (lib) => {
  const { ESP } = lib.esp;
  const LINK_RX = 3;
  const LINK_TX = 40;
  const LINK_BAUD = 250000;
  const line: number[] = [];
  const LINE_SIZE = 16;

  return {
    *setup(a) {
      a.Serial.begin(115200); // USB, only if you watch with USB-C in
      // Serial1.setRxBufferSize(1024): the bench's buffer has no limit
      a.Serial1.begin(LINK_BAUD, "SERIAL_8N1", LINK_RX, LINK_TX);
      a.Serial.println("\n=== link_brain_esp: echoing on GPIO3/GPIO40 at 250000 ===");
    },
    *loop(a) {
      while (a.Serial1.available()) {
        const b = a.Serial1.read() & 0xff;
        a.Serial1.write(b);
        if (b === 10) {
          if (String.fromCharCode(...line) === "?ID") {
            a.Serial1.print(cFormat("ID %s rev%d flash=%luMB psram=%luMB\n", ESP.getChipModel(), ESP.getChipRevision(), ESP.getFlashChipSize() >> 20, ESP.getPsramSize() >> 20));
          }
          line.length = 0;
        } else if (line.length < LINE_SIZE - 1) {
          line.push(b);
        } else {
          line.length = 0;
        }
      }
    },
  };
};

// ---------- link_brain_mega ----------

const link_brain_mega: RobotSketch = () => {
  const LINK_BAUD = 250000;
  const PACKET = 32;
  const PACKETS = 1000;

  function* askId(a: Arduino): SketchStep {
    while (a.Serial3.available()) a.Serial3.read();
    a.Serial3.print("?ID\n");
    a.Serial.println("Asked ?ID, answer:");
    const t0 = a.millis();
    let any = false;
    while (a.millis() - t0 < 500) {
      if (a.Serial3.available()) {
        a.Serial.write(a.Serial3.read());
        any = true;
      } else yield* a.spin();
    }
    if (!any) a.Serial.println("  (nothing: the module does not answer)");
  }

  function* echoTest(a: Arduino): SketchStep {
    const out = new Array<number>(PACKET);
    const inn = new Array<number>(PACKET);
    let errors = 0;
    let timeouts = 0;
    let seed = 0;
    const t0 = a.millis();
    for (let p = 0; p < PACKETS; p++) {
      for (let i = 0; i < PACKET; i++) out[i] = seed++ & 0xff; // walks through every byte value
      while (a.Serial3.available()) a.Serial3.read();
      a.Serial3.write(out, PACKET);
      let got = 0;
      const tp = a.millis();
      while (got < PACKET && a.millis() - tp < 50) {
        if (a.Serial3.available()) inn[got++] = a.Serial3.read();
        else yield* a.spin();
      }
      if (got < PACKET) {
        timeouts++;
        continue;
      }
      if (inn.some((b, i) => b !== out[i])) errors++;
    }
    const ms = a.millis() - t0;
    a.Serial.print(PACKETS);
    a.Serial.print(" packets, ");
    a.Serial.print(errors);
    a.Serial.print(" errors, ");
    a.Serial.print(timeouts);
    a.Serial.print(" timeouts, ");
    a.Serial.print(ms);
    a.Serial.println(" ms");
    a.Serial.println(errors === 0 && timeouts === 0 ? "PASS" : "CHECK");
  }

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial3.begin(LINK_BAUD);
      a.Serial.println("\n=== link_brain_mega ===");
      yield* a.delay(1500); // give the module time to boot after the battery is switched on
      yield* askId(a);
      yield* echoTest(a);
      a.Serial.println("Type r to run again.");
    },
    *loop(a) {
      if (a.Serial.available() && a.Serial.read() === 114) {
        yield* askId(a);
        yield* echoTest(a);
      }
    },
  };
};

// ---------- link_screen_mega ----------

const link_screen_mega: RobotSketch = () => {
  const PIN_SCREEN_RESET = 40;
  const SCREEN_BAUD = 500000;
  const PACKET = 32;
  const PACKETS = 1000;

  function* resetScreen(a: Arduino): SketchStep {
    a.pinMode(PIN_SCREEN_RESET, "OUTPUT");
    a.digitalWrite(PIN_SCREEN_RESET, LOW);
    yield* a.delay(10);
    a.pinMode(PIN_SCREEN_RESET, "INPUT"); // release: the Uno's own 10 k pull-up brings RESET back high
  }

  function* waitForLine(a: Arduino, want: string): Generator<{ wait: number }, boolean, void> {
    let match = 0;
    const t0 = a.millis();
    while (a.millis() - t0 < 4000) {
      if (!a.Serial2.available()) {
        yield* a.spin();
        continue;
      }
      const c = String.fromCharCode(a.Serial2.read());
      match = c === want[match] ? match + 1 : c === want[0] ? 1 : 0;
      if (match === want.length) {
        a.Serial.print(want);
        a.Serial.print(" after ");
        a.Serial.print(a.millis() - t0);
        a.Serial.println(" ms");
        return true;
      }
    }
    a.Serial.print("no ");
    a.Serial.print(want);
    a.Serial.println(" within 4 s. Check D40 -> Uno RESET, Uno D1 -> D17, GND.");
    return false;
  }

  const waitForBoot = (a: Arduino) => waitForLine(a, "SCREEN BOOT");

  function* echoTest(a: Arduino): SketchStep {
    const out = new Array<number>(PACKET);
    const inn = new Array<number>(PACKET);
    let errors = 0;
    let timeouts = 0;
    let seed = 0;
    const t0 = a.millis();
    for (let p = 0; p < PACKETS; p++) {
      for (let i = 0; i < PACKET; i++) out[i] = seed++ & 0xff;
      while (a.Serial2.available()) a.Serial2.read();
      a.Serial2.write(out, PACKET);
      let got = 0;
      const tp = a.millis();
      while (got < PACKET && a.millis() - tp < 100) {
        if (a.Serial2.available()) inn[got++] = a.Serial2.read();
        else yield* a.spin();
      }
      if (got < PACKET) {
        timeouts++;
        continue;
      }
      if (inn.some((b, i) => b !== out[i])) errors++;
    }
    a.Serial.print(PACKETS);
    a.Serial.print(" packets, ");
    a.Serial.print(errors);
    a.Serial.print(" errors, ");
    a.Serial.print(timeouts);
    a.Serial.print(" timeouts, ");
    a.Serial.print(a.millis() - t0);
    a.Serial.println(" ms");
    a.Serial.println(errors === 0 && timeouts === 0 ? "PASS" : "CHECK");
  }

  function* runAll(a: Arduino): SketchStep {
    yield* resetScreen(a);
    if ((yield* waitForBoot(a)) && (yield* waitForLine(a, "SCREEN READY"))) yield* echoTest(a); // READY = start screen drawn
  }

  return {
    *setup(a) {
      a.Serial.begin(115200);
      a.Serial2.begin(SCREEN_BAUD);
      a.pinMode(PIN_SCREEN_RESET, "INPUT");
      a.Serial.println("\n=== link_screen_mega ===");
      yield* runAll(a);
      a.Serial.println("Type r to run again, x for reset only.");
    },
    *loop(a) {
      if (!a.Serial.available()) return;
      const c = String.fromCharCode(a.Serial.read());
      if (c === "r") yield* runAll(a);
      if (c === "x") {
        yield* resetScreen(a);
        yield* waitForBoot(a);
      }
    },
  };
};

// ---------- link_screen_uno ----------

const link_screen_uno: RobotSketch = (lib) => {
  const tft = lib.tft();
  let bytes = 0;
  let lastShown = 0xffffffff;
  let lastDraw = 0;

  return {
    *setup(a) {
      a.Serial.begin(500000);
      a.Serial.print("SCREEN BOOT\n");
      const id = tft.readID();
      tft.begin(id === 0 || id === 0xffff || id === 0xd3d3 ? 0x9341 : id);
      tft.setRotation(1);
      tft.fillScreen(0x0000);
      tft.setTextColor(0xffff, 0x0000);
      tft.setTextSize(2);
      tft.setCursor(10, 10);
      tft.print("link_screen_uno");
      tft.setCursor(10, 40);
      tft.print("500000 baud, echo");
      tft.setCursor(10, 70);
      tft.print("started at ");
      tft.print(a.millis());
      tft.print(" ms");
      a.Serial.print("SCREEN READY\n"); // start screen drawn: the Mega may send now
    },
    *loop(a) {
      while (a.Serial.available()) {
        a.Serial.write(a.Serial.read());
        bytes++;
      }
      // Draw only when the link is quiet: the Mega waits for each echo, so nothing is lost while drawing.
      if (bytes !== lastShown && a.millis() - lastDraw > 300 && !a.Serial.available()) {
        lastDraw = a.millis();
        lastShown = bytes;
        tft.setCursor(10, 110);
        tft.print("bytes echoed: ");
        tft.print(bytes);
        tft.print("   ");
      }
    },
  };
};

/** Every ported sketch, by its folder name in the robot project's v0.1.0/tests. */
export const SKETCHES_010: Record<string, RobotSketch> = {
  mega_battery,
  mega_buttons_led_speaker,
  mega_servo,
  mega_sonar,
  mega_line,
  mega_pir,
  mega_gyro,
  mega_motors,
  uno_tft,
  uno_touch,
  uno_sd,
  esp_identity,
  esp_camera,
  link_brain_esp,
  link_brain_mega,
  link_screen_mega,
  link_screen_uno,
};
