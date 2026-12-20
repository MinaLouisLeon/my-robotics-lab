// Where the robot's boards and parts sit on the assembly bench, and where each of their pins is (plan W10).
// Units: 1 = 1 cm, y up, like layout.ts. Pure data + maths: testable without three.js.
//
// Parts with legs (lib/sim/robotParts.ts) that are plugged into a breadboard have no placement of their own:
// their frame comes from the holes their legs are in.

import type { Circuit, PartInstance, PinRef } from "../sim/circuit";
import { getPart, holeGridPos, legPins } from "../sim/parts";
import { PART_BOARD_Y, PITCH, partLocalPins, toWorld, UNO_HEADERS, UNO_SIZE, type Placement, type Vec3 } from "./layout";

// ---------- the 830-hole breadboard ----------

export const BB830 = { w: 16.6, d: 5.5, h: 0.85, columns: 63, railHoles: 50 };

/** Every hole of an 830-hole breadboard in its own frame (top surface). */
export function bb830LocalHoles(): { id: string; pos: Vec3 }[] {
  const out: { id: string; pos: Vec3 }[] = [];
  const add = (id: string) => {
    const g = holeGridPos(id, BB830.columns, BB830.railHoles);
    if (g) out.push({ id, pos: [g[0] * PITCH, BB830.h, g[1] * PITCH] });
  };
  for (const rail of ["TP", "TN", "BN", "BP"]) for (let i = 1; i <= BB830.railHoles; i++) add(`${rail}${i}`);
  for (const row of "ABCDEFGHIJ") for (let c = 1; c <= BB830.columns; c++) add(`${row}${c}`);
  return out;
}

const bbHoleCache = new Map<string, Vec3>();
/** One hole of an 830-hole breadboard, in its own frame. */
export function bb830Hole(id: string): Vec3 | null {
  if (!bbHoleCache.size) for (const h of bb830LocalHoles()) bbHoleCache.set(h.id, h.pos);
  return bbHoleCache.get(id) ?? null;
}

// ---------- the Mega ----------

export const MEGA_SIZE = { w: 10.16, d: 5.33, pcb: 0.16 };
const MEGA_TOP = MEGA_SIZE.pcb + 0.85;
const M_BACK = -MEGA_SIZE.d / 2 + 0.2;
const M_FRONT = MEGA_SIZE.d / 2 - 0.2;

/** The Mega's header rows: the Uno's rows (same places from the left edge) plus the Mega's extra ones. */
export const MEGA_HEADERS: { x0: number; z: number; pins: (string | null)[] }[] = [
  { x0: -3.33, z: M_BACK, pins: ["SCL", "SDA", "AREF", "GND3", "D13", "D12", "D11", "D10", "D9", "D8"] },
  { x0: -0.63, z: M_BACK, pins: ["D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"] },
  { x0: 1.65, z: M_BACK, pins: ["D14", "D15", "D16", "D17", "D18", "D19", "D20", "D21"] },
  { x0: -2.41, z: M_FRONT, pins: [null, "IOREF", "RESET", "3V3", "5V", "GND1", "GND2", "VIN"] },
  { x0: -0.126, z: M_FRONT, pins: ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "A7"] },
  { x0: 2.156, z: M_FRONT, pins: ["A8", "A9", "A10", "A11", "A12", "A13", "A14", "A15"] },
];

/** The double header at the Mega's right end: rows of [even, odd] from the back: 5V, 22/23 … 52/53, GND. */
export const MEGA_DOUBLE = {
  x: [4.39, 4.644],
  z0: -2.159,
  rows: [["5V*", "5V*"], ...Array.from({ length: 16 }, (_, k) => [`D${22 + 2 * k}`, `D${23 + 2 * k}`]), ["GND4", "GND5"]] as string[][],
};

/** Sockets drawn but not separate pins: SDA / SCL (same as D20 / D21), AREF, IOREF, the double header's 5V. */
const MEGA_DRAWN_ONLY = new Set(["SCL", "SDA", "AREF", "IOREF", "5V*"]);

export function megaLocalSockets(): { id: string | null; pos: Vec3; clickable: boolean }[] {
  const out: { id: string | null; pos: Vec3; clickable: boolean }[] = [];
  for (const row of MEGA_HEADERS) {
    row.pins.forEach((id, i) => out.push({ id, pos: [row.x0 + i * PITCH, MEGA_TOP, row.z], clickable: id !== null && !MEGA_DRAWN_ONLY.has(id) }));
  }
  MEGA_DOUBLE.rows.forEach((pair, r) =>
    pair.forEach((id, c) => out.push({ id, pos: [MEGA_DOUBLE.x[c], MEGA_TOP, MEGA_DOUBLE.z0 + r * PITCH], clickable: !MEGA_DRAWN_ONLY.has(id) })),
  );
  return out;
}

// ---------- the screen Uno and its shield ----------

const UNO_TOP = UNO_SIZE.pcb + 0.85;
const UNO_DRAWN_ONLY = new Set(["SCL", "SDA", "AREF", "IOREF"]);

