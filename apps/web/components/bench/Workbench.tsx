"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LessonInfo } from "@/lib/course/lessons";
import { getPart } from "@/lib/sim/parts";
import { BenchStore, pinHint, useBench, type BenchSnapshot } from "./benchStore";
import type { PinRef } from "@/lib/sim/circuit";
import { Runner, useRunInfo } from "./runner";
import { InputsPanel, SerialMonitor } from "./RunPanels";
import { CodeCard } from "./Consoles";
import StepsPanel from "./StepsPanel";
import { FreePanel, TraySearch, freeBoards, trayItems, unoLesson, type FreeRuns } from "./FreeBuild";
import { liveOf as robotLiveOf, RobotRunner, useRunState } from "@/components/assembly/robotRunner";
import { RobotControls, SerialPanel } from "@/components/assembly/RobotRunPanel";
import WiresPanel from "./WiresPanel";
import Tour, { openTour } from "./Tour";
import { FREE } from "@/lib/bench/free";
import { wiringProgress } from "@/lib/course/wiring";
import { PartsList, SidePanel, ToolButton } from "./ui";
import type { HoverInfo } from "./BenchScene";

// three.js needs the browser (WebGL), so the 3D scene is never prerendered.
const BenchScene = dynamic(() => import("./BenchScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-ink/70">Setting out the bench…</div>,
});

type Tab = "lesson" | "code" | "serial";

/** Tooltip for a wire: both ends, and what it carries. */
function WireTip({ wire, describe }: { wire: BenchSnapshot["wires"][number] | undefined; describe: (r: PinRef) => string }) {
  if (!wire) return null;
  const what = wire.role === "power" ? "Power wire (red)" : wire.role === "ground" ? "Ground wire (black)" : `Signal wire ${wire.index + 1}`;
  return (
    <>
      <strong>
        {describe(wire.a)} → {describe(wire.b)}
      </strong>
      <span>{what} · click to select</span>
    </>
  );
}

