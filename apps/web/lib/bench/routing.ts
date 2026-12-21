// Where each jumper wire lies (plan W11, step B4). Pure data + maths: testable without three.js.
//
// - A wire between two holes of one breadboard, or between two breadboards side by side, lies flat on the board:
//   it runs in the free lanes between the hole rows (the gap under the top rails, the middle channel, the gap over
//   the bottom rails), with right-angle bends, like a pre-cut jumper.
// - Every other wire runs low on the mat, around the parts and the breadboards lying there (never under them), along a
//   grid path with right-angle bends. Wires that go the same way run side by side in tracks: a bundle, never on top.
// - A wire's end on a breadboard hole leaves the board flat along its column (or jogs along a lane to a free column),
//   over the board's edge, to the mat. An end on a board or module rises from the mat at the part's nearest edge.
// - No flat wire runs under a part plugged into a breadboard.
// - Where two wires cross, the one laid later lifts in a short arch over the other (plan W12).

import type { PinRef } from "../sim/circuit";
import { PITCH, toWorld, type Placement, type Vec3 } from "./layout";

/** A part lying on the mat (plugged parts sit on their breadboard and are not here). */
export interface RouteObstacle {
  id: string;
  at: Placement;
  /** Footprint along local x / z. */
  w: number;
  d: number;
}

/** A breadboard: its lanes (local z) and how far its top and edges are. */
export interface RouteBoard {
  id: string;
  at: Placement;
  w: number;
  d: number;
  /** Height of its top surface. */
  top: number;
  /** Free lanes between hole rows, local z. */
  lanes: number[];
  /** A hole's place in the board's own frame. */
  hole: (id: string) => Vec3 | null;
}

export interface RouteInput {
  wires: readonly { id: string; a: PinRef; b: PinRef }[];
  /** Where each pin is (world). */
  pin: (r: PinRef) => Vec3 | null;
  obstacles: readonly RouteObstacle[];
  boards: readonly RouteBoard[];
  mat: { w: number; d: number; center: Vec3 };
  /** Is this world point (x, z) under a part plugged into a breadboard? Flat wires keep out from under them. */
  under?: (x: number, z: number) => boolean;
  /** The top of the plugged part over this point (0: none): a wire that cannot go round one goes over it. */
  over?: (x: number, z: number) => number;
}

/** Lanes of the two breadboards the bench knows, in their own frame (z). */
export const LANES_830 = [-6.5 * PITCH, 0, 6.5 * PITCH];
export const LANES_400 = [-(1.95 + 0.38 + 4 * PITCH) / 2, 0, (1.95 + 0.38 + 4 * PITCH) / 2];

const CELL = 0.5; // grid step on the mat (cm)
const FLOOR_Y = 0.07; // a wire lying on the mat
const KEEP_OFF = 0.35; // a wire keeps this far from a part's edge when it can
const APPROACH = 0.6; // a wire comes up this far out from a part's edge
const SIDE = 0.12; // wires side by side in a bundle or lane
const FLAT = 0.09; // height above a breadboard's top of a flat wire
const WIRE_D = 0.11; // a wire's thickness
const ARCH_HALF = 0.5; // an arch over a crossing wire: 1 cm end to end (plan W12, the user's choice)
const ARCH_TOP = 0.2; // of which this much either side of the crossing is its flat top
const ARCH_UP = 0.3; // and it rises about 3 mm
const TRACKS = [0, 1, -1, 2, -2, 3, -3]; // side-by-side places in a corridor, in order of use
const LANE_TRACKS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]; // in a lane on a breadboard: never one on top of another
const COLUMN_TRACKS = [0, 1, -1]; // along a column, between its holes
/** Grid moves: +x, −x, +z, −z. The opposite of move d is d ^ 1. */
const DI = [1, -1, 0, 0];
const DJ = [0, 0, 1, -1];
/** The grid move closest to a direction. */
function dirOf(dx: number, dz: number): number {
  return Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 0 : 1) : dz >= 0 ? 2 : 3;
}
const FULL = 3; // wires in one grid corridor before it counts as full

type Rect = [number, number, number, number];

/** World ↔ a placement's own frame (quarter turns, like layout.toWorld). */
export function toPlacementLocal(p: Vec3, at: Placement): Vec3 {
  const a = (at.rot * Math.PI) / 2;
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  const x = p[0] - at.x;
  const z = p[2] - at.z;
  return [x * c - z * s, p[1], x * s + z * c];
}

/** A footprint as a world rectangle [x0, x1, z0, z1]. */
function rectOf(o: { at: Placement; w: number; d: number }, grow = 0): Rect {
  const across = o.at.rot % 2 === 1;
  const hw = (across ? o.d : o.w) / 2 + grow;
  const hd = (across ? o.w : o.d) / 2 + grow;
  return [o.at.x - hw, o.at.x + hw, o.at.z - hd, o.at.z + hd];
}

const inRect = (r: Rect, x: number, z: number) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];

