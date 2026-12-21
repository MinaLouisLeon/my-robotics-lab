// The wiring on the bench: which parts are placed, which wires join which pins,
// which pins end up electrically connected (nets), and what is wrong with it.
// Pure TypeScript, no 3D: tested on its own (step 2 of the plan).

import { getPart, getPin, holeGridPos, holeName, holeRowCol, legPins, type PartDef, type PinDef, type PinKind } from "./parts";

/** A pin on a placed part: "<instance>:<pin>", e.g. "uno:D13", "led:SIG". */
export type PinRef = `${string}:${string}`;

export interface PartInstance {
  id: string; // unique on the bench, e.g. "led"; in free build a second one is "led-2"
  partId: string; // which PartDef, e.g. "led"
  /** A shield only: the board instance it is pressed onto (its PartDef.mount says which board). */
  on?: string;
  /** A part with legs, plugged into a breadboard: the hole each leg is in. Legs in holes need no wire. */
  plug?: Plug;
}

export interface Plug {
  board: string; // the breadboard instance
  holes: Record<string, string>; // leg pin id → hole id
}

const BREADBOARDS: Record<string, { columns: number; railHoles: number }> = {
  breadboard: { columns: 30, railHoles: 25 },
  breadboard830: { columns: 63, railHoles: 50 },
};

export interface Wire {
  id: string;
  a: PinRef;
  b: PinRef;
}

export type IssueLevel = "error" | "warning";

export interface Issue {
  level: IssueLevel;
  code:
    | "short" // 5V or 3.3V wired to GND
    | "vcc-to-gnd" // a part's VCC wired to GND
    | "gnd-to-power" // a part's GND wired to 5V / 3.3V
    | "pin-to-power" // a Uno signal pin wired straight to 5V / 3.3V / GND
    | "two-outputs" // two part outputs drive the same wire
    | "output-to-power" // a part's output wired to 5V / 3.3V / GND
    | "no-power" // a part is used but its VCC / GND is not connected
    | "i2c-pin" // an I²C wire on the wrong board pin
    // robot parts (plan W10)
    | "two-supplies" // two supplies (5 V converter, battery, a board's 5V…) on one wire
    | "voltage-high" // a power input gets more than it takes
    | "voltage-low" // a power input gets less than it needs
    | "logic-level" // 5 V reaches a 3.3 V pin
    | "motor-output" // something other than a motor on a motor driver's output
    | "motor-pin" // a motor wired to a board pin or straight to power
    | "cap-reversed" // an electrolytic capacitor the wrong way round
    | "legs-joined"; // two legs of a part in holes that are joined: the part is bypassed
  message: string;
  pins: PinRef[];
}

export function ref(instance: string, pin: string): PinRef {
  return `${instance}:${pin}`;
}

export function splitRef(r: PinRef): [instance: string, pin: string] {
  const i = r.indexOf(":");
  return [r.slice(0, i), r.slice(i + 1)];
}

const isPower = (k: PinKind) => k === "power5v" || k === "power3v3" || k === "supply";

/** "2" for instance "led-2" of part "led", else "". */
function instNumber(instance: string, partId: string): string {
  return instance.startsWith(partId + "-") ? instance.slice(partId.length + 1) : "";
}

export class Circuit {
  private parts = new Map<string, PartInstance>();
  private wireList: Wire[] = [];
  private nextWire = 1;
  private netCache: { nets: PinRef[][]; byPin: Map<PinRef, PinRef[]> } | null = null;

  constructor(parts: readonly PartInstance[] = []) {
    for (const p of parts) this.addPart(p);
  }

  // ---------- parts ----------

