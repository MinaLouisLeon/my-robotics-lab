// The robot's three boards as the simulator runs them (assembly, plan W10 step A4).
// The Uno course only knows UNO_PROFILE; these live here so the course never loads them.
import { UNO_PROFILE, type BoardProfile } from "../sim/runtime";
import "../sim/robotParts";

/** Mega pin from a number or name: 13 → "D13", 54 → "A0", "A15" → "A15". */
export function megaPinName(pin: number | string): string {
  if (typeof pin === "string") return /^\d+$/.test(pin) ? megaPinName(Number(pin)) : pin;
  if (pin >= 0 && pin <= 53) return `D${pin}`;
  if (pin >= 54 && pin <= 69) return `A${pin - 54}`;
  throw new Error(`The Mega has no pin ${pin}`);
}

export const MEGA_PROFILE: BoardProfile = {
  partIds: ["mega"],
  name: "Mega",
  pinName: megaPinName,
  analog: { pins: (n) => /^A([0-9]|1[0-5])$/.test(n), max: 1023, vref: 5 },
  logicVolts: 5,
  ports: {
    Serial: { tx: "D1", rx: "D0", usb: true },
    Serial1: { tx: "D18", rx: "D19" },
    Serial2: { tx: "D16", rx: "D17" },
    Serial3: { tx: "D14", rx: "D15" },
  },
  i2c: { sda: "D20", scl: "D21" },
  reset: { pin: "RESET", bootMs: 1000 },
  // tone() takes Timer 2 (PWM on D9, D10); the Servo library takes Timer 5 (PWM on D44–D46)
  timerBusy: (s, name) => (s.tone && (name === "D9" || name === "D10")) || (s.servo && ["D44", "D45", "D46"].includes(name)),
};

/** The screen board: an Uno, with its D0/D1 used by the screen link. */
export const UNO_SCREEN_PROFILE: BoardProfile = { ...UNO_PROFILE, partIds: ["uno-screen"] };

/** ESP32-S3 GPIOs that reach the module's 4-wire cable. The others (camera, card) stay inside the module. */
const ESP_CABLE: Record<number, string> = { 3: "RX", 40: "TX" };

export const ESP_PROFILE: BoardProfile = {
  partIds: ["esp32"],
  name: "ESP32-S3",
  pinName: (pin) => {
    const n = typeof pin === "number" ? pin : /^\d+$/.test(pin) ? Number(pin) : NaN;
    if (Number.isNaN(n)) return String(pin);
    if (ESP_CABLE[n]) return ESP_CABLE[n];
    throw new Error(`GPIO${n} is not on the module's cable`);
  },
  analog: { pins: () => false, max: 4095, vref: 3.3 },
  logicVolts: 3.3,
  ports: {
    Serial: { usb: true }, // USB-C: only while the cable to the computer is in
    Serial1: { tx: "TX", rx: "RX" }, // the link: GPIO40 out, GPIO3 in
  },
};

export const ROBOT_BOARDS: BoardProfile[] = [MEGA_PROFILE, UNO_SCREEN_PROFILE, ESP_PROFILE];