/** The point just outside a rectangle nearest to (x, z), `out` beyond its edge. */
function outside(r: Rect, x: number, z: number, out: number): [number, number] {
  const d = [x - r[0], r[1] - x, z - r[2], r[3] - z];
  const k = d.indexOf(Math.min(...d));
  if (k === 0) return [r[0] - out, z];
  if (k === 1) return [r[1] + out, z];
  if (k === 2) return [x, r[2] - out];
  return [x, r[3] + out];
}

// ---------- the grid ----------

class Grid {
  readonly nx: number;
  readonly nz: number;
  readonly x0: number;
  readonly z0: number;
  /** Inside a part or a breadboard: no wire goes there. */
  readonly wall: Uint8Array;
  /** Close to one: a wire goes there only when it must. */
  readonly near: Uint8Array;
  /** Wires already running along (h) and across (v) each cell. */
  readonly h: Uint8Array;
  readonly v: Uint8Array;
  constructor(mat: RouteInput["mat"], walls: Rect[], margins: Rect[]) {
    this.x0 = mat.center[0] - mat.w / 2;
    this.z0 = mat.center[2] - mat.d / 2;
    this.nx = Math.ceil(mat.w / CELL) + 1;
    this.nz = Math.ceil(mat.d / CELL) + 1;
    const n = this.nx * this.nz;
    this.wall = new Uint8Array(n);
    this.near = new Uint8Array(n);
    this.h = new Uint8Array(n);
    this.v = new Uint8Array(n);
    for (let i = 0; i < this.nx; i++)
      for (let j = 0; j < this.nz; j++) {
        const [x, z] = this.at(i, j);
        if (walls.some((r) => inRect(r, x, z))) this.wall[j * this.nx + i] = 1;
        else if (margins.some((r) => inRect(r, x, z))) this.near[j * this.nx + i] = 1;
      }
  }
  at(i: number, j: number): [number, number] {
    return [this.x0 + i * CELL, this.z0 + j * CELL];
  }
  cell(x: number, z: number): [number, number] {
    return [Math.max(0, Math.min(this.nx - 1, Math.round((x - this.x0) / CELL))), Math.max(0, Math.min(this.nz - 1, Math.round((z - this.z0) / CELL)))];
  }

  /**
   * A* with right-angle moves. Turning costs extra (clean bends); a corridor other wires already use costs less (a
   * bundle) until it is full; walls are closed (`hard`) or very dear (the second try, so a wire always gets a path).
   * `out`: the first move (straight out from the part or board the wire comes from); `into`: the last one.
   */
  path(from: [number, number], to: [number, number], hard: boolean, out = -1, into = -1): [number, number][] | null {
    const { nx, nz } = this;
    const [si, sj] = this.cell(...from);
    const [ti, tj] = this.cell(...to);
    const N = nx * nz;
    const key = (c: number, dir: number) => c * 4 + dir;
    const g = new Float32Array(N * 4).fill(Infinity);
    const prev = new Int32Array(N * 4).fill(-1);
    const heap = new MinHeap();
    const start = sj * nx + si;
    const goal = tj * nx + ti;
    const h = (c: number) => Math.abs((c % nx) - ti) + Math.abs(Math.floor(c / nx) - tj);
    for (let d = 0; d < 4; d++) {
      if (out >= 0 && d !== out) continue;
      g[key(start, d)] = 0;
      heap.push(key(start, d), h(start));
    }
    while (heap.size) {
      const k = heap.pop();
      const c = k >> 2;
      const dir = k & 3;
      if (c === goal && (into < 0 || dir === into || c === start)) {
        const out: [number, number][] = [];
        for (let q = k; q !== -1; q = prev[q]) out.push(this.at((q >> 2) % nx, Math.floor((q >> 2) / nx)));
        return out.reverse();
      }
      const i = c % nx;
      const j = Math.floor(c / nx);
      for (let d = 0; d < 4; d++) {
        const ni = i + DI[d];
        const nj = j + DJ[d];
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const n = nj * nx + ni;
        const ends = n === goal || n === start;
        if (this.wall[n] && !ends && hard) continue;
        if (c === start && out >= 0 && d !== out) continue;
        if (d === (dir ^ 1) && c !== start) continue; // no turning back on itself
        const turn = d !== dir && c !== start;
        const along = d < 2 ? this.h[n] : this.v[n];
        if (along === 255 && hard && !ends) continue; // a corridor found full
        const other = d < 2 ? this.v[c] : this.h[c];
        let step = along >= FULL ? 60 : along > 0 ? 0.7 : 1;
        if (turn) step += 2.5 + (other >= FULL ? 60 : 0);
        if (this.near[n] && !ends) step += 40;
        if (this.wall[n] && !ends) step += 500;
        const ng = g[k] + step;
        const nk = key(n, d);
        if (ng < g[nk]) {
          g[nk] = ng;
          prev[nk] = k;
          heap.push(nk, ng + h(n));
        }
      }
    }
    return null;
  }