/** The Uno's sockets, VIN included (the battery powers the screen Uno). */
export function unoScreenLocalSockets(): { id: string | null; pos: Vec3; clickable: boolean }[] {
  const out: { id: string | null; pos: Vec3; clickable: boolean }[] = [];
  for (const row of UNO_HEADERS) {
    row.pins.forEach((id, i) => out.push({ id, pos: [row.x0 + i * PITCH, UNO_TOP, row.z], clickable: id !== null && !UNO_DRAWN_ONLY.has(id) }));
  }
  return out;
}

/** The TFT shield's board sits on the Uno's sockets: its underside is this high above the mat. */
export const TFT_SHIELD = { w: 7.2, d: 5.6, y: UNO_TOP + 0.12, pcb: 0.16 };

// ---------- parts with a cable or lead ending in a plug (jumpers go into the plug's top) ----------

/** A female plug at the end of a lead: where it lies in the part's frame and its pins, left to right. */
export interface LeadPlug {
  x: number;
  z: number;
  h: number;
  pins: string[];
}

export const LEAD_PLUGS: Record<string, LeadPlug> = {
  esp32: { x: 0, z: 3.4, h: 0.45, pins: ["RX", "TX", "GND", "5V"] },
  battery: { x: 1.6, z: 3.1, h: 0.45, pins: ["+", "-"] },
  motor: { x: -2.2, z: 2.4, h: 0.45, pins: ["1", "2"] },
  speaker: { x: 0, z: 2.6, h: 0.45, pins: ["+", "-"] },
};

/** Parts with male header pins sticking up (jumpers go onto the pins): pin ids left to right along local x. */
export const UP_HEADERS: Record<string, { z: number; top: number; pins: string[] }> = {
  switch: { z: 0.55, top: 1.15, pins: ["1", "2"] },
  line: { z: 0.55, top: PART_BOARD_Y + 0.16 + 0.6, pins: ["R", "M", "L", "VCC", "GND"] },
  pir: { z: 1.0, top: PART_BOARD_Y + 0.16 + 0.6, pins: ["VCC", "OUT", "GND"] },
};

export const ROBOT_SIZES: Record<string, { w: number; d: number; h: number }> = {
  mega: { w: MEGA_SIZE.w, d: MEGA_SIZE.d, h: 1.2 },
  "uno-screen": { w: UNO_SIZE.w, d: UNO_SIZE.d, h: 2.4 },
  breadboard830: { w: BB830.w, d: BB830.d, h: BB830.h },
  esp32: { w: 4.0, d: 2.8, h: 1.4 },
  battery: { w: 7.4, d: 3.8, h: 2.2 },
  switch: { w: 2.2, d: 1.6, h: 1.6 },
  motor: { w: 7.0, d: 6.6, h: 6.6 },
  speaker: { w: 2.8, d: 2.8, h: 0.8 },
  line: { w: 6.4, d: 1.8, h: 1 },
  pir: { w: 3.3, d: 2.5, h: 2.2 },
  servo: { w: 3.2, d: 3.3, h: 2.7 },
  hcsr04: { w: 4.5, d: 2.0, h: 1.4 },
};

/** Pins that take jumper wires, in the part's own frame (not legs, not covered sockets). */
export function robotLocalPins(partId: string): { id: string; pos: Vec3 }[] {
  if (partId === "mega") return megaLocalSockets().filter((s) => s.clickable && s.id).map((s) => ({ id: s.id!, pos: s.pos }));
  if (partId === "uno-screen") return unoScreenLocalSockets().filter((s) => s.clickable && s.id).map((s) => ({ id: s.id!, pos: s.pos }));
  if (partId === "breadboard830") return bb830LocalHoles();
  if (partId === "servo" || partId === "hcsr04") return partLocalPins(partId);
  const plugAt = LEAD_PLUGS[partId];
  if (plugAt) return plugAt.pins.map((id, i) => ({ id, pos: [plugAt.x + (i - (plugAt.pins.length - 1) / 2) * PITCH, plugAt.h, plugAt.z] }));
  const up = UP_HEADERS[partId];
  if (up) return up.pins.map((id, i) => ({ id, pos: [(i - (up.pins.length - 1) / 2) * PITCH, up.top, up.z] }));
  if (partId === "mx1508") return MX1508_PADS.map((id, i) => ({ id, pos: [(i - 1.5) * 0.5, MX1508_BODY.y + 0.75, MX1508_BODY.d - 0.1] }));
  return [];
}

/** The MX1508's motor outputs: a short pin on each pad, along the board's far edge (away from its legs). */
export const MX1508_PADS = ["MA1", "MA2", "MB1", "MB2"];
/** The MX1508 stands on its legs over the breadboard: its board lies `y` above the holes, reaching `d` towards row J. */
export const MX1508_BODY = { w: 2.4, d: 2.1, y: 0.25 };

// ---------- parts plugged into a breadboard ----------

