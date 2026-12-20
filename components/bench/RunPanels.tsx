"use client";

import { useEffect, useRef } from "react";
import { getPart } from "@/lib/sim/parts";
import { usePartLook, useRunInfo, type Runner } from "./runner";

/** The student's hands, as controls: the same inputs as on the bench, usable from the keyboard. */
export function InputsPanel({ runner, parts, nameOf }: { runner: Runner; parts: { id: string; partId: string }[]; nameOf: (id: string) => string }) {
  const inputs = parts.filter((p) => p.partId === "button" || p.partId === "pot" || p.partId === "hcsr04");
  if (inputs.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold">Your hands</h3>
      <p className="mt-0.5 text-xs text-muted">Use these, or the parts on the bench.</p>
      <div className="mt-2 space-y-3">
        {inputs.map((p) =>
          p.partId === "button" ? (
            <ButtonInput key={p.id} runner={runner} id={p.id} name={nameOf(p.id)} />
          ) : p.partId === "pot" ? (
            <KnobInput key={p.id} runner={runner} id={p.id} name={nameOf(p.id)} />
          ) : (
            <DistanceInput key={p.id} runner={runner} id={p.id} name={nameOf(p.id)} />
          ),
        )}
      </div>
    </section>
  );
}

function ButtonInput({ runner, id, name }: { runner: Runner; id: string; name: string }) {
  const look = usePartLook(runner, id);
  const down = (d: boolean) => runner.press(id, d);
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{name}</span>
      <button
        type="button"
        aria-pressed={look.pressed ?? false}
        className={`h-9 select-none rounded-md border px-3 text-sm font-semibold ${look.pressed ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:bg-paper-2"}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          down(true);
        }}
        onPointerUp={() => down(false)}
        onPointerCancel={() => down(false)}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            down(true);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") down(false);
        }}
        onBlur={() => look.pressed && down(false)}
      >
        {look.pressed ? "Pressed" : "Hold to press"}
      </button>
    </div>
  );
}

function KnobInput({ runner, id, name }: { runner: Runner; id: string; name: string }) {
  const look = usePartLook(runner, id);
  const pos = look.position ?? runner.knobOf(id);
  return (
    <label className="block">
      <span className="flex justify-between text-sm">
        <span>{name}</span>
        <span className="font-mono text-muted">{Math.round(pos * 100)} %</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(pos * 100)}
        onChange={(e) => runner.turn(id, Number(e.target.value) / 100)}
        className="mt-1 w-full accent-jumper"
      />
    </label>
  );
}

function DistanceInput({ runner, id, name }: { runner: Runner; id: string; name: string }) {
  const look = usePartLook(runner, id);
  const cm = look.distance === undefined ? runner.distanceOf(id) : look.distance;
  const nothing = cm === null;
  return (
    <div>
      <label className="block">
        <span className="flex justify-between text-sm">
          <span>Hand in front of the {name === getPart("hcsr04").name ? "sensor" : name}</span>
          <span className="font-mono text-muted">{nothing ? "nothing" : `${cm} cm`}</span>
        </span>
        <input
          type="range"
          min={2}
          max={120}
          value={cm ?? 120}
          disabled={nothing}
          onChange={(e) => runner.setDistance(id, Number(e.target.value))}
          className="mt-1 w-full accent-jumper disabled:opacity-40"
        />
      </label>
      <label className="mt-1 flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={nothing} onChange={(e) => runner.setDistance(id, e.target.checked ? null : 40)} />
        Take the hand away (nothing in range)
      </label>
    </div>
  );
}

/** What the sketch prints, like the Arduino IDE's Serial Monitor at 9600 baud. */
export function SerialMonitor({ runner }: { runner: Runner }) {
  const info = useRunInfo(runner);
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight; // follow the newest line
  }, [info.serial]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line px-5 py-2 text-xs text-muted">
        <span>9600 baud</span>
        <button type="button" onClick={() => runner.clearSerial()} className="rounded px-2 py-1 font-semibold text-ink hover:bg-paper-2">
          Clear
        </button>
      </div>
      <pre ref={box} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap px-5 py-3 font-mono text-[12.5px] leading-relaxed">
        {info.serial || (info.running ? "" : "Press Run to start the sketch. What it prints with Serial appears here.")}
      </pre>
    </div>
  );
}