  /** A corridor with no room left for one more wire: the next try goes another way. */
  crowd(a: [number, number], b: [number, number]) {
    const [ai, aj] = this.cell(...a);
    const [bi, bj] = this.cell(...b);
    const arr = aj === bj ? this.h : this.v;
    for (let i = Math.min(ai, bi); i <= Math.max(ai, bi); i++) for (let j = Math.min(aj, bj); j <= Math.max(aj, bj); j++) arr[j * this.nx + i] = 255;
  }

  /** A routed path now uses its corridors. */
  mark(pts: [number, number][]) {
    for (let i = 1; i < pts.length; i++) {
      const [ai, aj] = this.cell(...pts[i - 1]);
      const [bi, bj] = this.cell(...pts[i]);
      const arr = aj === bj ? this.h : this.v;
      for (const [ci, cj] of [
        [ai, aj],
        [bi, bj],
      ]) {
        const n = cj * this.nx + ci;
        arr[n] = Math.min(255, arr[n] + 1);
      }
    }
  }
}

class MinHeap {
  private k: number[] = [];
  private f: number[] = [];
  get size() {
    return this.k.length;
  }
  push(k: number, f: number) {
    this.k.push(k);
    this.f.push(f);
    let i = this.k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p] <= this.f[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.k[0];
    const lk = this.k.pop()!;
    const lf = this.f.pop()!;
    if (this.k.length) {
      this.k[0] = lk;
      this.f[0] = lf;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.k.length && this.f[l] < this.f[m]) m = l;
        if (r < this.k.length && this.f[r] < this.f[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.k[a], this.k[b]] = [this.k[b], this.k[a]];
    [this.f[a], this.f[b]] = [this.f[b], this.f[a]];
  }
}

/** Keeps only the corners of a grid path. */
function corners(pts: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    if (a && c && ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]))) continue;
    out.push(b);
  }
  return out;
}

/**
 * Side-by-side places for parallel runs: a run on line `base` takes the first place (base + t × SIDE, t from `order`)
 * that no earlier parallel run of the same group comes within a wire's thickness of, where their spans overlap, and
 * that `ok` accepts. Places on neighbouring lines count too, so two corridors never squeeze their wires together.
 */
class Tracks {
  private used = new Map<string, { pos: number; lo: number; hi: number; owner?: string }[]>();
  /** The free places for a run, in order (without taking one); places held for `owner` itself do not count. */
  free(group: string, base: number, lo: number, hi: number, order = TRACKS, owner?: string): number[] {
    const near = (this.used.get(group) ?? []).filter((u) => (!owner || u.owner !== owner) && u.lo <= hi + SIDE && u.hi >= lo - SIDE);
    const ok = (t: number) => near.every((u) => Math.abs(u.pos - (base + t * SIDE)) >= WIRE_D);
    return order.filter(ok);
  }
  hold(group: string, pos: number, lo: number, hi: number, owner?: string) {
    const list = this.used.get(group) ?? [];
    list.push({ pos, lo, hi, owner });
    this.used.set(group, list);
  }

}

// ---------- the ends ----------

/** A wire's end on a breadboard: a hole, or the place it comes down onto the board from a pin on a plugged part. */
interface BoardEnd {
  board: RouteBoard;
  /** On the board, its own frame. */
  local: Vec3;
  /** From the pin to `local` (world), when the end is not a hole. */
  lead: Vec3[];
}

/** A wire's end on the mat: from its pin down to the floor point, which the grid path leaves along `out`. */
interface MatEnd {
  path: Vec3[];
  floor: [number, number];
  out: number;
}

/**
 * Every wire's path, world space, from its `a` pin to its `b` pin. Missing pins give no path.
 */
