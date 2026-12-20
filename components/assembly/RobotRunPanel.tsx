"use client";

// The robot bench's side-panel pieces (plan W10): the student's hands on the robot, each board's Serial Monitor
// (with a send line, as in the Arduino IDE) and lesson 1's meter. Run itself sits in the toolbar.

import { useEffect, useRef, useState } from "react";
import { useHands, useRunState, type RobotRunner } from "./robotRunner";

export const BOARDS: { id: string; name: string }[] = [
  { id: "mega", name: "Mega" },
  { id: "uno", name: "Uno (screen)" },
  { id: "esp32", name: "ESP32-S3" },
];

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`h-9 select-none rounded-md border px-3 text-sm font-semibold ${on ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:bg-paper-2"}`}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <span className="flex flex-wrap justify-end gap-1">{children}</span>
    </div>
  );
}

function Slider({ label, value, min, max, step, shown, onChange }: { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm">
        {label}
        <span className="font-mono text-muted">{shown}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-jumper" />
    </label>
  );
}

/** The student's hands on the robot: only for the parts that are on the bench. */
export function RobotControls({ runner, parts }: { runner: RobotRunner; parts: { partId: string }[] }) {
  const h = useHands(runner);
  const has = (id: string) => parts.some((p) => p.partId === id);
  return (
    <section>
      <h3 className="text-sm font-semibold">Your hands</h3>
      <p className="mt-0.5 text-xs text-muted">Use these, or the switch, the buttons and the screen on the bench.</p>
      <div className="mt-2 space-y-3">
        {has("battery") && (
          <>
            <Row label="Battery switch">
              <Toggle on={h.batteryOn} onChange={(v) => runner.setHands({ batteryOn: v })}>
                {h.batteryOn ? "On" : "Off"}
              </Toggle>
            </Row>
            <Slider label="Battery" value={h.batteryVolts} min={5} max={8.6} step={0.1} shown={`${h.batteryVolts.toFixed(1)} V`} onChange={(v) => runner.setHands({ batteryVolts: v })} />
          </>
        )}
        {has("line") && (
          <Row label="Line board over black">
            {(["L", "M", "R"] as const).map((k) => (
              <Toggle key={k} on={h.line[k]} onChange={(v) => runner.setHands({ line: { ...h.line, [k]: v } })}>
                {k}
              </Toggle>
            ))}
          </Row>
        )}
        {has("pir") && (
          <Row label="Motion sensor (PIR)">
            <Toggle on={h.motion} onChange={(v) => runner.setHands({ motion: v })}>
              {h.motion ? "Waving a hand" : "Still"}
            </Toggle>
          </Row>
        )}
        {has("hcsr04") && (
          // past 4 m the sonar hears nothing: the slider's end is "nothing there"
          <Slider
            label="Hand in front of the sonar"
            value={h.distance ?? 410}
            min={2}
            max={410}
            step={1}
            shown={h.distance === null ? "nothing" : `${h.distance} cm`}
            onChange={(v) => runner.setHands({ distance: v > 400 ? null : v })}
          />
        )}
        {has("gyro") && <Slider label="Turn the robot (gyro)" value={h.turn} min={-180} max={180} step={10} shown={`${h.turn} °/s`} onChange={(v) => runner.setHands({ turn: v })} />}
        {has("tft") && (
          <Row label="microSD card">
            <Toggle on={h.sdCard} onChange={(v) => runner.setHands({ sdCard: v })}>
              {h.sdCard ? "Card in" : "No card"}
            </Toggle>
          </Row>
        )}
        {has("esp32") && (
          <Row label="ESP32 camera ribbon">
            <Toggle on={h.camera} onChange={(v) => runner.setHands({ camera: v })}>
              {h.camera ? "Ribbon in" : "Ribbon out"}
            </Toggle>
          </Row>
        )}
      </div>
    </section>
  );
}

/** One Serial Monitor per board, with a send line (line ending "Newline", as the test sketches ask). */
export function SerialPanel({ runner, watch }: { runner: RobotRunner; watch?: string }) {
  const state = useRunState(runner);
  const [board, setBoard] = useState(watch ?? "mega");
  const [line, setLine] = useState("");
  const box = useRef<HTMLPreElement>(null);
  const text = state.serial[board] ?? "";
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);
  function send(e: React.FormEvent) {
    e.preventDefault();
    runner.send(board, line + "\n");
    setLine("");
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-3 py-1.5 text-xs">
        <div role="tablist" aria-label="Board" className="flex gap-1">
          {BOARDS.map((b) => (
            <button
              key={b.id}
              role="tab"
              aria-selected={board === b.id}
              onClick={() => setBoard(b.id)}
              className={`rounded px-2 py-1 font-semibold ${board === b.id ? "bg-ink text-paper" : "text-muted hover:bg-paper-2 hover:text-ink"}`}
            >
              {b.name}
              {(state.serial[b.id] ?? "") && board !== b.id ? " •" : ""}
            </button>
          ))}
        </div>
        <span className="ml-auto text-muted max-sm:hidden">115200 baud</span>
        <button type="button" onClick={() => runner.clearSerial(board)} className="rounded px-2 py-1 font-semibold text-ink hover:bg-paper-2">
          Clear
        </button>
      </div>
      <pre ref={box} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap px-5 py-3 font-mono text-[12.5px] leading-relaxed">
        {text.replace(/[^\n\x20-\x7e]/g, "·") || (state.running ? "" : "Press Run to start the test. What the board prints shows here.")}
      </pre>
      <form onSubmit={send} className="flex gap-2 border-t border-line px-3 py-2">
        <input
          value={line}
          onChange={(e) => setLine(e.target.value)}
          disabled={!state.running}
          placeholder={state.running ? "Type a command, then Enter" : "Run a test first"}
          aria-label="Send to the board"
          className="h-9 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 font-mono text-sm"
        />
        <button type="submit" disabled={!state.running} className="h-9 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2 disabled:opacity-40">
          Send
        </button>
      </form>
    </div>
  );
}

export interface MeterPoint {
  label: string;
  at: string;
  range: [number, number];
}

/** Lesson 1: the multimeter's readings at each point, against GND. */
export function Meter({ runner, points }: { runner: RobotRunner; points: MeterPoint[] }) {
  const state = useRunState(runner);
  return (
    <section>
      <h3 className="text-sm font-semibold">Meter</h3>
      <p className="mt-0.5 text-xs text-muted">{state.running ? "Black probe on GND, red probe on each point." : "Press Run to switch the meter on."}</p>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 font-normal">Point</th>
            <th className="py-1 text-right font-normal">Reads</th>
            <th className="py-1 text-right font-normal">Should be</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => {
            const v = state.running ? state.meter[p.at] : undefined;
            const ok = v != null && v >= p.range[0] && v <= p.range[1];
            return (
              <tr key={p.at} className="border-t border-line">
                <td className="py-1.5">{p.label}</td>
                <td className={`whitespace-nowrap py-1.5 pl-2 text-right font-mono ${v == null ? "text-muted" : ok ? "text-ok" : "text-problem"}`}>{v == null ? "–" : `${v.toFixed(2)} V`}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right font-mono text-muted">
                  {p.range[0]}–{p.range[1]} V
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
