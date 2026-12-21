"use client";

// The robot bench's side-panel pieces (plan W10): the student's hands on the robot, each board's Serial Monitor
// (with a send line, as in the Arduino IDE) and lesson 1's meter. Run itself sits in the toolbar.

import { useState } from "react";
import { SerialCard } from "@/components/bench/Consoles";
import { useHands, useRunState, type RobotRunner } from "./robotRunner";

export const BOARDS: { id: string; name: string }[] = [
  { id: "mega", name: "Arduino Mega 2560" },
  { id: "uno", name: "Arduino Uno R3 (screen)" },
  { id: "esp32", name: "ESP32-S3 camera" },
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
export function RobotControls({ runner, parts }: { runner: RobotRunner; parts: { id: string; partId: string }[] }) {
  const h = useHands(runner);
  const has = (id: string) => parts.some((p) => p.partId === id);
  return (
    <section>
      <h3 className="text-sm font-semibold">Your hands</h3>
      <p className="mt-0.5 text-xs text-muted">Use these, or the switch, the buttons and the screen on the bench.</p>
      <div className="mt-2 space-y-3">
        {has("battery") && (
          <>
            <Row label="Battery pack">
              <Toggle on={h.batteryOn} onChange={(v) => runner.setHands({ batteryOn: v })}>
                {h.batteryOn ? "On" : "Off"}
              </Toggle>
            </Row>
            <Slider label="Battery" value={h.batteryVolts} min={5} max={8.6} step={0.1} shown={`${h.batteryVolts.toFixed(1)} V`} onChange={(v) => runner.setHands({ batteryVolts: v })} />
          </>
        )}
        {parts
          .filter((p) => p.partId === "switch")
          .map((p, i, all) => (
            <Row key={p.id} label={all.length > 1 ? `Power switch ${i + 1}` : "Power switch"}>
              <Toggle on={h.switches[p.id] !== false} onChange={() => runner.toggleSwitch(p.id)}>
                {h.switches[p.id] !== false ? "On" : "Off"}
              </Toggle>
            </Row>
          ))}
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

/** The boards' Serial Monitors as one: each line with its time and board. A send line (line ending "Newline", as the
 * test sketches ask) to the board picked beside it. */
export function SerialPanel({ runner, watch, boards = BOARDS }: { runner: RobotRunner; watch?: string; boards?: { id: string; name: string }[] }) {
  const state = useRunState(runner);
  const [picked, setBoard] = useState(watch ?? boards[0]?.id ?? "mega");
  const board = boards.some((b) => b.id === picked) ? picked : (boards[0]?.id ?? picked);
  const [line, setLine] = useState("");
  const nameOf = (id: string) => boards.find((b) => b.id === id)?.name ?? id;
  function send(e: React.FormEvent) {
    e.preventDefault();
    runner.send(board, line + "\n");
    setLine("");
  }
  return (
    <div className="flex h-full flex-col p-4">
      <SerialCard lines={state.lines} nameOf={nameOf} empty={state.running ? "Waiting for the boards to print…" : "Press Run to see what the boards print."} />
      <form onSubmit={send} className="mt-3 flex gap-2">
        {boards.length > 1 && (
          <select value={board} onChange={(e) => setBoard(e.target.value)} aria-label="Send to which board" className="h-9 max-w-[9rem] rounded-md border border-line bg-paper px-1 text-sm">
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name.replace(/^Arduino /, "")}
              </option>
            ))}
          </select>
        )}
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
      {state.lines.length > 0 && (
        <button type="button" onClick={() => boards.forEach((b) => runner.clearSerial(b.id))} className="mt-2 self-end rounded px-2 py-1 text-xs font-semibold text-muted hover:bg-paper-2 hover:text-ink">
          Clear
        </button>
      )}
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