export function routeWires(input: RouteInput): Map<string, Vec3[]> {
  const out = new Map<string, Vec3[]>();
  const boardOf = new Map(input.boards.map((b) => [b.id, b]));
  const solid = input.obstacles.map((o) => ({ id: o.id, r: rectOf(o) }));
  const walls = [...solid.map((s) => s.r), ...input.boards.map((b) => rectOf(b))];
  const margins = [...input.obstacles.map((o) => rectOf(o, KEEP_OFF)), ...input.boards.map((b) => rectOf(b, KEEP_OFF))];
  const grid = new Grid(input.mat, walls, margins);
  const matTracks = new Tracks();
  const boardTracks = new Tracks();
  const under = input.under ?? (() => false);

  /** No point of these runs (world) lies under a plugged part, but `skip` from the first point (a hole: a part's leg may stand next to it). */
  const clear = (pts: Vec3[], skip = PITCH * 0.9): boolean => {
    const f = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.05));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        if (Math.hypot(x - f[0], z - f[2]) < skip) continue;
        if (under(x, z)) return false;
      }
    }
    return true;
  };
  /** When no way round a plugged part is clear: the same path, its flat part lifted over the parts it passes under. */
  const overParts = (pts: Vec3[], top: number): Vec3[] => {
    const over = input.over;
    if (!over) return pts;
    let h = 0;
    for (const p of pts.slice(1, -1)) h = Math.max(h, over(p[0], p[2]));
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      for (let k = 0; k <= 10; k++) h = Math.max(h, over(a[0] + ((b[0] - a[0]) * k) / 10, a[2] + ((b[2] - a[2]) * k) / 10));
    }
    if (h <= 0) return pts;
    return pts.map((p, i) => (i === 0 || i === pts.length - 1 || Math.abs(p[1] - top) > 0.05 ? p : [p[0], h + 0.15, p[2]]));
  };

  const boardEnd = (r: PinRef, p: Vec3): BoardEnd | null => {
    const [id, hole] = r.split(":");
    const board = boardOf.get(id);
    const local = board?.hole(hole);
    if (board && local) return { board, local, lead: [] };
    // a pin on a part plugged into a breadboard (MX1508 + / −): up off its pad, out from under the part, onto the board
    const host = input.boards.find((b) => inRect(rectOf(b), p[0], p[2]) && p[1] > b.top - 0.01);
    if (!host) return null;
    const lp = toPlacementLocal(p, host.at);
    const y = host.top + FLAT;
    let best: Vec3 | null = null;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      for (let d = 0; d < 4; d += 0.05) {
        const q: Vec3 = [lp[0] + dx * d, y, lp[2] + dz * d];
        if (Math.abs(q[0]) > host.w / 2 - 0.2 || Math.abs(q[2]) > host.d / 2) break;
        const w = toWorld(q, host.at);
        if (under(w[0], w[2])) continue;
        const q2: Vec3 = [q[0] + dx * 0.15, y, q[2] + dz * 0.15];
        if (!best || d < Math.hypot(best[0] - lp[0], best[2] - lp[2])) best = q2;
        break;
      }
    if (!best) return null;
    const lift = p[1] + 0.25;
    const lead = [p, [p[0], lift, p[2]] as Vec3, toWorld([best[0], lift, best[2]], host.at)];
    return { board: host, local: best, lead };
  };

  /** Free side-by-side places along a lane (board frame z) for a run between lo and hi (x). */
  const laneZs = (board: RouteBoard, lane: number, lo: number, hi: number): number[] =>
    boardTracks.free(`${board.id}|L`, lane, lo, hi, LANE_TRACKS).map((t) => lane + t * SIDE);
  /** Free places along a column (board frame x) for a run between lo and hi (z). */
  const columnXs = (board: RouteBoard, x: number, lo: number, hi: number) =>
    boardTracks.free(`${board.id}|C`, x, lo, hi, COLUMN_TRACKS).map((t) => x + t * SIDE);
  const holdLane = (board: RouteBoard, z: number, x0: number, x1: number) => boardTracks.hold(`${board.id}|L`, z, Math.min(x0, x1), Math.max(x0, x1));
  const holdColumn = (board: RouteBoard, x: number, z0: number, z1: number) => boardTracks.hold(`${board.id}|C`, x, Math.min(z0, z1), Math.max(z0, z1));

  /**
   * From a point on a board (its frame) flat along its column, beside the column's other wires, to z = `to`. The
   * first clear place, or null. Returns the local points after `a` and the column place used.
   */
  const alongColumn = (board: RouteBoard, a: Vec3, to: number): { pts: Vec3[]; x: number } | null => {
    const y = board.top + FLAT;
    for (const x of columnXs(board, a[0], Math.min(a[2], to), Math.max(a[2], to))) {
      const pts: Vec3[] = x === a[0] ? [[a[0], y, a[2]], [a[0], y, to]] : [[a[0], y, a[2]], [x, y, a[2]], [x, y, to]];
      if (clear([a, ...pts].map((p) => toWorld(p, board.at)))) return { pts, x };
    }
    return null;
  };

  /** Flat on one board between a and b (its frame): along a column, a lane, a column. Null when no lane is clear. */
  const flatOnBoard = (board: RouteBoard, a: Vec3, b: Vec3): Vec3[] | null => {
    const lanes = [...board.lanes].sort((l1, l2) => Math.abs(a[2] - l1) + Math.abs(b[2] - l1) - (Math.abs(a[2] - l2) + Math.abs(b[2] - l2)));
    const W = (pts: Vec3[]) => pts.map((p) => toWorld(p, board.at));
    if (Math.abs(a[0] - b[0]) < 1e-6) {
      // the same column: straight along it
      const col = alongColumn(board, a, b[2]);
      if (col && Math.abs(col.x - b[0]) < 1e-6) {
        holdColumn(board, col.x, a[2], b[2]);
        return W([a, ...col.pts, b]);
      }
    }
    for (const lane of lanes) {
      for (const z of laneZs(board, lane, Math.min(a[0], b[0]), Math.max(a[0], b[0]))) {
        const ca = alongColumn(board, a, z);
        const cb = alongColumn(board, b, z);
        if (!ca || !cb) continue;
        const run: Vec3[] = [ca.pts[ca.pts.length - 1], cb.pts[cb.pts.length - 1]];
        if (!clear(W(run), 0)) continue;
        holdColumn(board, ca.x, a[2], z);
        holdColumn(board, cb.x, b[2], z);
        holdLane(board, z, ca.x, cb.x);
        return W([a, ...ca.pts, ...[...cb.pts].reverse(), b]);
      }
    }
    return null;
  };

  /** From a board end, flat along its column (or along a lane to a free column first) over the board's edge to the mat. */
  const offBoard = (e: BoardEnd, towards: Vec3): MatEnd => {
    const { board } = e;
    const t = toPlacementLocal(towards, board.at);
    const first = t[2] >= e.local[2] ? 1 : -1;
    const y = board.top + FLAT;
    const W = (pts: Vec3[]) => pts.map((p) => toWorld(p, board.at));
    const finish = (local: Vec3[], side: number): MatEnd => {
      const world = W(local);
      const f = world[world.length - 1];
      const o = toWorld([0, 0, side], board.at);
      const c = toWorld([0, 0, 0], board.at);
      const out = dirOf(o[0] - c[0], o[2] - c[2]);
      const last = local[local.length - 1];
      // the drop over the edge: hold its line on the mat too, so no mat wire runs in it
      // (it stops short of the floor point: the wire's own first run on the mat leaves from there on this line)
      const wEdge = toWorld([last[0], 0, (side * board.d) / 2], board.at);
      const wStop = toWorld([last[0], 0, (side * board.d) / 2 + side * (APPROACH - 0.3)], board.at);
      if (out < 2) matTracks.hold("h", f[2], Math.min(wStop[0], wEdge[0]), Math.max(wStop[0], wEdge[0]));
      else matTracks.hold("v", f[0], Math.min(wStop[2], wEdge[2]), Math.max(wStop[2], wEdge[2]));
      return { path: [...e.lead, ...world], floor: [f[0], f[2]], out };
    };
    // straight out along its column on the near side, else along a lane to a free column on that side, then the
    // same on the far side
    const [hx, , hz] = e.local;
    const lanes = [...board.lanes].sort((l1, l2) => Math.abs(l1 - hz) - Math.abs(l2 - hz));
    const steps = Array.from({ length: 60 }, (_, i) => (i >> 1) + 1).map((k, i) => (i % 2 ? -k : k) * (t[0] >= hx ? 1 : -1) * PITCH);
    for (const side of [first, -first]) {
      const edge = (side * board.d) / 2;
      const col = alongColumn(board, e.local, edge);
      if (col) {
        holdColumn(board, col.x, e.local[2], edge);
        return finish([e.local, ...col.pts, [col.x, FLOOR_Y, edge + side * APPROACH]], side);
      }
      // a part over this column: along a lane (between the hole and this edge, or the nearest) to a free column
      const toward = lanes.filter((l) => (l - hz) * side >= 0);
      for (const lane of toward.length ? toward : lanes)
        for (const dx of steps) {
          const x2 = hx + dx;
          if (Math.abs(x2) > board.w / 2 - 0.2) continue;
          for (const z of laneZs(board, lane, Math.min(hx, x2), Math.max(hx, x2)).slice(0, 3)) {
            const ca = alongColumn(board, e.local, z);
            if (!ca) continue;
            const turn: Vec3 = [x2, y, z];
            if (!clear(W([ca.pts[ca.pts.length - 1], turn]), 0)) continue;
            const cb = alongColumn(board, turn, edge);
            if (!cb || !clear(W([turn, ...cb.pts]), 0)) continue;
            holdColumn(board, ca.x, hz, z);
            holdLane(board, z, ca.x, x2);
            holdColumn(board, cb.x, z, edge);
            return finish([e.local, ...ca.pts, ...cb.pts, [cb.x, FLOOR_Y, edge + side * APPROACH]], side);
          }
        }
    }
    // boxed in: straight out over the part
    const edge = (first * board.d) / 2;
    const local: Vec3[] = [e.local, [hx, y, hz], [hx, y, edge], [hx, FLOOR_Y, edge + first * APPROACH]];
    const lifted = overParts(W(local), y).map((p) => toPlacementLocal(p, board.at));
    return finish(lifted, first);
  };

  /** The wired pins on each part lying on the mat (world), to stagger pins one behind the other. */
  const wiredOn = new Map<string, Vec3[]>();
  for (const w of input.wires)
    for (const r of [w.a, w.b]) {
      const id = r.slice(0, r.indexOf(":"));
      const p = solid.some((s) => s.id === id) ? input.pin(r) : null;
      if (p) wiredOn.set(id, [...(wiredOn.get(id) ?? []), p]);
    }
  const blocked = (x: number, z: number) => walls.some((r) => inRect([r[0] - 0.05, r[1] + 0.05, r[2] - 0.05, r[3] + 0.05], x, z));

  /** From a pin on a part lying on the mat: over to the part's nearest open edge and down to the mat. */
  const offPart = (r: PinRef, p: Vec3): MatEnd => {
    const id = r.slice(0, r.indexOf(":"));
    const hostId = solid.find((s) => s.id === id) ? id : solid.find((s) => inRect(s.r, p[0], p[2]))?.id;
    const host = solid.find((s) => s.id === hostId)?.r;
    if (!host) return { path: [p], floor: [p[0], p[2]], out: -1 };
    const d = [p[0] - host[0], host[1] - p[0], p[2] - host[2], host[3] - p[2]];
    const OUT = [1, 0, 3, 2]; // the move away from each edge
    // the nearest edge with room outside it: the floor point and a grid step beyond it clear of every part
    const edges = [0, 1, 2, 3].sort((i, j) => d[i] - d[j]);
    const room = (k: number) => {
      const [x, z] = outside(host, ...((k < 2 ? [k ? host[1] : host[0], p[2]] : [p[0], k === 2 ? host[2] : host[3]]) as [number, number]), APPROACH);
      const o = OUT[k];
      return !blocked(x, z) && !blocked(x + DI[o] * (CELL + 0.1), z + DJ[o] * (CELL + 0.1));
    };
    const k = edges.find(room) ?? edges[0];
    // pins further in on the same line (a double header's inner row) cross higher and come down beside the outer ones
    const across = k < 2 ? 2 : 0;
    const rank = (wiredOn.get(hostId!) ?? []).filter((q) => Math.abs(q[across] - p[across]) < 0.05 && (k % 2 === 0 ? q[k < 2 ? 0 : 2] < p[k < 2 ? 0 : 2] - 0.05 : q[k < 2 ? 0 : 2] > p[k < 2 ? 0 : 2] + 0.05)).length;
    const lift = p[1] + 0.3 + rank * 0.15;
    const edgePt: [number, number] = k < 2 ? [k ? host[1] : host[0], p[2]] : [p[0], k === 2 ? host[2] : host[3]];
    const o = OUT[k];
    const along = rank * SIDE;
    const fx = edgePt[0] + DI[o] * APPROACH + (k < 2 ? 0 : along);
    const fz = edgePt[1] + DJ[o] * APPROACH + (k < 2 ? along : 0);
    const ex = edgePt[0] + DI[o] * 0.15;
    const ez = edgePt[1] + DJ[o] * 0.15;
    const path: Vec3[] = [p, [p[0], lift, p[2]], [ex, lift, ez], [fx, lift, fz], [fx, FLOOR_Y, fz]];
    // where it comes down: no mat wire runs along the edge through it
    if (o < 2) matTracks.hold("v", fx, fz - 0.15, fz + 0.15);
    else matTracks.hold("h", fz, fx - 0.15, fx + 0.15);
    return { path, floor: [fx, fz], out: o };
  };

  /**
   * A grid path from floor point s to floor point e, its straight runs placed in free side-by-side tracks. The first
   * run leaves s straight out (on s's own line) and the last comes into e on e's line: no jogs where wires land.
   */
  /** A straight run on the mat at this place keeps clear of every part and board. */
  const runFree = (horiz: boolean, pos: number, lo: number, hi: number) =>
    !walls.some((r) =>
      horiz ? pos > r[2] - 0.06 && pos < r[3] + 0.06 && hi > r[0] && lo < r[1] : pos > r[0] - 0.06 && pos < r[1] + 0.06 && hi > r[2] && lo < r[3],
    );
  const onMat = (s: MatEnd, e: MatEnd, owner: string): [number, number][] => {
    const into = e.out >= 0 ? e.out ^ 1 : -1;
    const [a0, b0] = [s.floor, e.floor];
    for (let attempt = 0; ; attempt++) {
      const last = attempt === 10;
      const hard = grid.path(a0, b0, true, s.out, into);
      const raw = (hard ?? grid.path(a0, b0, false))?.filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
      if (!raw) return [a0, [b0[0], a0[1]], b0];
      const c = corners(raw);
      if (c.length < 2) return [a0, [b0[0], a0[1]], b0];
      const runs = c.slice(1).map((b, i) => {
        const a = c[i];
        const horiz = Math.abs(a[1] - b[1]) < 1e-6;
        return { a, b, horiz, line: horiz ? a[1] : a[0], lo: horiz ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), hi: horiz ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]), at: NaN };
      });
      // the end runs lie on the floor points' own lines, when they leave / come in straight
      const r0 = runs[0];
      if (s.out >= 0 && r0.horiz === s.out < 2) r0.line = r0.horiz ? a0[1] : a0[0];
      const rl = runs[runs.length - 1];
      if (runs.length > 1 && e.out >= 0 && rl.horiz === e.out < 2) rl.line = rl.horiz ? b0[1] : b0[0];
      let full: (typeof runs)[number] | null = null;
      for (const r of runs) {
        for (const [end, f] of [
          [r0, a0],
          [rl, b0],
        ] as const)
          if (r === end) {
            r.lo = Math.min(r.lo, r.horiz ? f[0] : f[1]);
            r.hi = Math.max(r.hi, r.horiz ? f[0] : f[1]);
          }
        const t = matTracks.free(r.horiz ? "h" : "v", r.line, r.lo, r.hi, TRACKS, owner).find((t) => runFree(r.horiz, r.line + t * SIDE, r.lo, r.hi));
        if (t !== undefined) r.at = r.line + t * SIDE;
        else if (last) r.at = r.line;
        else {
          full = r;
          break;
        }
      }
      if (full) {
        // no room along this corridor: try again around it
        grid.crowd(full.a, full.b);
        continue;
      }
      grid.mark(raw);
      for (const r of runs) matTracks.hold(r.horiz ? "h" : "v", r.at, r.lo, r.hi, owner);
      const pts: [number, number][] = [a0];
      pts.push(r0.horiz ? [a0[0], r0.at] : [r0.at, a0[1]]);
      for (let i = 1; i < runs.length; i++) {
        const [p, n] = [runs[i - 1], runs[i]];
        if (p.horiz === n.horiz) continue;
        pts.push(p.horiz ? [n.at, p.at] : [p.at, n.at]);
      }
      pts.push(rl.horiz ? [b0[0], rl.at] : [rl.at, b0[1]]);
      pts.push(b0);
      return pts;
    }
  };

  const sameRow = (a: RouteBoard, b: RouteBoard) => a.at.rot === b.at.rot && Math.abs(a.at.z - b.at.z) < 0.5 && a.top === b.top;

  const order: string[] = [];
  const onTheMat: { id: string; ea: MatEnd; eb: MatEnd }[] = [];
  for (const w of input.wires) {
    const pa = input.pin(w.a);
    const pb = input.pin(w.b);
    if (!pa || !pb) continue;
    const ba = boardEnd(w.a, pa);
    const bb = boardEnd(w.b, pb);

    // flat: one breadboard, or two side by side (unless every lane there has a part over it)
    if (ba && bb && (ba.board === bb.board || sameRow(ba.board, bb.board))) {
      const bLocal = ba.board === bb.board ? bb.local : toPlacementLocal(bb.lead.length ? toWorld(bb.local, bb.board.at) : pb, ba.board.at);
      const flat = flatOnBoard(ba.board, ba.local, [bLocal[0], bb.lead.length ? bLocal[1] : ba.board.top, bLocal[2]]);
      if (flat) {
        if (ba.board !== bb.board && !bb.lead.length) flat[flat.length - 1] = pb;
        out.set(w.id, dedupe([...ba.lead, ...flat, ...[...bb.lead].reverse()]));
        order.push(w.id);
        continue;
      }
    }

    // on the mat: its ends first (every wire's), so no mat wire runs where another comes down
    const ea = ba ? offBoard(ba, pb) : offPart(w.a, pa);
    const eb = bb ? offBoard(bb, pa) : offPart(w.b, pb);
    onTheMat.push({ id: w.id, ea, eb });
    order.push(w.id);
  }
  // where each wire leaves its floor points, straight out: held for it, so the wires routed before it leave room
  for (const { id, ea, eb } of onTheMat)
    for (const f of [ea, eb])
      if (f.out >= 0) {
        const [x, z] = f.floor;
        if (f.out < 2) matTracks.hold("h", z, Math.min(x, x + DI[f.out]), Math.max(x, x + DI[f.out]), id);
        else matTracks.hold("v", x, Math.min(z, z + DJ[f.out]), Math.max(z, z + DJ[f.out]), id);
      }
  for (const { id, ea, eb } of onTheMat) {
    const mid3: Vec3[] = onMat(ea, eb, id).map(([x, z]) => [x, FLOOR_Y, z]);
    out.set(id, dedupe([...ea.path, ...mid3, ...[...eb.path].reverse()]));
  }

  // crossings: the wire laid later arches over the ones before it
  const done: Vec3[][] = [];
  for (const id of order) {
    const arched = archOver(out.get(id)!, done);
    out.set(id, arched);
    done.push(arched);
  }
  return out;
}

