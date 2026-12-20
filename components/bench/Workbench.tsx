"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LessonInfo } from "@/lib/course/lessons";
import { getPart } from "@/lib/sim/parts";
import { BenchStore, pinHint, useBench, type BenchSnapshot } from "./benchStore";
import type { PinRef } from "@/lib/sim/circuit";
import { Runner, useRunInfo } from "./runner";
import { InputsPanel, SerialMonitor } from "./RunPanels";
import StepsPanel from "./StepsPanel";
import { FreePanel, PartsTray } from "./FreeBuild";
import WiresPanel from "./WiresPanel";
import Tour, { openTour } from "./Tour";
import { FREE } from "@/lib/bench/free";
import { wiringProgress } from "@/lib/course/wiring";
import { PANEL_DEFAULT, PANEL_MAX, PANEL_MIN, setPanelWidth, usePanelWidth } from "./panelWidth";
import type { HoverInfo } from "./BenchScene";

// three.js needs the browser (WebGL), so the 3D scene is never prerendered.
const BenchScene = dynamic(() => import("./BenchScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-ink/70">Setting out the bench…</div>,
});

type Tab = "lesson" | "code" | "serial";

function ToolButton({ children, onClick, pressed, primary }: { children: React.ReactNode; onClick: () => void; pressed?: boolean; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`h-9 rounded-md px-3 text-sm font-semibold transition-colors ${
        primary
          ? "bg-jumper text-ink hover:bg-jumper-dark"
          : pressed
            ? "bg-ink text-paper"
            : "border border-line bg-paper text-ink hover:bg-paper-2"
      }`}
    >
      {children}
    </button>
  );
}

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

// Drag handle on the lesson panel's left edge: drag to resize, arrow keys
// for 16px steps, Home/End for the limits, double-click to reset.
function PanelResizer({ width }: { width: number }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the lesson panel"
      aria-valuemin={PANEL_MIN}
      aria-valuemax={PANEL_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      className="group absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none outline-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        if (start.current) setPanelWidth(start.current.w + (start.current.x - e.clientX), false);
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        setPanelWidth(start.current.w + (start.current.x - e.clientX));
        start.current = null;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onDoubleClick={() => setPanelWidth(PANEL_DEFAULT)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16;
        const to =
          e.key === "ArrowLeft" ? width + step
          : e.key === "ArrowRight" ? width - step
          : e.key === "Home" ? PANEL_MAX
          : e.key === "End" ? PANEL_MIN
          : null;
        if (to === null) return;
        e.preventDefault();
        setPanelWidth(to);
      }}
    >
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-jumper group-focus-visible:bg-jumper group-active:bg-jumper" />
    </div>
  );
}