export default function Workbench({ lessons }: { lessons: LessonInfo[] }) {
  const [store] = useState(() => new BenchStore(lessons[0].id));
  const snap = useBench(store);
  const [runner] = useState(() => new Runner());
  const courseRun = useRunInfo(runner);
  // free build: every board on the bench runs its own sketch, together (plan W11, B5)
  const [freeRunner] = useState(() => new RobotRunner());
  const freeRun = useRunState(freeRunner);
  const freeLive = useMemo(() => robotLiveOf(freeRunner), [freeRunner]);
  const [tab, setTab] = useState<Tab>("lesson");
  /** Below the lg breakpoint each panel is a sheet over the bench, opened from the toolbar: one at a time. */
  const [sheet, setSheet] = useState<"lesson" | "parts" | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [hover, setHover] = useState<HoverInfo>(null);
  const [zoomTip, setZoomTip] = useState(false);
  const zoomTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onPlainWheel = useCallback(() => {
    setZoomTip(true);
    clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => setZoomTip(false), 1600);
  }, []);
  const free = snap.lesson === FREE;
  const run = free ? { running: freeRun.running, soundOn: freeRun.soundOn, note: freeRun.note } : courseRun;
  const lesson = lessons.find((l) => l.id === snap.lesson) ?? lessons[0];
  const { progress, issues, circuit } = snap;
  // free build: what each board runs, picked by the student
  const [freeRuns, setFreeRuns] = useState<FreeRuns>({});
  const boards = freeBoards(circuit);
  const runs = boards.filter((b) => freeRuns[b.id]).map((b) => ({ board: b.id, sketch: freeRuns[b.id] }));
  const freeLesson = unoLesson(circuit, freeRuns);
  const sketch = free ? lessons.find((l) => l.id === freeLesson) : lesson;
  const sketchReady = free ? runs.length > 0 && (!freeLesson || wiringProgress(circuit, freeLesson).complete) : true;
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  // a new lesson means new parts: stop the sketch and show the new bench dark
  useEffect(() => {
    runner.setCircuit(snap.circuit);
    freeRunner.setCircuit(snap.circuit, "0.1.0", true);
  }, [runner, freeRunner, snap.circuit]);
  useEffect(
    () => () => {
      runner.dispose();
      freeRunner.dispose();
    },
    [runner, freeRunner],
  );

  // a wiring mistake while running (a short, two outputs on one wire): power off, like a real fuse would
  const hasErrors = errors.length > 0;
  useEffect(() => {
    const why = `Stopped: fix the problems on the ${free ? "Build" : "Lesson"} tab, then press Run again.`;
    if (hasErrors && runner.running) runner.stop(why);
    if (hasErrors && freeRunner.getState().running) freeRunner.stop(why);
  }, [hasErrors, runner, freeRunner, free]);

  const toggleRun = () => {
    if (free) {
      if (freeRun.running) freeRunner.stop();
      else if (sketchReady) freeRunner.start(runs);
      return;
    }
    if (run.running) runner.stop();
    else if (sketch && sketchReady) runner.start(snap.circuit, sketch.id);
  };

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else frame.current?.requestFullscreen();
  };

  const total = progress.done.length + progress.missing.length;
  const benchParts = snap.parts.filter((p) => p.partId !== "uno");

  return (
    <div ref={frame} className={`flex flex-col bg-paper ${full ? "h-screen" : "h-[calc(100dvh-4rem)] min-h-[640px]"}`}>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Lesson</span>
          <select
            className="h-9 rounded-md border border-line bg-paper px-2 font-semibold"
            value={snap.lesson}
            onChange={(e) => store.setLesson(e.target.value)}
          >
            <optgroup label="Lessons">
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.number}. {l.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Your own">
              <option value={FREE}>Free build</option>
            </optgroup>
          </select>
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleRun}
            disabled={!run.running && (hasErrors || !sketchReady)}
            title={
              run.running
                ? undefined
                : hasErrors
                  ? `Fix the problems on the ${free ? "Build" : "Lesson"} tab first`
                  : !sketchReady
                    ? free && runs.length > 0
                      ? "Wire what the sketch needs first (see the Build tab)"
                      : free
                        ? "Pick a sketch for a board on the Build tab"
                        : "Wire what the sketch needs first"
                    : undefined
            }
            className={`h-9 rounded-md px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              run.running ? "bg-ink text-paper hover:bg-ink/85" : "bg-ok text-paper hover:bg-ok/85"
            }`}
          >
            {run.running ? "■ Stop" : "▶ Run"}
          </button>
          <ToolButton onClick={() => (free ? freeRunner.setSound(!run.soundOn) : runner.setSound(!run.soundOn))} pressed={run.soundOn}>
            {run.soundOn ? "Sound on" : "Sound off"}
          </ToolButton>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <span className="lg:hidden">
            <ToolButton onClick={() => setSheet(sheet === "parts" ? null : "parts")} pressed={sheet === "parts"}>
              Parts
            </ToolButton>
          </span>
          <span className="lg:hidden">
            <ToolButton onClick={() => setSheet(sheet === "lesson" ? null : "lesson")} pressed={sheet === "lesson"}>
              {free ? "Build panel" : "Lesson panel"}
            </ToolButton>
          </span>
          {total > 0 && !progress.complete && <ToolButton onClick={() => store.wireItForMe()}>Wire it for me</ToolButton>}
          <ToolButton onClick={() => store.resetLayout()}>Tidy the bench</ToolButton>
          {snap.wires.length > 0 && <ToolButton onClick={() => store.removeWires()}>Remove all wires</ToolButton>}
          <ToolButton onClick={openTour}>Tour</ToolButton>
          <ToolButton onClick={() => store.toggleTopView()} pressed={snap.topView}>
            Top view
          </ToolButton>
          <ToolButton onClick={toggleFull} pressed={full}>
            {full ? "Exit full screen" : "Full screen"}
          </ToolButton>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* the parts panel: what is on the bench (free build: the tray to take parts from) */}
        <SidePanel
          side="left"
          name="Parts"
          sheet={sheet === "parts"}
          onCloseSheet={() => setSheet(null)}
          header={
            <>
              <p className="text-sm text-muted">{free ? "Add parts to the bench" : "On the bench"}</p>
              <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight">Parts</h2>
            </>
          }
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            {free ? (
              <TraySearch items={trayItems(snap.parts, store)} />
            ) : (
              <PartsList
                items={[
                  { key: "uno", name: "Arduino Uno R3", summary: getPart("uno").summary },
                  ...benchParts.map((p) => ({ key: p.id, name: getPart(p.partId).name, summary: getPart(p.partId).summary })),
                ]}
              />
            )}
          </div>
        </SidePanel>

        {/* the bench */}
        <div
          className="relative min-w-0 flex-1 bg-mat"
          role="region"
          aria-label="3D bench. Use the mouse to wire and move parts; with the keyboard, use the wires list on the side panel."
        >
          <BenchScene
            store={store}
            runner={runner}
            live={free ? freeLive : undefined}
            onHover={setHover}
            wheelZoom={full}
            onPlainWheel={onPlainWheel}
          />
          <p
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-sm text-paper"
          >
            {run.note && !snap.pending
              ? run.note
              : snap.pending
                ? `${circuit.describe(snap.pending)} picked up. Now click the pin it should connect to (Esc cancels).`
                : snap.notice
                  ? snap.notice
                  : snap.selectedWire
                    ? "Wire selected. Press Delete or “Remove” to take it out."
                    : snap.selectedPart
                      ? `${circuit.nameOf(snap.selectedPart)}: drag to move · R rotates${free ? " · Delete removes it" : ""}`
                      : "Click a pin, then the pin it should connect to. Drag a part to move it."}
          </p>
          <Tour />
          {zoomTip && (
            <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-sm text-paper">
              To zoom, scroll while holding Ctrl, or pinch on the trackpad
            </p>
          )}
        </div>
        {hover && !("part" in hover) && (
          <div className="bench-tip pointer-events-none fixed z-50" style={{ left: hover.x + 14, top: hover.y + 18 }} role="tooltip">
            {"ref" in hover ? (
              <>
                <strong>{circuit.describe(hover.ref)}</strong>
                {pinHint(circuit, hover.ref) && <span>{pinHint(circuit, hover.ref)}</span>}
              </>
            ) : (
              <WireTip wire={"wire" in hover ? snap.wires.find((w) => w.id === hover.wire) : undefined} describe={(r) => circuit.describe(r)} />
            )}
          </div>
        )}

        {/* lesson panel */}
        <SidePanel
          id="lesson-panel"
          side="right"
          name={free ? "Build panel" : "Lesson panel"}
          sheet={sheet === "lesson"}
          onCloseSheet={() => setSheet(null)}
          header={
            <>
              <p className="text-sm text-muted">{free ? "Your own circuit" : `Lesson ${lesson.number}`}</p>
              <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight">{free ? "Free build" : lesson.title}</h2>
            </>
          }
        >
          <div role="tablist" className="flex gap-1 border-b border-line px-3">
            {(["lesson", "code", "serial"] as Tab[]).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === t ? "border-jumper text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {t === "lesson" ? (free ? "Build" : "Lesson") : t === "code" ? "Code" : "Serial Monitor"}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "lesson" ? (
              <div>
                {free ? (
                  <FreePanel
                    lessons={lessons}
                    runs={freeRuns}
                    onRuns={(r) => {
                      freeRunner.stop();
                      setFreeRuns(r);
                    }}
                    circuit={circuit}
                    store={store}
                  />
                ) : (
                  <StepsPanel
                    key={lesson.id}
                    lesson={lesson}
                    next={lessons[lessons.indexOf(lesson) + 1]}
                    snap={snap}
                    store={store}
                    runner={runner}
                    onRun={() => !run.running && toggleRun()}
                    onNextLesson={() => {
                      const n = lessons[lessons.indexOf(lesson) + 1];
                      if (n) store.setLesson(n.id);
                    }}
                  />
                )}
                <div className="space-y-5 border-t border-line px-5 py-4">
                  {errors.length > 0 && (
                    <section>
                      <h3 className="text-sm font-semibold text-problem">Fix before running</h3>
                      <ul className="mt-2 space-y-2">
                        {errors.map((i, n) => (
                          <li key={n} className="rounded-md border border-problem/30 bg-problem/5 px-3 py-2 text-sm">
                            {i.message}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {warnings.length > 0 && (
                    <section>
                      <h3 className="text-sm font-semibold text-warn">Check these</h3>
                      <ul className="mt-2 space-y-2">
                        {warnings.map((i, n) => (
                          <li key={n} className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-sm">
                            {i.message}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {free ? (
                    snap.parts.some((p) => ["battery", "line", "pir", "gyro", "hcsr04", "tft", "esp32"].includes(p.partId)) && (
                      <RobotControls runner={freeRunner} parts={snap.parts} />
                    )
                  ) : (
                    <InputsPanel runner={runner} parts={snap.parts} nameOf={(id) => circuit.nameOf(id)} />
                  )}
                  <WiresPanel snap={snap} store={store} />
                </div>
              </div>
            ) : tab === "code" ? (
              <div className="p-4">
                <CodeCard code={sketch ? sketch.code : "// Pick a sketch on the Build tab to see its code here."} />
              </div>
            ) : free ? (
              <SerialPanel runner={freeRunner} boards={boards.map((b) => ({ id: b.id, name: circuit.nameOf(b.id) }))} />
            ) : (
              <SerialMonitor runner={runner} />
            )}
          </div>
        </SidePanel>
      </div>
    </div>
  );
}
