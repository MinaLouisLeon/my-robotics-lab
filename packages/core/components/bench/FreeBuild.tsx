"use client";

// Free build: the parts tray (rows of the left parts panel) and the Build tab (pick a lesson sketch to run
// on your own circuit). The bench state itself is in BenchStore.

import { useState } from "react";
import type { Circuit, PinRef } from "../../lib/sim/circuit";
import { getPart } from "../../lib/sim/parts";
import type { LessonInfo } from "../../lib/course/lessons";
import { LESSON_WIRING, wiringProgress } from "../../lib/course/wiring";
import { FREE_BOARDS, maxOf, TRAY_PARTS } from "../../lib/bench/free";
import { LESSON_SKETCH } from "../../lib/assembly/robotSim";
import type { BenchStore } from "./benchStore";
import { PartsList, type PartsListItem } from "./ui";

/** What each board on a free bench runs: board instance → "lesson:<id>" (only the Uno has sketches for now). */
export type FreeRuns = Record<string, string>;

/** The boards on the bench, in tray order. */
export function freeBoards(circuit: Circuit): { id: string; partId: string }[] {
  return circuit.partList.filter((p) => FREE_BOARDS.includes(p.partId)).sort((a, b) => FREE_BOARDS.indexOf(a.partId) - FREE_BOARDS.indexOf(b.partId));
}

/** Does a tray item match the search? Every word must appear in the part's name or summary (case ignored). */
export function matchesSearch(item: { name: string; summary: string }, query: string): boolean {
  const text = `${item.name} ${item.summary}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
}

/** The free-build tray with a search box on top. */
export function TraySearch({ items }: { items: PartsListItem[] }) {
  const [query, setQuery] = useState("");
  const shown = items.filter((it) => matchesSearch(it, query));
  return (
    <>
      <div className="sticky top-0 z-10 border-b border-line bg-paper px-5 py-2.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search parts"
          aria-label="Search parts"
          className="h-9 w-full rounded-md border border-line bg-paper px-2.5 text-sm"
        />
      </div>
      <PartsList items={shown} empty={{ title: "No parts match", text: "Try another word, such as LED, motor or sensor." }} />
    </>
  );
}

/** The course lesson a free bench's Uno runs, if it runs one. */
export function unoLesson(circuit: Circuit, runs: FreeRuns): string | null {
  const uno = circuit.partList.find((p) => p.partId === "uno");
  const v = uno ? runs[uno.id] : undefined;
  return v?.startsWith(LESSON_SKETCH) ? v.slice(LESSON_SKETCH.length) : null;
}

/** "Uno D13", "5 mm LED module SIG": for the sketch's wiring list (its parts may not be on the bench yet). */
function pinText(r: PinRef): string {
  const [inst, pin] = r.split(":");
  return inst === "uno" ? `Uno ${pin}` : `${getPart(inst).name} ${pin}`;
}

/** Free build's tray, as rows of the parts panel: each part, how many are on the bench, and + Add. */
export function trayItems(parts: { id: string; partId: string }[], store: BenchStore): PartsListItem[] {
  const count = (partId: string) => parts.filter((p) => p.partId === partId).length;
  return TRAY_PARTS.map((partId) => {
    const def = getPart(partId);
    const n = count(partId);
    const full = n >= maxOf(partId);
    return {
      key: partId,
      name: def.name,
      summary: def.summary,
      note: n === 0 ? "None on the bench" : `${n} on the bench`,
      onAdd: () => store.addPart(partId),
      addDisabled: full,
      addTitle: full ? (maxOf(partId) === 1 ? "There is already one on the bench" : "That is the most this bench takes") : `Add a ${def.name}`,
    };
  });
}

export function FreePanel({
  lessons,
  runs,
  onRuns,
  circuit,
  store,
}: {
  lessons: LessonInfo[];
  runs: FreeRuns;
  onRuns: (runs: FreeRuns) => void;
  circuit: Circuit;
  store: BenchStore;
}) {
  const [sure, setSure] = useState(false);
  const boards = freeBoards(circuit);
  const lessonId = unoLesson(circuit, runs);
  const chosen = lessons.find((l) => l.id === lessonId);
  const progress = chosen ? wiringProgress(circuit, chosen.id) : null;
  const onBench = new Set(circuit.partList.map((p) => p.id));
  const needs = chosen ? [...new Set((LESSON_WIRING[chosen.id] ?? []).map((c) => c.b.split(":")[0]))] : [];
  const absent = needs.filter((id) => !onBench.has(id));
  const done = new Set(progress?.done ?? []);

  return (
    <div className="space-y-5 px-5 py-4 text-sm">
      <p>
        Take parts from the Parts panel on the left, put them where you like, and wire them up. The bench checks your wiring as you go: problems show
        up below.
      </p>

      <section>
        <h3 className="font-semibold">Run sketches on it</h3>
        {boards.length === 0 ? (
          <p className="mt-1.5 text-muted">Add a board (Uno, Mega or ESP32) from the Parts panel to run a sketch.</p>
        ) : (
          <div className="mt-1.5 space-y-2">
            {boards.map((b) =>
              b.partId !== "uno" ? (
                <p key={b.id} className="block">
                  <span className="text-xs text-muted">{circuit.nameOf(b.id)}</span>
                  <span className="mt-0.5 block text-xs text-muted">No sketches for this board yet: it stays off.</span>
                </p>
              ) : (
                <label key={b.id} className="block">
                  <span className="text-xs text-muted">{circuit.nameOf(b.id)}</span>
                  <select
                    className="mt-0.5 h-9 w-full rounded-md border border-line bg-paper px-2"
                    value={runs[b.id] ?? ""}
                    onChange={(e) => onRuns({ ...runs, [b.id]: e.target.value })}
                  >
                    <option value="">Nothing: it stays off</option>
                    <optgroup label="Uno lessons">
                      {lessons.map((l) => (
                        <option key={l.id} value={LESSON_SKETCH + l.id}>
                          {l.number}. {l.title}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              ),
            )}
          </div>
        )}
        <p className="mt-1.5 text-xs text-muted">
          A sketch only knows the pins it was written for: it drives the first part of each kind, the one without a number. The Uno runs as if on USB;
          motors and servos still need the battery.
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
                  {progress.complete
                    ? "Ready: press ▶ Run."
                    : `${progress.missing.length} still to wire. 5V and GND can come from the breadboard rails.`}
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
            <button
              type="button"
              onClick={() => setSure(false)}
              className="h-8 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2"
            >
              Keep it
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSure(true)}
            className="h-8 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2"
          >
            Clear the bench
          </button>
        )}
        <p className="mt-1.5 text-xs text-muted">Your build is saved in this browser: it is still here when you come back.</p>
      </section>
    </div>
  );
}