export default function Workbench({ lessons }: { lessons: LessonInfo[] }) {
  const [store] = useState(() => new BenchStore(lessons[0].id));
  const snap = useBench(store);
  const [runner] = useState(() => new Runner());
  const run = useRunInfo(runner);
  const panelWidth = usePanelWidth();
  const [tab, setTab] = useState<Tab>("lesson");
  /** Below the lg breakpoint the panel is a sheet over the bench, opened from the toolbar. */
  const [sheet, setSheet] = useState(false);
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
  const lesson = lessons.find((l) => l.id === snap.lesson) ?? lessons[0];
  // free build runs one of the lesson sketches, picked by the student
  const [freeSketch, setFreeSketch] = useState("");
  const sketch = free ? lessons.find((l) => l.id === freeSketch) : lesson;
  const { progress, issues, circuit } = snap;
  const sketchReady = !free || (sketch !== undefined && wiringProgress(circuit, sketch.id).complete);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  // a new lesson means new parts: stop the sketch and show the new bench dark
  useEffect(() => {
    runner.setCircuit(snap.circuit);
  }, [runner, snap.circuit]);
  useEffect(() => () => runner.dispose(), [runner]);

  // a wiring mistake while running (a short, two outputs on one wire): power off, like a real fuse would
  const hasErrors = errors.length > 0;
  useEffect(() => {
    if (hasErrors && runner.running) runner.stop(`Stopped: fix the problems on the ${free ? "Build" : "Lesson"} tab, then press Run again.`);
  }, [hasErrors, runner, free]);

  const toggleRun = () => {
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
                    ? sketch
                      ? "Wire what the sketch needs first (see the Build tab)"
                      : "Pick a sketch to run on the Build tab"
                    : undefined
            }
            className={`h-9 rounded-md px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              run.running ? "bg-ink text-paper hover:bg-ink/85" : "bg-ok text-paper hover:bg-ok/85"
            }`}
          >
            {run.running ? "■ Stop" : "▶ Run"}
          </button>
          <ToolButton onClick={() => runner.setSound(!run.soundOn)} pressed={run.soundOn}>
            {run.soundOn ? "Sound on" : "Sound off"}
          </ToolButton>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <span className="lg:hidden">
            <ToolButton onClick={() => setSheet(!sheet)} pressed={sheet}>
              {free ? "Build panel" : "Lesson panel"}
            </ToolButton>
          </span>
          {total > 0 && !progress.complete && <ToolButton onClick={() => store.wireItForMe()}>Wire it for me</ToolButton>}
          {snap.selectedWire && <ToolButton onClick={() => store.removeSelectedWire()}>Remove this wire</ToolButton>}
          {snap.selectedPart && <ToolButton onClick={() => store.rotatePart(snap.selectedPart!)}>Rotate (R)</ToolButton>}
          {free && snap.selectedPart && snap.selectedPart !== "uno" && (
            <ToolButton onClick={() => store.removePart(snap.selectedPart!)}>Remove this part</ToolButton>
          )}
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
        {/* the bench */}
        <div
          className="relative min-w-0 flex-1 bg-mat"
          role="region"
          aria-label="3D bench. Use the mouse to wire and move parts; with the keyboard, use the wires list on the side panel."
        >
          <BenchScene store={store} runner={runner} onHover={setHover} wheelZoom={full} onPlainWheel={onPlainWheel} />
          <p role="status" aria-live="polite" className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-sm text-paper">
            {run.note && !snap.pending
              ? run.note
              : snap.pending
              ? `${circuit.describe(snap.pending)} picked up. Now click the pin it should connect to (Esc cancels).`
              : snap.notice
                ? snap.notice
                : snap.selectedWire
                  ? "Wire selected. Press Delete or “Remove this wire”."
                  : snap.selectedPart
                    ? `${circuit.nameOf(snap.selectedPart)}: drag to move · R rotates${free && snap.selectedPart !== "uno" ? " · Delete removes it" : ""}`
                    : "Click a pin, then the pin it should connect to. Drag a part to move it."}
          </p>
          <Tour />
          {zoomTip && (
            <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-sm text-paper">
              To zoom, scroll while holding Ctrl, or pinch on the trackpad
            </p>
          )}
        </div>
        {hover && (
          <div className="bench-tip pointer-events-none fixed z-50" style={{ left: hover.x + 14, top: hover.y + 18 }} role="tooltip">
            {"ref" in hover ? (
              <>
                <strong>{circuit.describe(hover.ref)}</strong>
                {pinHint(circuit, hover.ref) && <span>{pinHint(circuit, hover.ref)}</span>}
              </>
            ) : (
              <WireTip wire={snap.wires.find((w) => w.id === hover.wire)} describe={(r) => circuit.describe(r)} />
            )}
          </div>
        )}

        {/* lesson panel */}
        <aside
          id="lesson-panel"
          aria-label={free ? "Build panel" : "Lesson panel"}
          className={`relative flex shrink-0 flex-col border-l border-line bg-paper lg:w-(--panel-w) max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:w-[min(440px,100%)] max-lg:shadow-2xl ${
            sheet ? "" : "max-lg:hidden"
          }`}
          style={{ "--panel-w": `${panelWidth}px` } as React.CSSProperties}
          onKeyDown={(e) => {
            if (e.key === "Escape" && sheet) setSheet(false);
          }}
        >
          <span className="max-lg:hidden">
            <PanelResizer width={panelWidth} />
          </span>
          <div className="relative border-b border-line px-5 py-4">
            <button
              type="button"
              onClick={() => setSheet(false)}
              aria-label="Close the panel"
              className="absolute right-3 top-3 h-8 rounded-md border border-line px-2.5 text-sm font-semibold hover:bg-paper-2 lg:hidden"
            >
              Close
            </button>
            <p className="text-sm text-muted">{free ? "Your own circuit" : `Lesson ${lesson.number}`}</p>
            <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight">{free ? "Free build" : lesson.title}</h2>
          </div>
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
                  <FreePanel lessons={lessons} sketch={freeSketch} onSketch={(id) => {
                      runner.stop();
                      setFreeSketch(id);
                    }} circuit={circuit} store={store} />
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
                  <InputsPanel runner={runner} parts={snap.parts} nameOf={(id) => circuit.nameOf(id)} />
                  <WiresPanel snap={snap} store={store} />
                </div>
              </div>
            ) : tab === "code" ? (
              <pre className="overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed">
                <code>{sketch ? sketch.code : "// Pick a sketch on the Build tab to see its code here."}</code>
              </pre>
            ) : (
              <SerialMonitor runner={runner} />
            )}
          </div>
        </aside>
      </div>

      {/* the parts drawer: one compartment per part on the bench (free build: the tray to take parts from) */}
      {free ? (
        <PartsTray parts={snap.parts} store={store} />
      ) : (
      <div className="border-t border-line bg-paper-2 px-4 py-2">
        <div className="flex gap-px overflow-x-auto rounded-md border border-line bg-line">
          <div className="min-w-44 flex-1 bg-paper px-3 py-2">
            <p className="text-sm font-semibold">Arduino Uno R3</p>
            <p className="text-xs text-muted">{getPart("uno").summary}</p>
          </div>
          {benchParts.map((p) => (
            <div key={p.id} className="min-w-44 flex-1 bg-paper px-3 py-2">
              <p className="text-sm font-semibold">{getPart(p.partId).name}</p>
              <p className="text-xs text-muted">{getPart(p.partId).summary}</p>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
