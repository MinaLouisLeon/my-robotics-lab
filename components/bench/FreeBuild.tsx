"use client";

// Free build: the parts tray (bottom drawer) and the Build tab (pick a lesson sketch to run
// on your own circuit). The bench state itself is in BenchStore.

import { useState } from "react";
import type { Circuit, PinRef } from "@/lib/sim/circuit";
import { getPart } from "@/lib/sim/parts";
import type { LessonInfo } from "@/lib/course/lessons";
import { LESSON_WIRING, wiringProgress } from "@/lib/course/wiring";
import { maxOf, TRAY_PARTS } from "@/lib/bench/free";
import type { BenchStore } from "./benchStore";

/** "Uno D13", "5 mm LED module SIG": for the sketch's wiring list (its parts may not be on the bench yet). */
function pinText(r: PinRef): string {
  const [inst, pin] = r.split(":");
  return inst === "uno" ? `Uno ${pin}` : `${getPart(inst).name} ${pin}`;
}

export function PartsTray({ parts, store }: { parts: { id: string; partId: string }[]; store: BenchStore }) {
  const count = (partId: string) => parts.filter((p) => p.partId === partId).length;
  return (
    <div className="border-t border-line bg-paper-2 px-4 py-2">
      <div className="flex gap-px overflow-x-auto rounded-md border border-line bg-line" role="list" aria-label="Parts tray">
        <div role="listitem" className="min-w-44 flex-1 bg-paper px-3 py-2">
          <p className="text-sm font-semibold">Arduino Uno R3</p>
          <p className="text-xs text-muted">Always on the bench</p>
        </div>
        {TRAY_PARTS.map((partId) => {
          const def = getPart(partId);
          const n = count(partId);
          const full = n >= maxOf(partId);
          return (
            <div key={partId} role="listitem" className="flex min-w-48 flex-1 items-start justify-between gap-2 bg-paper px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{def.name}</p>
                <p className="text-xs text-muted">{n === 0 ? "None on the bench" : `${n} on the bench`}</p>
              </div>
              <button
                type="button"
                onClick={() => store.addPart(partId)}
                disabled={full}
                aria-label={`Add a ${def.name}`}
                title={full ? (maxOf(partId) === 1 ? "There is already one on the bench" : "That is the most this bench takes") : `Add a ${def.name}`}
                className="h-8 shrink-0 whitespace-nowrap rounded-md bg-jumper px-2.5 text-sm font-bold text-ink hover:bg-jumper-dark disabled:cursor-not-allowed disabled:opacity-40"
              >
                + Add
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FreePanel({
  lessons,
  sketch,
  onSketch,
  circuit,
  store,
}: {
  lessons: LessonInfo[];
  sketch: string;
  onSketch: (id: string) => void;
  circuit: Circuit;
  store: BenchStore;
}) {
  const [sure, setSure] = useState(false);
  const chosen = lessons.find((l) => l.id === sketch);
  const progress = chosen ? wiringProgress(circuit, chosen.id) : null;
  const onBench = new Set(circuit.partList.map((p) => p.id));
  const needs = chosen ? [...new Set((LESSON_WIRING[chosen.id] ?? []).map((c) => c.b.split(":")[0]))] : [];
  const absent = needs.filter((id) => !onBench.has(id));
  const done = new Set(progress?.done ?? []);

  return (
    <div className="space-y-5 px-5 py-4 text-sm">
      <p>
        Take parts from the tray under the bench, put them where you like, and wire them up. The bench checks your wiring as you go: problems
        show up below.
      </p>

      <section>
        <label className="block">
          <span className="font-semibold">Run a sketch on it</span>
          <select
            className="mt-1.5 h-9 w-full rounded-md border border-line bg-paper px-2"
            value={sketch}
            onChange={(e) => onSketch(e.target.value)}
          >
            <option value="">Choose a lesson’s sketch…</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.number}. {l.title}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-1.5 text-xs text-muted">
          A sketch only knows the pins it was written for. It drives the first part of each kind, the one without a number; give the same Uno pin
          to more parts through the breadboard and they all follow it.
        </p>

        {chosen && progress && (
          <div className="mt-3 space-y-2">
            {absent.length > 0 && (
              <div className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2">
                <p>This sketch also needs:</p>
                <ul className="mt-1.5 space-y-1.5">
                  {absent.map((id) => (
                    <li key={id} className="flex items-center justify-between gap-2">
                      <span>{getPart(id).name}</span>
                      <button
                        type="button"
                        onClick={() => store.addPart(id)}
                        className="h-7 shrink-0 rounded-md border border-line bg-paper px-2 text-xs font-semibold hover:bg-paper-2"
                      >
                        + Add it
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(LESSON_WIRING[chosen.id] ?? []).length === 0 ? (
              <p>This sketch needs no wires: it only talks to the computer. Press ▶ Run and open the Serial Monitor tab.</p>
            ) : (
              <>
                <p className="font-semibold">The wires it expects</p>
                <ul className="space-y-1">
                  {(LESSON_WIRING[chosen.id] ?? []).map((c) => (
                    <li key={c.a + c.b} className={done.has(c) ? "text-ok" : ""}>
                      <span aria-hidden="true" className="inline-block w-5 font-bold">
                        {done.has(c) ? "✓" : "○"}
                      </span>
                      {pinText(c.a)} → {pinText(c.b)}
                      <span className="sr-only">{done.has(c) ? " (done)" : " (not yet)"}</span>
                    </li>
                  ))}
                </ul>
                <p className={progress.complete ? "font-semibold text-ok" : "text-muted"}>
                  {progress.complete ? "Ready: press ▶ Run." : `${progress.missing.length} still to wire. 5V and GND can come from the breadboard rails.`}
                </p>
              </>
            )}
          </div>
        )}
      </section>

      <section className="border-t border-line pt-4">
        {sure ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Take every part and wire off the bench?</span>
            <button
              type="button"
              onClick={() => {
                store.clearBuild();
                setSure(false);
              }}
              className="h-8 rounded-md bg-problem px-3 text-sm font-semibold text-paper hover:bg-problem/85"
            >
              Yes, clear it
            </button>
            <button type="button" onClick={() => setSure(false)} className="h-8 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2">
              Keep it
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setSure(true)} className="h-8 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2">
            Clear the bench
          </button>
        )}
        <p className="mt-1.5 text-xs text-muted">Your build is saved in this browser: it is still here when you come back.</p>
      </section>
    </div>
  );
}
