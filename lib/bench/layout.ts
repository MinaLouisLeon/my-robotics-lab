// Where everything sits on the 3D bench. Units: 1 = 1 cm. y is up.
// The Uno lies at the origin, USB on the left (−x), digital header at the back (−z).
// Pure data + maths so the wire ends can be tested without three.js.

import type { PinRef } from "../sim/circuit";

export type Vec3 = [number, number, number];

export const PITCH = 0.254; // 2.54 mm header pitch

// ---------- the Uno ----------

export const UNO_SIZE = { w: 6.86, d: 5.34, pcb: 0.16 };
export const UNO_HEADER_H = 0.85; // female header height
const UNO_TOP = UNO_SIZE.pcb + UNO_HEADER_H;
const BACK_Z = -UNO_SIZE.d / 2 + 0.2;
const FRONT_Z = UNO_SIZE.d / 2 - 0.2;

/** A row of header sockets: pin ids (null = a socket with no lesson use) from left to right. */
export interface HeaderRow {
  x0: number;
  z: number;
  pins: (string | null)[];
}

export const UNO_HEADERS: HeaderRow[] = [
  { x0: -1.68, z: BACK_Z, pins: ["SCL", "SDA", "AREF", "GND3", "D13", "D12", "D11", "D10", "D9", "D8"] },
  { x0: 1.02, z: BACK_Z, pins: ["D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"] },
  { x0: -0.76, z: FRONT_Z, pins: [null, "IOREF", "RESET", "3V3", "5V", "GND1", "GND2", "VIN"] },
  { x0: 1.524, z: FRONT_Z, pins: ["A0", "A1", "A2", "A3", "A4", "A5"] },
];

/**
 * Sockets that exist on the real board but are not separate pins in the model:
 * SDA / SCL (same as A4 / A5), AREF, IOREF, VIN. They are drawn, not clickable.
 */
const UNO_DRAWN_ONLY = new Set(["SCL", "SDA", "AREF", "IOREF", "VIN"]);

export interface PinSpot {
  ref: PinRef;
  pos: Vec3; // where a wire plugs in (top of the socket / tip of the pin)
}

export function unoSockets(): { id: string | null; pos: Vec3; clickable: boolean }[] {
  const out: { id: string | null; pos: Vec3; clickable: boolean }[] = [];
  for (const row of UNO_HEADERS) {
    row.pins.forEach((id, i) => {
      out.push({ id, pos: [row.x0 + i * PITCH, UNO_TOP, row.z], clickable: id !== null && !UNO_DRAWN_ONLY.has(id) });
    });
  }
  return out;
}

// ---------- the parts ----------

export interface PartLayout {
  /** Board size (w along the header, d across it) and thickness. */
  w: number;
  d: number;
  h: number;
  /** Pin ids along the header, left to right as seen from the Uno. */
  header: string[];
  /** Where the part's centre sits on the mat (the standard bench). */
  home: Vec3;
  /** true: the part is in front of the Uno and turned to face it. */
  front: boolean;
  /** Board colour. */
  color: string;
}

const PIN_H = 0.6; // male header pins stick up this much above the board