  addPart(p: PartInstance): void {
    if (this.parts.has(p.id)) throw new Error(`A part with id "${p.id}" is already on the bench`);
    const def = getPart(p.partId); // throws for an unknown part
    if (def.mount) {
      const host = p.on ? this.parts.get(p.on) : undefined;
      // the screen Uno is an Uno: on a free bench the shield goes on the course's Uno too
      const fits = host && (host.partId === def.mount.board || (def.mount.board === "uno-screen" && host.partId === "uno"));
      if (!host || !fits) throw new Error(`${def.name} must be pressed onto a "${def.mount.board}" (on: its id)`);
      if (this.shieldOn(host.id)) throw new Error(`${this.nameOf(host.id)} already has a shield on it`);
    }
    if (p.plug) {
      const why = this.whyNotPlug(p.partId, p.plug, p.id);
      if (why) throw new Error(why);
    }
    this.parts.set(p.id, p);
    this.netCache = null;
  }

  /** Removes the part and every wire on it (and a shield pressed onto it). Parts plugged into it come out. */
  removePart(id: string): void {
    const shield = this.shieldOn(id);
    if (shield) this.removePart(shield.id);
    for (const p of this.parts.values()) if (p.plug?.board === id) this.parts.set(p.id, { ...p, plug: undefined });
    this.parts.delete(id);
    this.wireList = this.wireList.filter((w) => !w.a.startsWith(id + ":") && !w.b.startsWith(id + ":"));
    this.netCache = null;
  }

  /**
   * Parts whose inside joins are open: a power switch turned off. Its pins then stay apart (on, they are one net).
   * Only the simulation turns switches (on its own copy); the bench's checks see every switch on.
   */
  private openParts = new Set<string>();
  setOpen(id: string, open: boolean): void {
    if (this.openParts.has(id) === open) return;
    if (open) this.openParts.add(id);
    else this.openParts.delete(id);
    this.netCache = null;
  }

  get partList(): PartInstance[] {
    return [...this.parts.values()];
  }

  pinDef(r: PinRef): PinDef {
    const [inst, pin] = splitRef(r);
    const part = this.parts.get(inst);
    if (!part) throw new Error(`No part "${inst}" on the bench`);
    return getPin(part.partId, pin);
  }

  /** Name for messages, e.g. "Arduino Uno R3 D13" or "LED module SIG". */
  describe(r: PinRef): string {
    const [inst, pin] = splitRef(r);
    const part = this.parts.get(inst);
    if (!part) return r;
    const def = getPin(part.partId, pin);
    if (part.partId === "breadboard") {
      const rail = def.id.match(/^([TB])([PN])(\d+)$/);
      if (!rail) return `Breadboard ${def.id}`;
      return `Breadboard ${rail[2] === "P" ? "+" : "−"} rail (${rail[1] === "T" ? "top" : "bottom"}), hole ${rail[3]}`;
    }
    if (part.partId === "breadboard830") {
      const rail = def.id.match(/^([TB])([PN])(\d+)$/);
      const board = this.nameOf(inst).replace(/ \(830 holes\)/, "");
      if (!rail) return `${board} ${def.id}`;
      return `${board} ${rail[2] === "P" ? "+" : "−"} rail (${rail[1] === "T" ? "top" : "bottom"}), hole ${rail[3]}`;
    }
    const pdef = getPart(part.partId);
    const board = pdef.group === "board";
    const name = part.partId === "uno" ? "Uno" : pdef.short && !instNumber(inst, part.partId) ? pdef.short : this.nameOf(inst);
    return `${name} ${def.kind === "gnd" && board ? "GND" : def.id}`;
  }

  /** A part's name for people: "5 mm LED module", or "5 mm LED module 2" for instance "led-2". */
  nameOf(instance: string): string {
    const part = this.parts.get(instance);
    if (!part) return instance;
    const name = getPart(part.partId).name;
    return instance.startsWith(part.partId + "-") ? `${name} ${instance.slice(part.partId.length + 1)}` : name;
  }

  // ---------- wires ----------

  get wires(): readonly Wire[] {
    return this.wireList;
  }

  // ---------- legs in breadboard holes ----------

