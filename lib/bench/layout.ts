// Where everything sits on the 3D bench. Units: 1 = 1 cm. y is up.
// Each part has a placement on the mat (position + quarter turns) that the student can change
// by dragging; pin positions are worked out from it, so wires follow the parts.
// Pure data + maths: testable without three.js.

import type { PinRef } from "../sim/circuit";
import { BB_COLUMNS, BB_RAIL_HOLES, BB_RAILS, BB_ROWS } from "../sim/parts";

export type Vec3 = [number, number, number];

export const PITCH = 0.254; // 2.54 mm header pitch

/** Where a part is on the mat: centre x / z, and how many quarter turns (0–3) it is rotated. */
export interface Placement {
  x: number;
  z: number;
  rot: number;
}

/** Local → world. Matches a three.js group with position [x, 0, z] and rotation.y = rot·90°. */
export function toWorld(local: Vec3, p: Placement): Vec3 {
  const a = (p.rot * Math.PI) / 2;
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  return [p.x + local[0] * c + local[2] * s, local[1], p.z - local[0] * s + local[2] * c];
}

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
  pos: Vec3; // where a wire plugs in (top of the socket / tip of the pin), world space
}

/** The Uno's sockets in the board's own frame. */
export function unoLocalSockets(): { id: string | null; pos: Vec3; clickable: boolean }[] {
  const out: { id: string | null; pos: Vec3; clickable: boolean }[] = [];
  for (const row of UNO_HEADERS) {
    row.pins.forEach((id, i) => {
      out.push({ id, pos: [row.x0 + i * PITCH, UNO_TOP, row.z], clickable: id !== null && !UNO_DRAWN_ONLY.has(id) });
    });
  }
  return out;
}

// ---------- the breadboard ----------

export const BB_SIZE = { w: 8.25, d: 5.5, h: 0.85 };
const BB_ROW_Z: Record<string, number> = Object.fromEntries(
  BB_ROWS.map((r, i) => [r, i < 5 ? -(0.38 + (4 - i) * PITCH) : 0.38 + (i - 5) * PITCH]),
);
const BB_RAIL_Z: Record<string, number> = { TP: -2.2, TN: -1.95, BN: 1.95, BP: 2.2 };

export function bbColumnX(col: number): number {
  return (col - 1 - (BB_COLUMNS - 1) / 2) * PITCH;
}

export function bbRailX(i: number): number {
  const g = Math.floor(i / 5);
  return (g * 6 + (i % 5) - 14) * PITCH; // groups of five, one empty pitch between groups
}

/** Every breadboard hole in the board's own frame (top surface). */
export function bbLocalHoles(): { id: string; pos: Vec3 }[] {
  const out: { id: string; pos: Vec3 }[] = [];
  for (const rail of BB_RAILS) {
    for (let i = 0; i < BB_RAIL_HOLES; i++) out.push({ id: `${rail}${i + 1}`, pos: [bbRailX(i), BB_SIZE.h, BB_RAIL_Z[rail]] });
  }
  for (const row of BB_ROWS) {
    for (let c = 1; c <= BB_COLUMNS; c++) out.push({ id: `${row}${c}`, pos: [bbColumnX(c), BB_SIZE.h, BB_ROW_Z[row]] });
  }
  return out;
}

// ---------- the modules ----------

export interface PartLayout {
  /** Board size (w along the header, d across it) and thickness. */
  w: number;
  d: number;
  h: number;
  /** Pin ids along the header, left to right as seen from the Uno. */
  header: string[];
  /** Board colour. */
  color: string;
}

const PIN_H = 0.6; // male header pins stick up this much above the board

export const PART_LAYOUT: Record<string, PartLayout> = {
  servo: { w: 3.2, d: 1.25, h: 2.3, header: ["GND", "VCC", "SIG"], color: "#2a5fb0" },
  led: { w: 2.0, d: 2.0, h: 0.16, header: ["SIG", "GND"], color: "#1d2b4a" },
  hcsr04: { w: 4.5, d: 2.0, h: 0.16, header: ["VCC", "TRIG", "ECHO", "GND"], color: "#1e5fa8" },
  rgb: { w: 2.2, d: 2.0, h: 0.16, header: ["R", "G", "B", "GND"], color: "#1d2b4a" },
  buzzer: { w: 2.0, d: 2.0, h: 0.16, header: ["SIG", "GND"], color: "#1d2b4a" },
  button: { w: 2.2, d: 2.2, h: 0.16, header: ["VCC", "GND", "OUT"], color: "#1d2b4a" },
  pot: { w: 2.4, d: 2.4, h: 0.16, header: ["VCC", "OUT", "GND"], color: "#1d2b4a" },
  oled: { w: 2.8, d: 2.8, h: 0.16, header: ["GND", "VCC", "SCL", "SDA"], color: "#1d3f8f" },
};