// ---------- crossings ----------

/** A wire's crossing with an earlier one: how far along this wire, and the other wire's height there. */
interface Crossing {
  s: number;
  y: number;
  /** This wire's own height there. */
  base: number;
}

/**
 * The path with an arch wherever it crosses an earlier wire at about the same height: about 3 mm up and 1 cm long,
 * its flat top over the crossing. Arches run over corners; arches close together merge into one.
 */
function archOver(path: Vec3[], earlier: readonly Vec3[][]): Vec3[] {
  if (path.length < 3 || !earlier.length) return path;
  // the path by length along it (xz): rises straight up take no length
  const at: number[] = [0];
  for (let i = 1; i < path.length; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const total = at[at.length - 1];
  const crossings: Crossing[] = [];
  /** Crossings close together share one arch: its flat top over all of them. */
  const arches = () => {
    const sorted = [...crossings].sort((x, y) => x.s - y.s);
    const out: { s0: number; s1: number; top: number }[] = [];
    for (const c of sorted) {
      const top = Math.max(c.base + ARCH_UP, c.y + WIRE_D + 0.05);
      const last = out[out.length - 1];
      if (last && c.s - last.s1 < 2 * ARCH_HALF) {
        last.s1 = c.s;
        last.top = Math.max(last.top, top);
      } else out.push({ s0: c.s, s1: c.s, top });
    }
    return out;
  };
  let groups = arches();
  const lift = (s: number, base: number) => {
    // never at the pins themselves
    if (Math.min(s, total - s) < 0.05) return base;
    let y = base;
    for (const g of groups) {
      const d = s < g.s0 ? g.s0 - s : s > g.s1 ? s - g.s1 : 0;
      if (d >= ARCH_HALF) continue;
      const f = d <= ARCH_TOP ? 1 : 1 - (d - ARCH_TOP) / (ARCH_HALF - ARCH_TOP);
      y = Math.max(y, base + (g.top - base) * f);
    }
    return y;
  };
  for (let round = 0; round < 8; round++) {
    let found = false;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const len = at[i] - at[i - 1];
      if (len < 1e-6) continue;
      for (const other of earlier)
        for (let k = 1; k < other.length; k++) {
          const hit = meet(a, b, other[k - 1], other[k]);
          if (!hit) continue;
          const s = at[i - 1] + hit.t * len;
          const base = a[1] + (b[1] - a[1]) * hit.t;
          // first by this wire's own height (a wire well above or below passes without an arch); then, with the
          // arches in, only where an arch itself comes close to a wire. The other wire's heights near the crossing
          // count: a slope there rises within a wire's thickness of it.
          const y = round === 0 ? base : lift(s, base);
          const D = WIRE_D + (round === 0 ? 0.1 : 0.06);
          if (y < hit.lo - D || y > hit.hi + D) continue;
          if (crossings.some((c) => Math.abs(c.s - s) < 0.03 && Math.abs(c.y - hit.hi) < 0.02)) continue;
          crossings.push({ s, y: hit.hi, base });
          groups = arches();
          found = true;
        }
    }
    if (!found) break;
  }
  if (!crossings.length) return path;
  // the new points: every corner, and the knots of each arch inside the segments
  const knots = groups.flatMap((g) => [g.s0 - ARCH_HALF, g.s0 - ARCH_TOP, g.s0, g.s1, g.s1 + ARCH_TOP, g.s1 + ARCH_HALF]).filter((s) => s > 0.05 && s < total - 0.05);
  const res: Vec3[] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const [s0, s1] = [at[i - 1], at[i]];
    if (s1 - s0 > 1e-6)
      for (const s of knots.filter((s) => s > s0 + 1e-4 && s < s1 - 1e-4).sort((x, y) => x - y)) {
        const t = (s - s0) / (s1 - s0);
        const base = a[1] + (b[1] - a[1]) * t;
        res.push([a[0] + (b[0] - a[0]) * t, lift(s, base), a[2] + (b[2] - a[2]) * t]);
      }
    res.push(i === path.length - 1 ? b : [b[0], lift(s1, b[1]), b[2]]);
  }
  return dedupe(res);
}

