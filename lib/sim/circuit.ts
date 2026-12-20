// The wiring on the bench: which parts are placed, which wires join which pins,
// which pins end up electrically connected (nets), and what is wrong with it.
// Pure TypeScript, no 3D: tested on its own (step 2 of the plan).

import { getPart, getPin, type PinDef, type PinKind } from "./parts";

/** A pin on a placed part: "<instance>:<pin>", e.g. "uno:D13", "led:SIG". */
export type PinRef = `${string}:${string}`;

export interface PartInstance {
  id: string; // unique on the bench, e.g. "led"; in free build a second one is "led-2"
  partId: string; // which PartDef, e.g. "led"
}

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
    | "i2c-pin"; // an I²C wire on the wrong Uno pin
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
    getPart(p.partId); // throws for an unknown part
    this.parts.set(p.id, p);
    this.netCache = null;
  }

  /** Removes the part and every wire on it. */
  removePart(id: string): void {
    this.parts.delete(id);
    this.wireList = this.wireList.filter((w) => !w.a.startsWith(id + ":") && !w.b.startsWith(id + ":"));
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
    const name = part.partId === "uno" ? "Uno" : this.nameOf(inst);
    return `${name} ${def.kind === "gnd" && part.partId === "uno" ? "GND" : def.id}`;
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
    // a net is only interesting when something is wired: drop the Uno's internal-only GND group
    const wired = new Set(this.wireList.flatMap((w) => [w.a, w.b]));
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
    const kinds = (net: PinRef[]) => net.map((r) => [r, this.pinDef(r).kind] as [PinRef, PinKind]);
    const isPower = (k: PinKind) => k === "power5v" || k === "power3v3";

    for (const net of this.nets()) {
      const ks = kinds(net);
      const power = ks.filter(([, k]) => isPower(k)).map(([r]) => r);
      const gnd = ks.filter(([, k]) => k === "gnd").map(([r]) => r);
      const unoGnd = gnd.filter((r) => this.isUno(r));
      const groundRef = unoGnd[0] ?? gnd[0];

      if (power.length && gnd.length) {
        issues.push({
          level: "error",
          code: "short",
          message: `Short circuit: ${this.describe(power[0])} is wired to ground. This could damage a real board.`,
          pins: [power[0], groundRef],
        });
      }
      for (const [r, k] of ks) {
        if (k === "vcc" && gnd.length && !power.length) {
          issues.push({
            level: "error",
            code: "vcc-to-gnd",
            message: `${this.describe(r)} is power in: wire it to 5V, not to GND.`,
            pins: [r, groundRef],
          });
        }
        if (k === "gnd" && !this.isUno(r) && power.length && !gnd.some((g) => g !== r)) {
          issues.push({
            level: "error",
            code: "gnd-to-power",
            message: `${this.describe(r)} must go to GND, not to ${this.describe(power[0])}.`,
            pins: [r, power[0]],
          });
        }
        if ((k === "digital" || k === "analog") && (power.length || gnd.length)) {
          const to = power[0] ?? groundRef;
          issues.push({
            level: "warning",
            code: "pin-to-power",
            message: `${this.describe(r)} is wired straight to ${this.describe(to)}. If the sketch makes it an OUTPUT, that is a short.`,
            pins: [r, to],
          });
        }
        if (k === "out" && (power.length || gnd.length)) {
          const to = power[0] ?? groundRef;
          issues.push({
            level: "error",
            code: "output-to-power",
            message: `${this.describe(r)} is an output: wire it to an Uno pin, not to ${this.describe(to)}.`,
            pins: [r, to],
          });
        }
      }
      const outs = ks.filter(([, k]) => k === "out").map(([r]) => r);
      if (outs.length > 1) {
        issues.push({
          level: "error",
          code: "two-outputs",
          message: `${this.describe(outs[0])} and ${this.describe(outs[1])} both drive the same wire. Give each its own Uno pin.`,
          pins: outs,
        });
      }
    }

    // parts that are used (a signal pin is wired) but have no power
    for (const p of this.parts.values()) {
      if (p.partId === "uno" || p.partId === "breadboard") continue;
      const pins = getPart(p.partId).pins;
      const used = pins.some((pin) => !["vcc", "gnd"].includes(pin.kind) && this.isWired(ref(p.id, pin.id)));
      if (!used) continue;
      for (const pin of pins) {
        const r = ref(p.id, pin.id);
        const net = this.netOf(r);
        const ok =
          pin.kind === "vcc"
            ? net.some((x) => ["power5v", "power3v3"].includes(this.pinDef(x).kind))
            : pin.kind === "gnd"
              ? net.some((x) => x !== r && this.pinDef(x).kind === "gnd")
              : true;
        if (!ok) {
          issues.push({
            level: "warning",
            code: "no-power",
            message:
              pin.kind === "vcc"
                ? `${this.describe(r)} is not connected: the part has no power.`
                : `${this.describe(r)} is not connected: current needs a way back to GND.`,
            pins: [r],
          });
        }
      }
      // I²C pins must reach the Uno's matching pin
      for (const pin of pins) {
        if (!pin.needsI2c) continue;
        const r = ref(p.id, pin.id);
        if (!this.isWired(r)) continue;
        const net = this.netOf(r);
        const unoPins = net.filter((x) => this.isUno(x));
        if (unoPins.length && !unoPins.some((x) => this.pinDef(x).i2c === pin.needsI2c)) {
          issues.push({
            level: "error",
            code: "i2c-pin",
            message: `${this.describe(r)} only works on the Uno's ${pin.needsI2c} pin (${pin.needsI2c === "SDA" ? "A4" : "A5"}).`,
            pins: [r, unoPins[0]],
          });
        }
      }
    }

    return issues.sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  }

  private isUno(r: PinRef): boolean {
    return this.parts.get(splitRef(r)[0])?.partId === "uno";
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