// Behind the Uno (−z): parts on digital pins, near the pins they use.
// In front (+z): the potentiometer (A0) and the screen (A4 / A5).
export const PART_LAYOUT: Record<string, PartLayout> = {
  servo: { w: 3.2, d: 1.25, h: 2.3, header: ["GND", "VCC", "SIG"], home: [-6.5, 0, -7.5], front: false, color: "#2a5fb0" },
  led: { w: 2.0, d: 2.0, h: 0.16, header: ["SIG", "GND"], home: [-1.8, 0, -7.2], front: false, color: "#1d2b4a" },
  hcsr04: { w: 4.5, d: 2.0, h: 0.16, header: ["VCC", "TRIG", "ECHO", "GND"], home: [2.2, 0, -7.6], front: false, color: "#1e5fa8" },
  rgb: { w: 2.2, d: 2.0, h: 0.16, header: ["R", "G", "B", "GND"], home: [6.4, 0, -7.2], front: false, color: "#1d2b4a" },
  buzzer: { w: 2.0, d: 2.0, h: 0.16, header: ["SIG", "GND"], home: [9.8, 0, -7.2], front: false, color: "#1d2b4a" },
  button: { w: 2.2, d: 2.2, h: 0.16, header: ["VCC", "GND", "OUT"], home: [13.0, 0, -7.2], front: false, color: "#1d2b4a" },
  pot: { w: 2.4, d: 2.4, h: 0.16, header: ["VCC", "OUT", "GND"], home: [1.2, 0, 7.4], front: true, color: "#1d2b4a" },
  oled: { w: 2.8, d: 2.8, h: 0.16, header: ["GND", "VCC", "SCL", "SDA"], home: [6.6, 0, 7.6], front: true, color: "#20242a" },
};

/** Height of a part's board top above the mat (parts sit on short standoffs). */
export const PART_BOARD_Y = 0.3;

/** Pin positions of a placed part, in world space. */
export function partPins(instance: string, partId: string): PinSpot[] {
  const L = PART_LAYOUT[partId];
  if (!L) return [];
  const n = L.header.length;
  const boardTop = partId === "servo" ? 0.4 : PART_BOARD_Y + L.h;
  return L.header.map((pin, i) => {
    // local: header along x, at the edge facing the Uno (+z for parts behind it)
    const lx = (i - (n - 1) / 2) * PITCH;
    const lz = L.d / 2 + (partId === "servo" ? 0.9 : -0.18);
    // parts in front are turned 180° to face the Uno: mirror x and z
    const [x, z] = L.front ? [-lx, -lz] : [lx, lz];
    return { ref: `${instance}:${pin}` as PinRef, pos: [L.home[0] + x, boardTop + PIN_H, L.home[2] + z] };
  });
}

/** Where a pin is in the world, for drawing wires. */
export function pinPosition(r: PinRef, partOf: (instance: string) => string | undefined): Vec3 | null {
  const [instance, pin] = r.split(":");
  const partId = partOf(instance);
  if (!partId) return null;
  if (partId === "uno") return unoSockets().find((s) => s.id === pin)?.pos ?? null;
  return partPins(instance, partId).find((p) => p.ref === r)?.pos ?? null;
}

// ---------- wires ----------

export type WireRole = "power" | "ground" | "signal";

/** Jumper colours: red for power, black for ground, a colour per signal wire. */
export const SIGNAL_COLOURS = ["#f5c518", "#2fae66", "#2f80ed", "#f2994a", "#9b51e0", "#e9eef0"];

export function wireColour(role: WireRole, index: number): string {
  if (role === "power") return "#d93a2b";
  if (role === "ground") return "#23282b";
  return SIGNAL_COLOURS[index % SIGNAL_COLOURS.length];
}

/**
 * The path of a jumper wire: straight up out of each pin, then a sagging arc between.
 * Returns control points for a smooth curve.
 */
export function wirePath(a: Vec3, b: Vec3): Vec3[] {
  const dist = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const lift = 0.8 + Math.min(dist * 0.12, 2.2);
  const top = Math.max(a[1], b[1]) + lift;
  const mid: Vec3 = [(a[0] + b[0]) / 2, top, (a[2] + b[2]) / 2];
  return [a, [a[0], a[1] + 0.5, a[2]], [a[0] + (mid[0] - a[0]) * 0.35, top * 0.92, a[2] + (mid[2] - a[2]) * 0.35], mid, [b[0] + (mid[0] - b[0]) * 0.35, top * 0.92, b[2] + (mid[2] - b[2]) * 0.35], [b[0], b[1] + 0.5, b[2]], b];
}

/** The mat: a self-healing cutting mat under everything. */
export const MAT = { w: 34, d: 24, center: [3, 0, 0] as Vec3 };