/**
 * Where run a→b meets the other wire's run u→v in plan (xz): the place along a→b (0…1) and the other wire's lowest and
 * highest point within a wire's thickness of the crossing. Rises straight up and parallel runs never count (tracks keep
 * wires apart along their length).
 */
function meet(a: Vec3, b: Vec3, u: Vec3, v: Vec3): { t: number; lo: number; hi: number } | null {
  // far above this run, even with its arches (they may stack a few high): never a crossing
  if (Math.min(u[1], v[1]) > Math.max(a[1], b[1]) + 1.5) return null;
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const ex = v[0] - u[0];
  const ez = v[2] - u[2];
  const lb = Math.hypot(ex, ez);
  if (lb < 1e-6 || Math.max(u[1], v[1]) < Math.min(a[1], b[1]) - WIRE_D - 0.05) return null;
  const den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((u[0] - a[0]) * ez - (u[2] - a[2]) * ex) / den;
  const s = ((u[0] - a[0]) * dz - (u[2] - a[2]) * dx) / den;
  // a wire's own thickness past either end counts as meeting (a corner)
  const ma = WIRE_D / Math.hypot(dx, dz);
  const mb = WIRE_D / lb;
  if (t < -ma || t > 1 + ma || s < -mb || s > 1 + mb) return null;
  const w = (WIRE_D + 0.05) / lb;
  const ys = [s - w, s, s + w].map((q) => Math.max(0, Math.min(1, q))).map((q) => u[1] + (v[1] - u[1]) * q);
  return { t: Math.max(0, Math.min(1, t)), lo: Math.min(...ys), hi: Math.max(...ys) };
}

/** Drops points that repeat the one before. */
function dedupe(pts: Vec3[]): Vec3[] {
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 1e-4);
}