/** The 3-pin socket at the end of the servo's lead: its height and where it lies (servo frame). */
export const SERVO_PLUG = { h: 0.4, z: 1.25 / 2 + 0.9 };

/** Height of a module's board above the mat (modules sit on short standoffs). */
export const PART_BOARD_Y = 0.3;

/** A module's pins in its own frame: the header runs along the +z edge (the side facing the Uno at home). */
export function partLocalPins(partId: string): { id: string; pos: Vec3 }[] {
  const L = PART_LAYOUT[partId];
  if (!L) return [];
  const n = L.header.length;
  // the servo's lead ends in a female socket (SERVO_PLUG): a jumper's pin goes into its top,
  // like the Uno's headers; every other module has male pins sticking up PIN_H
  const top = partId === "servo" ? SERVO_PLUG.h : PART_BOARD_Y + L.h + PIN_H;
  const z = partId === "servo" ? SERVO_PLUG.z : L.d / 2 - 0.18;
  return L.header.map((id, i) => ({ id, pos: [(i - (n - 1) / 2) * PITCH, top, z] }));
}

// ---------- the standard bench ----------

/**
 * Where each part starts (the standard bench, plan W3). Parts behind the Uno face it
 * (rot 0); parts in front are turned round (rot 2). The breadboard lies to the left,
 * turned so its power rails run towards both rows of parts.
 */
export const HOME: Record<string, Placement> = {
  uno: { x: 0, z: 0, rot: 0 },
  breadboard: { x: -10.5, z: 0, rot: 1 },
  servo: { x: -6.2, z: -7.5, rot: 0 },
  led: { x: -1.8, z: -7.2, rot: 0 },
  hcsr04: { x: 2.2, z: -7.6, rot: 0 },
  rgb: { x: 6.4, z: -7.2, rot: 0 },
  buzzer: { x: 9.8, z: -7.2, rot: 0 },
  button: { x: 13.0, z: -7.2, rot: 0 },
  pot: { x: 1.2, z: 7.4, rot: 2 },
  oled: { x: 6.6, z: 7.6, rot: 2 },
};

/** Footprint (w along local x, d along local z) for selection outlines. */
export function footprint(partId: string): { w: number; d: number; h: number } {
  if (partId === "uno") return { w: UNO_SIZE.w, d: UNO_SIZE.d, h: 1.2 };
  if (partId === "breadboard") return { w: BB_SIZE.w, d: BB_SIZE.d, h: BB_SIZE.h };
  const L = PART_LAYOUT[partId];
  return { w: L.w, d: L.d + (partId === "servo" ? 2 : 0), h: partId === "servo" ? 2.7 : 1.4 };
}

/** A part's pins in world space at a placement. */
export function pinSpots(instance: string, partId: string, p: Placement): PinSpot[] {
  const local =
    partId === "uno"
      ? unoLocalSockets().filter((s) => s.clickable && s.id).map((s) => ({ id: s.id as string, pos: s.pos }))
      : partId === "breadboard"
        ? bbLocalHoles()
        : partLocalPins(partId);
  return local.map((l) => ({ ref: `${instance}:${l.id}` as PinRef, pos: toWorld(l.pos, p) }));
}

/** Where a pin is in the world, for drawing wires. */
export function pinPosition(r: PinRef, partOf: (instance: string) => string | undefined, placementOf: (instance: string) => Placement): Vec3 | null {
  const i = r.indexOf(":");
  const instance = r.slice(0, i);
  const partId = partOf(instance);
  if (!partId) return null;
  return pinSpots(instance, partId, placementOf(instance)).find((s) => s.ref === r)?.pos ?? null;
}

// ---------- wires ----------

export type WireRole = "power" | "ground" | "signal";

/**
 * Jumper colours: red for power, black for ground, a colour per signal wire. The signal
 * colours come from the Okabe–Ito set, with no red or green, so they stay apart from the
 * power wire for colour-blind students; every wire is also named in the wires list.
 */
export const SIGNAL_COLOURS = ["#f0e442", "#56b4e9", "#e69f00", "#0072b2", "#cc79a7", "#e9eef0"];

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
  const lift = 0.6 + Math.min(dist * 0.12, 2.2);
  const top = Math.max(a[1], b[1]) + lift;
  const mid: Vec3 = [(a[0] + b[0]) / 2, top, (a[2] + b[2]) / 2];
  return [
    a,
    [a[0], a[1] + 0.45, a[2]],
    [a[0] + (mid[0] - a[0]) * 0.35, a[1] + (top - a[1]) * 0.9, a[2] + (mid[2] - a[2]) * 0.35],
    mid,
    [b[0] + (mid[0] - b[0]) * 0.35, b[1] + (top - b[1]) * 0.9, b[2] + (mid[2] - b[2]) * 0.35],
    [b[0], b[1] + 0.45, b[2]],
    b,
  ];
}

/** The mat: a self-healing cutting mat under everything. */
export const MAT = { w: 40, d: 26, center: [1.5, 0, 0] as Vec3 };