/**
 * A plugged part's frame: its centre on the breadboard top (the middle of its legs) and its turn (radians,
 * three.js rotation.y). Local x runs along the legs' columns, local z towards row J. `legs` are the
 * legs' ends in that frame.
 */
export interface PlugFrame {
  center: Vec3;
  theta: number;
  legs: Record<string, Vec3>;
}

export function plugFrame(inst: PartInstance, boardAt: Placement): PlugFrame | null {
  if (!inst.plug) return null;
  const def = getPart(inst.partId);
  const legs = legPins(def);
  const world: Record<string, Vec3> = {};
  for (const leg of legs) {
    const h = bb830Hole(inst.plug.holes[leg]);
    if (!h) return null;
    world[leg] = toWorld(h, boardAt);
  }
  const pts = legs.map((l) => world[l]);
  const center: Vec3 = [avg(pts.map((p) => p[0])), BB830.h, avg(pts.map((p) => p[2]))];
  // the direction of the legs' columns: from the leftmost leg of the footprint to the rightmost
  let dx = 0;
  let dz = 0;
  if (def.legs && "pattern" in def.legs) {
    const pat = def.legs.pattern;
    const lo = legs.reduce((a, b) => (pat[b][0] < pat[a][0] ? b : a));
    const hi = legs.reduce((a, b) => (pat[b][0] > pat[a][0] ? b : a));
    if (lo !== hi) [dx, dz] = [world[hi][0] - world[lo][0], world[hi][2] - world[lo][2]];
  } else {
    [dx, dz] = [pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][2] - pts[0][2]];
  }
  if (dx === 0 && dz === 0) dx = 1;
  const theta = Math.atan2(-dz, dx);
  const local: Record<string, Vec3> = {};
  for (const leg of legs) local[leg] = toLocal(world[leg], center, theta);
  return { center, theta, legs: local };
}

function avg(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** World → a frame turned by theta round y at `center`. */
export function toLocal(p: Vec3, center: Vec3, theta: number): Vec3 {
  const x = p[0] - center[0];
  const z = p[2] - center[2];
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [x * c - z * s, p[1] - center[1], x * s + z * c];
}

/** A frame turned by theta round y at `center` → world. */
export function fromLocal(p: Vec3, center: Vec3, theta: number): Vec3 {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [center[0] + p[0] * c + p[2] * s, center[1] + p[1], center[2] - p[0] * s + p[2] * c];
}

// ---------- the robot bench ----------

/** The mat for the robot bench: wider than the course's, for two long breadboards and three boards. */
export const ROBOT_MAT = { w: 62, d: 36, center: [0, 0, -1.5] as Vec3 };

/** Where each part of the 0.1.0 robot starts. Plugged parts are not here: their legs place them. */
export const ROBOT_010_HOME: Record<string, Placement> = {
  bb1: { x: -12, z: -3, rot: 0 },
  bb2: { x: 9, z: -3, rot: 0 },
  battery: { x: -25.5, z: 6.5, rot: 0 },
  switch: { x: -25, z: -2.5, rot: 0 },
  mega: { x: -10, z: 7.5, rot: 0 },
  uno: { x: 4, z: 7.5, rot: 0 },
  esp32: { x: 22.5, z: 7, rot: 0 },
  "motor-fl": { x: -26, z: -12.5, rot: 0 },
  "motor-rl": { x: -18, z: -12.5, rot: 0 },
  "motor-fr": { x: -10, z: -12.5, rot: 0 },
  "motor-rr": { x: -2, z: -12.5, rot: 0 },
  servo: { x: 5, z: -12.5, rot: 0 },
  hcsr04: { x: 10.5, z: -12.2, rot: 0 },
  line: { x: 17.5, z: -12.2, rot: 0 },
  pir: { x: 24.5, z: -12.2, rot: 0 },
  speaker: { x: 23.5, z: -2.5, rot: 0 },
};

/** Footprint for selection outlines and for keeping parts on the mat. */
export function robotFootprint(partId: string): { w: number; d: number; h: number } {
  return ROBOT_SIZES[partId] ?? { w: 2, d: 2, h: 1 };
}

/** Every wire-taking pin of the bench in world space: boards, breadboard holes, modules, plugged parts' pads. */
export function robotPinSpots(circuit: Circuit, placementOf: (instance: string) => Placement): { ref: PinRef; pos: Vec3 }[] {
  const out: { ref: PinRef; pos: Vec3 }[] = [];
  for (const p of circuit.partList) {
    let local = robotLocalPins(p.partId);
    if (p.partId === "uno-screen") local = local.filter((l) => !circuit.coveredBy(`${p.id}:${l.id}`));
    if (p.plug) {
      const frame = plugFrame(p, placementOf(p.plug.board));
      if (!frame) continue;
      for (const l of local) out.push({ ref: `${p.id}:${l.id}`, pos: fromLocal(l.pos, frame.center, frame.theta) });
      continue;
    }
    const at = placementOf(p.id);
    for (const l of local) out.push({ ref: `${p.id}:${l.id}`, pos: toWorld(l.pos, at) });
  }
  return out;
}
