"use client";

// Every wire on the bench as a list (named at both ends, so colour is never the only clue),
// and a keyboard way to add one: the accessible route to everything the 3D pins do.

import { useState } from "react";
import type { PinRef } from "../../lib/sim/circuit";
import { BB_COLUMNS, BB_RAIL_HOLES, BB_RAILS, BB_ROWS, getPart } from "../../lib/sim/parts";
import { wireColour } from "../../lib/bench/layout";
import type { BenchSnapshot, BenchStore } from "./benchStore";

const ROLE: Record<string, string> = { power: "power", ground: "ground", signal: "signal" };

export default function WiresPanel({ snap, store }: { snap: BenchSnapshot; store: BenchStore }) {
  const { wires, circuit } = snap;
  return (
    <section aria-labelledby="wires-title">
      <h3 id="wires-title" className="text-sm font-semibold">
        Wires on the bench <span className="font-normal text-muted">({wires.length})</span>
      </h3>
      {wires.length === 0 ? (
        <p className="mt-1 text-xs text-muted">None yet. Click a pin on the bench, then the pin it should connect to, or use the keyboard below.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {wires.map((w) => {
            const selected = snap.selectedWire === w.id;
            const label = `${circuit.describe(w.a)} → ${circuit.describe(w.b)}`;
            return (
              <li key={w.id} className={`flex items-center gap-2 rounded-md px-1.5 py-1 ${selected ? "bg-jumper/25" : ""}`}>
                <span aria-hidden="true" className="h-3 w-5 shrink-0 rounded-full border border-ink/20" style={{ background: wireColour(w.role, w.index) }} />
                <button
                  type="button"
                  onClick={() => store.selectWire(selected ? null : w.id)}
                  aria-pressed={selected}
                  className="min-w-0 flex-1 text-left text-xs leading-snug hover:underline"
                >
                  {label}
                  <span className="text-muted"> · {ROLE[w.role]}</span>
                </button>
                <button
                  type="button"
                  onClick={() => store.removeWire(w.id)}
                  aria-label={`Remove the wire ${label}`}
                  className="h-7 shrink-0 rounded-md border border-line px-2 text-xs font-semibold hover:bg-paper-2"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <KeyboardWire snap={snap} store={store} />
    </section>
  );
}

function KeyboardWire({ snap, store }: { snap: BenchSnapshot; store: BenchStore }) {
  const [from, setFrom] = useState<PinRef | "">("");
  const [to, setTo] = useState<PinRef | "">("");
  return (
    <details className="mt-3 rounded-md border border-line px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold">Add a wire with the keyboard</summary>
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (from && to && store.connectPins(from, to)) {
            setFrom("");
            setTo("");
          }
        }}
      >
        <PinPicker label="From" value={from} onChange={setFrom} snap={snap} />
        <PinPicker label="To" value={to} onChange={setTo} snap={snap} />
        <button
          type="submit"
          disabled={!from || !to}
          className="h-8 rounded-md bg-jumper px-3 text-sm font-bold text-ink hover:bg-jumper-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add the wire
        </button>
        {snap.notice && (
          <p className="text-xs">
            {snap.notice}
          </p>
        )}
      </form>
    </details>
  );
}

function PinPicker({ label, value, onChange, snap }: { label: string; value: PinRef | ""; onChange: (r: PinRef | "") => void; snap: BenchSnapshot }) {
  const { circuit } = snap;
  const [part, setPart] = useState(value ? value.split(":")[0] : "");
  const inst = circuit.partList.find((p) => p.id === part);
  const option = (pin: string, text: string) => {
    const r = `${part}:${pin}` as PinRef;
    const taken = circuit.wireAt(r) !== undefined;
    return (
      <option key={pin} value={r} disabled={taken}>
        {text}
        {taken ? " (has a wire)" : ""}
      </option>
    );
  };
  return (
    <fieldset className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="text-xs font-semibold">
        {label}
      </span>
      <select
        aria-label={`${label}: part`}
        className="h-8 min-w-0 rounded-md border border-line bg-paper px-1 text-xs"
        value={inst ? part : ""}
        onChange={(e) => {
          setPart(e.target.value);
          onChange("");
        }}
      >
        <option value="">Part…</option>
        {circuit.partList.map((p) => (
          <option key={p.id} value={p.id}>
            {p.partId === "uno" ? "Arduino Uno" : circuit.nameOf(p.id)}
          </option>
        ))}
      </select>
      <select
        aria-label={`${label}: pin`}
        className="h-8 min-w-0 rounded-md border border-line bg-paper px-1 text-xs disabled:opacity-40"
        disabled={!inst}
        value={value}
        onChange={(e) => onChange(e.target.value as PinRef | "")}
      >
        <option value="">{inst?.partId === "breadboard" ? "Hole…" : "Pin…"}</option>
        {inst?.partId === "breadboard" ? (
          <>
            {BB_RAILS.map((rail) => (
              <optgroup key={rail} label={`${rail[1] === "P" ? "+" : "−"} rail (${rail[0] === "T" ? "top" : "bottom"})`}>
                {Array.from({ length: BB_RAIL_HOLES }, (_, i) => option(`${rail}${i + 1}`, `hole ${i + 1}`))}
              </optgroup>
            ))}
            {Array.from({ length: BB_COLUMNS }, (_, c) => (
              <optgroup key={c} label={`Column ${c + 1}`}>
                {BB_ROWS.map((row) => option(`${row}${c + 1}`, `${row}${c + 1}`))}
              </optgroup>
            ))}
          </>
        ) : (
          inst &&
          getPart(inst.partId)
            .pins.filter((p) => !(inst.partId === "uno" && p.kind === "reset"))
            .map((p) => option(p.id, p.label !== p.id && !p.id.startsWith("GND") ? `${p.id} (${p.label})` : p.id))
        )}
      </select>
    </fieldset>
  );
}