  /** Why a part cannot be plugged in with these holes, or null when it can. */
  whyNotPlug(partId: string, plug: Plug, self?: string): string | null {
    const def = getPart(partId);
    const legs = legPins(def);
    if (!legs.length) return `${def.name} has no legs: connect it with jumper wires.`;
    const board = this.parts.get(plug.board);
    const size = board && BREADBOARDS[board.partId];
    if (!board || !size) return `${def.name} plugs into a breadboard.`;
    const holes = legs.map((leg) => plug.holes[leg]);
    if (holes.some((h) => !h)) return `Every leg of the ${def.name} needs a hole.`;
    for (const h of holes) if (!holeGridPos(h, size.columns, size.railHoles)) return `The breadboard has no hole ${h}.`;
    if (new Set(holes).size !== holes.length) return "Two legs cannot share one hole.";
    for (const h of holes) {
      const r = ref(plug.board, h);
      const leg = this.legAt(r);
      if (leg && splitRef(leg)[0] !== self) return `${this.describe(r)} already has the ${this.nameOf(splitRef(leg)[0])}'s leg in it.`;
      if (this.wireAt(r)) return `${this.describe(r)} already has a wire in it.`;
    }
    const legsDef = def.legs!;
    if ("pattern" in legsDef) {
      // the footprint as drawn, or turned half round
      const first = holeRowCol(holes[0]);
      if (!first || holes.some((h) => !holeRowCol(h))) return `The ${def.name} goes in the middle holes (rows A–J), not the rails.`;
      const fits = [1, -1].some((sgn) =>
        legs.every((leg) => {
          const [dc, dr] = legsDef.pattern[leg];
          return holeName(first.row + sgn * dr, first.col + sgn * dc) === plug.holes[leg];
        }),
      );
      if (!fits) return `Those holes do not match the ${def.name}'s legs.`;
    } else {
      const pos = holes.map((h) => holeGridPos(h, size.columns, size.railHoles)!);
      for (let i = 0; i < pos.length; i++)
        for (let j = i + 1; j < pos.length; j++)
          if (Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]) > legsDef.reach) return `The ${def.name}'s legs do not reach that far apart.`;
    }
    return null;
  }

  /** Plugs a part's legs into breadboard holes (moving it if it was plugged in elsewhere). False when not allowed. */
  plugIn(id: string, plug: Plug): boolean {
    const p = this.parts.get(id);
    if (!p || this.whyNotPlug(p.partId, plug, id)) return false;
    this.parts.set(id, { ...p, plug: { board: plug.board, holes: { ...plug.holes } } });
    this.netCache = null;
    return true;
  }

  unplug(id: string): void {
    const p = this.parts.get(id);
    if (!p?.plug) return;
    this.parts.set(id, { ...p, plug: undefined });
    this.netCache = null;
  }

  /** The leg plugged into a breadboard hole, if any. */
  legAt(hole: PinRef): PinRef | undefined {
    const [board, h] = splitRef(hole);
    for (const p of this.parts.values()) {
      if (p.plug?.board !== board) continue;
      const leg = Object.entries(p.plug.holes).find(([, x]) => x === h);
      if (leg) return ref(p.id, leg[0]);
    }
    return undefined;
  }

  /** The hole a leg is in, if its part is plugged in. */
  holeOf(leg: PinRef): PinRef | undefined {
    const [inst, pin] = splitRef(leg);
    const p = this.parts.get(inst);
    const h = p?.plug?.holes[pin];
    return h ? ref(p!.plug!.board, h) : undefined;
  }

  /** The shield pressed onto a board, if any. */
  shieldOn(board: string): PartInstance | undefined {
    return [...this.parts.values()].find((p) => p.on === board);
  }

  /** Why a board socket cannot take a wire: the shield on top covers it (null when it is free). */
  coveredBy(r: PinRef): string | null {
    const [inst, pin] = splitRef(r);
    const shield = this.shieldOn(inst);
    if (!shield) return null;
    const mount = getPart(shield.partId).mount;
    return mount && !mount.free.includes(pin) ? this.nameOf(shield.id) : null;
  }

  /** The wire plugged into a pin, if any. A pin or hole takes one jumper wire. */
  wireAt(r: PinRef): Wire | undefined {
    return this.wireList.find((w) => w.a === r || w.b === r);
  }

  /** Why a wire from a to b cannot be added, or null when it can. */
  whyNot(a: PinRef, b: PinRef): string | null {
    this.pinDef(a); // throws for unknown pins
    this.pinDef(b);
    if (a === b) return "A wire needs two different pins.";
    for (const r of [a, b]) {
      const shield = this.coveredBy(r);
      if (shield) return `${this.describe(r)} is under the ${shield}, which uses it. Only its free sockets take a wire (they go in through the gap under the shield).`;
    }
    for (const r of [a, b]) {
      const [inst, pin] = splitRef(r);
      const part = this.parts.get(inst);
      if (part && legPins(getPart(part.partId)).includes(pin)) {
        return `${this.describe(r)} is a leg: plug the ${this.nameOf(inst)} into the breadboard, then wire to a hole in the same column.`;
      }
      const leg = this.legAt(r);
      if (leg) return `${this.describe(r)} already has the ${this.nameOf(splitRef(leg)[0])}'s leg in it. Use another hole in the same column.`;
    }
    for (const r of [a, b]) {
      if (this.wireAt(r)) {
        return `${this.describe(r)} already has a wire. To share it, run that wire to the breadboard and connect the others there.`;
      }
    }
    return null;
  }

  /** Adds a wire. Returns null when it is not allowed (see whyNot). */
  connect(a: PinRef, b: PinRef): Wire | null {
    if (this.whyNot(a, b)) return null;
    const wire = { id: `w${this.nextWire++}`, a, b };
    this.wireList.push(wire);
    this.netCache = null;
    return wire;
  }

  disconnect(wireId: string): void {
    this.wireList = this.wireList.filter((w) => w.id !== wireId);
    this.netCache = null;
  }

  clearWires(): void {
    this.wireList = [];
    this.netCache = null;
  }

  // ---------- nets ----------

  /** Every pin on the bench, in a stable order. */
  allPins(): PinRef[] {
    const out: PinRef[] = [];
    for (const p of this.parts.values()) for (const pin of getPart(p.partId).pins) out.push(ref(p.id, pin.id));
    return out;
  }

  /**
   * Groups pins that are electrically the same: joined by wires, or joined inside
   * a part (the Uno's three GND pins). Pins with no connection are left out.
   */
  nets(): PinRef[][] {
    return this.netIndex().nets;
  }

  private netIndex(): { nets: PinRef[][]; byPin: Map<PinRef, PinRef[]> } {
    if (this.netCache) return this.netCache;
    const parent = new Map<PinRef, PinRef>();
    const find = (x: PinRef): PinRef => {
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r)!;
      parent.set(x, r);
      return r;
    };
    const union = (a: PinRef, b: PinRef) => {
      for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    for (const w of this.wireList) union(w.a, w.b);
    for (const p of this.parts.values()) {
      if (p.plug) for (const [leg, h] of Object.entries(p.plug.holes)) union(ref(p.id, leg), ref(p.plug.board, h));
    }
    for (const p of this.parts.values()) {
      if (this.openParts.has(p.id)) continue;
      const groups = new Map<string, PinRef>();
      for (const pin of getPart(p.partId).pins) {
        if (!pin.internal) continue;
        const r = ref(p.id, pin.id);
        const first = groups.get(pin.internal);
        if (first) union(first, r);
        else groups.set(pin.internal, r);
      }
    }

    const groups = new Map<PinRef, PinRef[]>();
    for (const x of parent.keys()) {
      const r = find(x);
      groups.set(r, [...(groups.get(r) ?? []), x]);
    }
    // a net is only interesting when something is wired or plugged in: drop the Uno's internal-only GND group
    const wired = new Set<PinRef>(this.wireList.flatMap((w) => [w.a, w.b]));
    for (const p of this.parts.values()) if (p.plug) for (const leg of Object.keys(p.plug.holes)) wired.add(ref(p.id, leg));
    const nets = [...groups.values()].filter((net) => net.some((x) => wired.has(x)));
    const byPin = new Map<PinRef, PinRef[]>();
    for (const net of nets) for (const x of net) byPin.set(x, net);
    this.netCache = { nets, byPin };
    return this.netCache;
  }

  /** The net a pin belongs to (just the pin itself when nothing is wired to it). */
  netOf(r: PinRef): PinRef[] {
    return this.netIndex().byPin.get(r) ?? [r];
  }

  /** True when the two pins are electrically connected. */
  connected(a: PinRef, b: PinRef): boolean {
    if (a === b) return true;
    return this.netOf(a).includes(b);
  }

  // ---------- checks ----------

  /** Everything wrong with the wiring, errors first. Errors block Run. */
  check(): Issue[] {
    const issues: Issue[] = [];
    const add = (level: IssueLevel, code: Issue["code"], message: string, pins: PinRef[]) => issues.push({ level, code, message, pins });
    const kinds = (net: PinRef[]) => net.map((r) => [r, this.pinDef(r).kind] as [PinRef, PinKind]);
    const boardPin = this.boardWord();

    for (const net of this.nets()) {
      const ks = kinds(net);
      const power = ks.filter(([, k]) => isPower(k)).map(([r]) => r);
      const gnd = ks.filter(([, k]) => k === "gnd").map(([r]) => r);
      const boardGnd = gnd.filter((r) => this.isBoard(r));
      const groundRef = boardGnd[0] ?? gnd[0];

      if (power.length && gnd.length) {
        add("error", "short", `Short circuit: ${this.describe(power[0])} is wired to ground. This could damage a real board.`, [power[0], groundRef]);
      }

      // each supply makes its own voltage: two on one wire fight each other
      const sources = this.distinctSources(power);
      if (sources.length > 1) {
        add(
          "error",
          "two-supplies",
          `${this.describe(sources[0])} and ${this.describe(sources[1])} are joined, and each makes its own voltage. Never join two supplies: only GND is shared.`,
          sources.slice(0, 2),
        );
      }
      const volts = sources.length === 1 ? this.sourceVolts(sources[0]) : null;

      for (const [r, k] of ks) {
        const def = this.pinDef(r);
        if (k === "vcc" && gnd.length && !power.length) {
          add("error", "vcc-to-gnd", `${this.describe(r)} is power in: wire it to ${def.accepts && def.accepts[1] > 6 ? "a supply" : "5V"}, not to GND.`, [r, groundRef]);
        }
        if (k === "vcc" && def.accepts && volts !== null) {
          const [lo, hi] = def.accepts;
          if (volts > hi) add("error", "voltage-high", `${this.describe(r)} takes ${lo}–${hi} V, but ${this.describe(sources[0])} gives ${volts} V. This could burn it.`, [r, sources[0]]);
          else if (volts < lo) add("warning", "voltage-low", `${this.describe(r)} needs ${lo}–${hi} V, but ${this.describe(sources[0])} gives only ${volts} V.`, [r, sources[0]]);
        }
        if (k === "gnd" && !this.isBoard(r) && power.length && !gnd.some((g) => g !== r)) {
          add("error", "gnd-to-power", `${this.describe(r)} must go to GND, not to ${this.describe(power[0])}.`, [r, power[0]]);
        }
        if ((k === "digital" || k === "analog") && (power.length || gnd.length)) {
          const to = power[0] ?? groundRef;
          add("warning", "pin-to-power", `${this.describe(r)} is wired straight to ${this.describe(to)}. If the sketch makes it an OUTPUT, that is a short.`, [r, to]);
        }
        if (k === "out" && (power.length || gnd.length)) {
          const to = power[0] ?? groundRef;
          add("error", "output-to-power", `${this.describe(r)} is an output: wire it to ${boardPin}, not to ${this.describe(to)}.`, [r, to]);
        }
        // a 3.3 V input must never see 5 V: from a supply, or from a 5 V board's pin
        if (def.maxVolts !== undefined) {
          const hot =
            power.find((x) => this.sourceVolts(x) > def.maxVolts!) ??
            ks.find(([x, xk]) => (xk === "digital" || xk === "analog") && (this.boardOf(x)?.logicVolts ?? 0) > def.maxVolts!)?.[0];
          if (hot) {
            add(
              "error",
              "logic-level",
              `${this.describe(r)} is a ${def.maxVolts} V pin, but ${this.describe(hot)} gives 5 V. Put the 1 kΩ / 2 kΩ divider between them.`,
              [r, hot],
            );
          }
        }
        // electrolytic capacitor: + never to GND, − never to a supply
        if (def.polarity === "+" && gnd.length && !power.length) {
          add("error", "cap-reversed", `${this.nameOf(splitRef(r)[0])} is the wrong way round: its + leg is on GND. Turn it so the stripe (−) goes to GND.`, [r, groundRef]);
        }
        if (def.polarity === "-" && power.length) {
          add("error", "cap-reversed", `${this.nameOf(splitRef(r)[0])} is the wrong way round: its − leg (the stripe) is on ${this.describe(power[0])}.`, [r, power[0]]);
        }
      }

      const outs = ks.filter(([, k]) => k === "out").map(([r]) => r);
      if (outs.length > 1) {
        add("error", "two-outputs", `${this.describe(outs[0])} and ${this.describe(outs[1])} both drive the same wire. Give each its own ${boardPin.replace(/^an? /, "")}.`, outs);
      }

      // motors: a driver output takes only a motor, a motor only a driver output
      const drives = ks.filter(([, k]) => k === "drive").map(([r]) => r);
      const motors = ks.filter(([, k]) => k === "motor").map(([r]) => r);
      if (drives.length) {
        const other = ks.find(([, k]) => k !== "drive" && k !== "motor" && k !== "hole");
        if (other) add("error", "motor-output", `${this.describe(drives[0])} is a motor output: wire only a motor to it, not ${this.describe(other[0])}.`, [drives[0], other[0]]);
        else if (drives.length > 1) add("error", "motor-output", `${this.describe(drives[0])} and ${this.describe(drives[1])} are two motor outputs on one wire: a short inside the driver.`, drives.slice(0, 2));
      } else if (motors.length) {
        const pin = ks.find(([, k]) => k === "digital" || k === "analog" || k === "in" || k === "out");
        const pwr = power[0] ?? gnd[0];
        if (pin) add("error", "motor-pin", `${this.describe(motors[0])} is wired to ${this.describe(pin[0])}: a pin cannot give a motor enough current. Use the MX1508's motor outputs.`, [motors[0], pin[0]]);
        else if (pwr) add("warning", "motor-pin", `${this.describe(motors[0])} is wired straight to ${this.describe(pwr)}: the motor would run with no control. Use the MX1508's motor outputs.`, [motors[0], pwr]);
      }
    }

    // two legs of a small part in holes that are joined: the part is bypassed
    for (const p of this.parts.values()) {
      if (!p.plug) continue;
      const pins = getPart(p.partId).pins.filter((x) => x.kind === "passive" && p.plug!.holes[x.id]);
      for (let i = 0; i < pins.length; i++)
        for (let j = i + 1; j < pins.length; j++) {
          if (pins[i].internal && pins[i].internal === pins[j].internal) continue;
          const a = ref(p.id, pins[i].id);
          const b = ref(p.id, pins[j].id);
          if (this.connected(a, b)) {
            add("warning", "legs-joined", `Two legs of the ${this.nameOf(p.id)} (${pins[i].label}, ${pins[j].label}) are in holes that are joined, so it does nothing. Put them in different columns.`, [a, b]);
          }
        }
    }

    // parts that are used (a signal pin is wired) but have no power
    for (const p of this.parts.values()) {
      const def = getPart(p.partId);
      if (def.group === "board" || def.group === "wiring") continue;
      const pins = def.pins;
      const used = pins.some((pin) => !["vcc", "gnd"].includes(pin.kind) && (this.isWired(ref(p.id, pin.id)) || this.holeOf(ref(p.id, pin.id)) !== undefined));
      if (!used) continue;
      for (const pin of pins) {
        const r = ref(p.id, pin.id);
        const net = this.netOf(r);
        const ok =
          pin.kind === "vcc"
            ? net.some((x) => isPower(this.pinDef(x).kind))
            : pin.kind === "gnd"
              ? net.some((x) => x !== r && this.pinDef(x).kind === "gnd")
              : true;
        if (!ok) {
          add(
            "warning",
            "no-power",
            pin.kind === "vcc" ? `${this.describe(r)} is not connected: the part has no power.` : `${this.describe(r)} is not connected: current needs a way back to GND.`,
            [r],
          );
        }
      }
      // I²C pins must reach the board's matching pin
      for (const pin of pins) {
        if (!pin.needsI2c) continue;
        const r = ref(p.id, pin.id);
        if (!this.isWired(r) && !this.holeOf(r)) continue;
        const boardPins = this.netOf(r).filter((x) => this.isBoard(x));
        if (boardPins.length && !boardPins.some((x) => this.pinDef(x).i2c === pin.needsI2c)) {
          const board = this.boardOf(boardPins[0])!;
          const right = board.pins.find((x) => x.i2c === pin.needsI2c)?.id ?? "?";
          const name = board.id === "uno" || board.id === "uno-screen" ? "Uno" : (board.short ?? board.name);
          add("error", "i2c-pin", `${this.describe(r)} only works on the ${name}'s ${pin.needsI2c} pin (${right}).`, [r, boardPins[0]]);
        }
      }
    }

    return issues.sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  }

  /** "an Uno pin" on the course bench, "a board pin" when other boards are there. */
  private boardWord(): string {
    const boards = [...this.parts.values()].filter((p) => getPart(p.partId).group === "board");
    return boards.every((p) => p.partId === "uno") ? "an Uno pin" : "a board pin";
  }

  /** One pin per supply: pins of one part joined inside it (internal group) count once. */
  private distinctSources(power: PinRef[]): PinRef[] {
    const seen = new Set<string>();
    return power.filter((r) => {
      const [inst] = splitRef(r);
      const key = `${inst}:${this.pinDef(r).internal ?? this.pinDef(r).id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private sourceVolts(r: PinRef): number {
    const def = this.pinDef(r);
    return def.kind === "power3v3" ? 3.3 : def.kind === "power5v" ? 5 : (def.volts ?? 0);
  }

  private isBoard(r: PinRef): boolean {
    return this.boardOf(r) !== undefined;
  }

  private boardOf(r: PinRef): PartDef | undefined {
    const part = this.parts.get(splitRef(r)[0]);
    const def = part ? getPart(part.partId) : undefined;
    return def?.group === "board" ? def : undefined;
  }

  private isWired(r: PinRef): boolean {
    return this.wireList.some((w) => w.a === r || w.b === r);
  }

  // ---------- save / load ----------

  toJSON(): { parts: PartInstance[]; wires: Wire[] } {
    return { parts: this.partList, wires: [...this.wireList] };
  }

  static fromJSON(data: { parts: readonly PartInstance[]; wires: readonly { a: PinRef; b: PinRef }[] }): Circuit {
    const c = new Circuit(data.parts);
    for (const w of data.wires) c.connect(w.a, w.b);
    return c;
  }
}
