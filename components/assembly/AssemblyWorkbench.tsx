"use client";

// The assembly guide's workbench (plan W10), laid out like the course's: a toolbar (lesson, Run, Sound, …), the robot
// on the bench, and a side panel with the lesson, its code and the Serial Monitors. With no lesson open it shows the
// whole robot and the version's overview.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AssemblyLesson } from "@/lib/assembly/lessons";
import type { AssemblyVersion } from "@/lib/assembly/versions";
import type { RobotLesson } from "@/lib/assembly/robot010";
import type { Placement } from "@/lib/bench/layout";
import type { PinRef } from "@/lib/sim/circuit";
import { getPart } from "@/lib/sim/parts";
import { robotCircuit } from "@/lib/assembly/robotSim";
import { pinName, type AssemblyStep } from "@/lib/assembly/lessonSteps";
import { PanelResizer, ToolButton } from "@/components/bench/ui";
import { usePanelWidth } from "@/components/bench/panelWidth";
import { LessonStore, useLesson, type LessonSnapshot } from "./lessonStore";
import { useRunState, type RobotRunner } from "./robotRunner";
import { Meter, RobotControls, SerialPanel, BOARDS } from "./RobotRunPanel";

// three.js needs the browser (WebGL), so the 3D scene is never prerendered.
const RobotBench = dynamic(() => import("./RobotBench"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-ink/70">Setting out the robot…</div>,
});

type Tab = "lesson" | "code" | "serial";

export interface RobotBuild {
  lessons: RobotLesson[];
  parts: Parameters<typeof robotCircuit>[0];
  wires: Parameters<typeof robotCircuit>[1];
  home: Record<string, Placement>;
}

function stepText(step: AssemblyStep, snap: LessonSnapshot): { title: string; why?: string } {
  if (step.kind === "plug") {
    const p = step.part;
    const board = p.plug!.board === "bb1" ? "breadboard 1" : "breadboard 2";
    const holes = Object.entries(p.plug!.holes)
      .map(([leg, hole]) => `${leg} ${hole}`)
      .join(" · ");
    return { title: `Plug in the ${getPart(p.partId).short ?? getPart(p.partId).name}`, why: `${board}: ${holes}` };
  }
  if (step.kind === "wire") return { title: `${pinName(snap.circuit, step.a)} → ${pinName(snap.circuit, step.b)}`, why: step.why };
  return { title: "Run the test" };
}

/** This lesson's plug-in and wire steps, each with Show me and Do it. */
function Steps({ store, snap }: { store: LessonStore; snap: LessonSnapshot }) {
  const open = snap.done.findIndex((d, i) => !d && snap.steps[i].kind !== "run");
  const work = snap.steps.filter((s) => s.kind !== "run");
  const doneCount = snap.steps.filter((s, i) => s.kind !== "run" && snap.done[i]).length;
  if (work.length === 0) return <p className="text-sm text-muted">Nothing to plug in or wire in this lesson.</p>;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Build</h3>
        <p className="text-xs text-muted">
          {doneCount} of {work.length} done
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2 ring-1 ring-inset ring-line">
        <div className="h-full bg-ok transition-all" style={{ width: `${(100 * doneCount) / work.length}%` }} />
      </div>
      <ol className="mt-3 space-y-1.5">
        {snap.steps.map((step, i) => {
          if (step.kind === "run") return null;
          const { title, why } = stepText(step, snap);
          const done = snap.done[i];
          return (
            <li key={i} className={`rounded-md border px-3 py-2 text-sm ${i === open ? "border-jumper bg-jumper/10" : "border-line"} ${done ? "opacity-60" : ""}`}>
              <div className="flex items-start gap-2">
                <span aria-hidden className={`mt-0.5 w-5 shrink-0 font-mono text-xs ${done ? "text-ok" : "text-muted"}`}>
                  {done ? "✓" : `${i + 1}.`}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{title}</p>
                  {why && <p className="text-xs text-muted">{why}</p>}
                </div>
                {!done && (
                  <span className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => store.showMe(step)} className="h-7 rounded-md bg-ink px-2 text-xs font-semibold text-paper hover:bg-ink/85">
                      Show me
                    </button>
                    <button type="button" onClick={() => store.doStep(step)} className="h-7 rounded-md border border-line px-2 text-xs font-semibold hover:bg-paper-2">
                      Do it
                    </button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The parts drawer under the bench: what this lesson puts on the robot. */
function PartsDrawer({ parts }: { parts: { partId: string }[] }) {
  const counted = new Map<string, number>();
  for (const p of parts) counted.set(p.partId, (counted.get(p.partId) ?? 0) + 1);
  return (
    <div className="border-t border-line bg-paper-2 px-4 py-2">
      <div className="flex gap-px overflow-x-auto rounded-md border border-line bg-line">
        {counted.size === 0 ? (
          <div className="flex-1 bg-paper px-3 py-2">
            <p className="text-sm font-semibold">No new parts</p>
            <p className="text-xs text-muted">This lesson uses what is already on the robot.</p>
          </div>
        ) : (
          [...counted].map(([partId, n]) => (
            <div key={partId} className="min-w-44 flex-1 bg-paper px-3 py-2">
              <p className="text-sm font-semibold">
                {n > 1 && `${n} × `}
                {getPart(partId).name}
              </p>
              <p className="text-xs text-muted">{getPart(partId).summary}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function AssemblyWorkbench({
  version,
  info,
  build,
  lesson,
  text,
  runner,
  onLesson,
}: {
  version: string;
  info: AssemblyVersion;
  build: RobotBuild;
  /** The open lesson, or null for the version's overview. */
  lesson: RobotLesson | null;
  text: AssemblyLesson | null;
  runner: RobotRunner;
  onLesson: (n: number | null) => void;
}) {
  const run = useRunState(runner);
  const panelWidth = usePanelWidth();
  const [tab, setTab] = useState<Tab>("lesson");
  /** Below the lg breakpoint the panel is a sheet over the bench, opened from the toolbar. */
  const [sheet, setSheet] = useState(false);
  const [topView, setTopView] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [zoomTip, setZoomTip] = useState(false);
  const zoomTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onPlainWheel = useCallback(() => {
    setZoomTip(true);
    clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => setZoomTip(false), 1600);
  }, []);

  // one store per lesson: the robot as the earlier lessons left it, plus this lesson's work
  const n = lesson?.n ?? null;
  const store = useMemo(() => (n === null ? null : new LessonStore(build.lessons, n)), [build.lessons, n]);
  const whole = useMemo(() => robotCircuit(build.parts, build.wires), [build]);
  const [selectedWire, setSelectedWire] = useState<string | null>(null);
  const [shownFor, setShownFor] = useState(store);
  if (shownFor !== store) {
    // a new lesson: back to its first tab, no wire picked
    setShownFor(store);
    setSelectedWire(null);
    setTab("lesson");
  }

  useEffect(() => {
    if (!store) {
      runner.setCircuit(whole, version);
      return () => runner.stop();
    }
    const unwatch = store.watchCircuit((c) => runner.setCircuit(c, version));
    return () => {
      unwatch();
      runner.stop();
    };
  }, [store, whole, runner, version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") store?.cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store]);

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else frame.current?.requestFullscreen();
  };

  return store && lesson && text ? (
    <LessonFrame
      {...{ frame, full, toggleFull, sheet, setSheet, tab, setTab, topView, setTopView, zoomTip, onPlainWheel, panelWidth }}
      store={store}
      lesson={lesson}
      text={text}
      build={build}
      runner={runner}
      running={run.running}
      note={run.note}
      selectedWire={selectedWire}
      setSelectedWire={setSelectedWire}
      onLesson={onLesson}
    />
  ) : (
    <Frame
      {...{ frame, full, toggleFull, sheet, setSheet, topView, setTopView, zoomTip, panelWidth }}
      lessons={build.lessons}
      current={null}
      onLesson={onLesson}
      runButton={<RunButton disabled title="Open a lesson to run its test" running={false} onClick={() => {}} />}
      extraTools={null}
      bench={<RobotBench key={version} circuit={whole} home={build.home} runner={runner} topView={topView} wheelZoom={full} onPlainWheel={onPlainWheel} />}
      status="The whole robot. Drag to turn · right-drag to move · Ctrl + wheel to zoom · point at a part to see its name."
      panelTitle={
        <>
          <p className="text-sm text-muted">Assembly {info.version}</p>
          <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight">{info.title}</h2>
        </>
      }
      panel={
        <div className="space-y-5 px-5 py-4">
          <div className="lesson-md text-sm [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-extrabold" dangerouslySetInnerHTML={{ __html: info.html }} />
          <section>
            <h3 className="text-sm font-semibold">Open a lesson</h3>
            <ol className="mt-2 space-y-1.5">
              {build.lessons.map((l) => (
                <li key={l.n}>
                  <button type="button" onClick={() => onLesson(l.n)} className="w-full rounded-md border border-line px-3 py-2 text-left text-sm hover:border-ink hover:bg-paper-2">
                    <span className="font-mono text-muted">{l.n}.</span> <span className="font-semibold">{l.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      }
      drawer={null}
    />
  );
}

function RunButton({ running, disabled, title, onClick }: { running: boolean; disabled: boolean; title?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`h-9 rounded-md px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        running ? "bg-ink text-paper hover:bg-ink/85" : "bg-ok text-paper hover:bg-ok/85"
      }`}
    >
      {running ? "■ Stop" : "▶ Run"}
    </button>
  );
}

interface FrameState {
  frame: React.RefObject<HTMLDivElement | null>;
  full: boolean;
  toggleFull: () => void;
  sheet: boolean;
  setSheet: (v: boolean) => void;
  topView: boolean;
  setTopView: (v: boolean) => void;
  zoomTip: boolean;
  panelWidth: number;
}

function LessonFrame({
  store,
  lesson,
  text,
  build,
  runner,
  running,
  note,
  selectedWire,
  setSelectedWire,
  onLesson,
  tab,
  setTab,
  onPlainWheel,
  ...f
}: FrameState & {
  store: LessonStore;
  lesson: RobotLesson;
  text: AssemblyLesson;
  build: RobotBuild;
  runner: RobotRunner;
  running: boolean;
  note: string | null;
  selectedWire: string | null;
  setSelectedWire: (id: string | null) => void;
  onLesson: (n: number | null) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  onPlainWheel: () => void;
}) {
  const snap = useLesson(store);
  const wire = selectedWire ? snap.circuit.wires.find((w) => w.id === selectedWire) : undefined;
  const removable = !!wire && snap.removable.has([wire.a, wire.b].sort().join("|"));
  const workLeft = snap.done.some((d, i) => !d && snap.steps[i].kind !== "run");
  const errors = snap.issues.filter((i) => i.level === "error");
  const warnings = snap.issues.filter((i) => i.level === "warning");
  const canRun = lesson.runs.length > 0 || !!lesson.meter;
  const blocked = !canRun
    ? "The bench doesn't run this lesson: it happens on the real robot"
    : workLeft
      ? "Do every step first (or Build it for me)"
      : errors.length
        ? "Fix the wiring problem first"
        : null;
  const prev = build.lessons.find((l) => l.n === lesson.n - 1);
  const next = build.lessons.find((l) => l.n === lesson.n + 1);
  const goal = text.sections.find((s) => s.key === "goal");
  const sections = text.sections.filter((s) => s.key !== "goal");
  const boardOf = (sketch: string) => BOARDS.find((b) => b.id === lesson.runs.find((r) => r.sketch === sketch)?.board)?.name;

  const toggleRun = () => {
    if (running) runner.stop();
    else if (!blocked) {
      runner.setMeter((lesson.meter ?? []).map((m) => m.at as PinRef));
      runner.start(lesson.runs);
      if (!lesson.meter) setTab("serial");
    }
  };

  const status =
    note && !snap.pending
      ? note
      : snap.pending
        ? `${pinName(snap.circuit, snap.pending)} picked up. Now click the other end (Esc cancels).`
        : snap.notice
          ? snap.notice
          : wire
            ? removable
              ? "Wire selected. Press “Remove this wire” to take it out."
              : "This wire came with an earlier lesson: it stays."
            : workLeft
              ? "Click a pin or a hole, then a second one: that adds a jumper wire. Click a hovering part to plug it in."
              : canRun
                ? running
                  ? "Running. Watch the bench and the Serial Monitor."
                  : "All built. Press Run."
                : "All built. This lesson happens on the real robot.";

  return (
    <Frame
      {...f}
      lessons={build.lessons}
      current={lesson.n}
      onLesson={onLesson}
      runButton={<RunButton running={running} disabled={!running && !!blocked} title={running ? undefined : (blocked ?? undefined)} onClick={toggleRun} />}
      extraTools={
        <>
          {canRun && <SoundButton runner={runner} />}
          {workLeft && <ToolButton onClick={() => store.doAll()}>Build it for me</ToolButton>}
          {wire && removable && (
            <ToolButton
              onClick={() => {
                store.removeWire(wire.a, wire.b);
                setSelectedWire(null);
              }}
            >
              Remove this wire
            </ToolButton>
          )}
          <ToolButton onClick={() => store.reset()}>Start over</ToolButton>
        </>
      }
      bench={
        <RobotBench
          circuit={snap.circuit}
          home={build.home}
          runner={runner}
          topView={f.topView}
          wheelZoom={f.full}
          onPlainWheel={onPlainWheel}
          lesson={{
            floating: snap.floating,
            pending: snap.pending,
            hint: snap.hint,
            selectedWire,
            onPin: (r) => store.clickPin(r),
            onPlug: (id) => store.plug(id),
            onWire: setSelectedWire,
          }}
        />
      }
      status={status}
      panelTitle={
        <>
          <p className="text-sm text-muted">Lesson {lesson.n} of {build.lessons.length}</p>
          <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight">{text.title}</h2>
        </>
      }
      tabs={{ tab, setTab, serialDot: running }}
      panel={
        tab === "lesson" ? (
          <div>
            <div className="space-y-5 px-5 py-4">
              {goal && <div className="lesson-md text-sm" dangerouslySetInnerHTML={{ __html: goal.html }} />}
              <Steps store={store} snap={snap} />
              {errors.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold text-problem">Fix before running</h3>
                  <ul className="mt-2 space-y-2">
                    {errors.map((i, k) => (
                      <li key={k} className="rounded-md border border-problem/30 bg-problem/5 px-3 py-2 text-sm">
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
                    {warnings.map((i, k) => (
                      <li key={k} className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-sm">
                        {i.message}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {lesson.meter && <Meter runner={runner} points={lesson.meter} />}
              {canRun && <RobotControls runner={runner} parts={snap.circuit.partList} />}
            </div>
            <article className="lesson-md space-y-1 border-t border-line px-5 py-4 text-sm [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-extrabold">
              {sections.map((s) => (
                <section key={s.key}>
                  <h2>{s.title}</h2>
                  <div dangerouslySetInnerHTML={{ __html: s.html }} />
                </section>
              ))}
            </article>
            <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3">
              <button
                type="button"
                onClick={() => onLesson(prev ? prev.n : null)}
                className="h-9 shrink-0 whitespace-nowrap rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2"
              >
                ← {prev ? "Back" : "Overview"}
              </button>
              {next && (
                <button
                  type="button"
                  onClick={() => onLesson(next.n)}
                  className="flex min-h-9 min-w-0 items-center gap-3 rounded-md bg-jumper px-4 py-1.5 text-left text-ink hover:bg-jumper-dark"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold">Next lesson</span>
                    <span className="block text-sm font-bold leading-snug">{next.title}</span>
                  </span>
                  <span aria-hidden="true" className="text-base font-bold">
                    →
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : tab === "code" ? (
          text.sketches.length ? (
            <div className="divide-y divide-line">
              {text.sketches.map((s) => (
                <section key={s.name}>
                  <p className="px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">
                    {s.name}.ino{boardOf(s.name) && ` · ${boardOf(s.name)}`}
                  </p>
                  <pre className="overflow-x-auto px-5 py-3 font-mono text-[12.5px] leading-relaxed">
                    <code>{s.code}</code>
                  </pre>
                </section>
              ))}
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-muted">{lesson.meter ? "No sketch in this lesson: you measure with the meter." : "No test sketch in this lesson."}</p>
          )
        ) : (
          <SerialPanel key={lesson.n} runner={runner} watch={lesson.watch} />
        )
      }
      drawer={<PartsDrawer parts={lesson.parts} />}
    />
  );
}

function SoundButton({ runner }: { runner: RobotRunner }) {
  const run = useRunState(runner);
  return (
    <ToolButton onClick={() => runner.setSound(!run.soundOn)} pressed={run.soundOn}>
      {run.soundOn ? "Sound on" : "Sound off"}
    </ToolButton>
  );
}

/** The workbench frame: toolbar, bench with its status line, side panel (a sheet on small screens), parts drawer. */
function Frame({
  frame,
  full,
  toggleFull,
  sheet,
  setSheet,
  topView,
  setTopView,
  zoomTip,
  panelWidth,
  lessons,
  current,
  onLesson,
  runButton,
  extraTools,
  bench,
  status,
  panelTitle,
  tabs,
  panel,
  drawer,
}: FrameState & {
  lessons: RobotLesson[];
  current: number | null;
  onLesson: (n: number | null) => void;
  runButton: React.ReactNode;
  extraTools: React.ReactNode;
  bench: React.ReactNode;
  status: string;
  panelTitle: React.ReactNode;
  tabs?: { tab: Tab; setTab: (t: Tab) => void; serialDot: boolean };
  panel: React.ReactNode;
  drawer: React.ReactNode;
}) {
  return (
    <div ref={frame} className={`flex flex-col bg-paper ${full ? "h-screen" : "h-[calc(100dvh-4rem)] min-h-[640px]"}`}>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="text-muted">Lesson</span>
          <select
            className="h-9 min-w-0 max-w-[16rem] rounded-md border border-line bg-paper px-2 font-semibold"
            value={current ?? ""}
            onChange={(e) => onLesson(e.target.value === "" ? null : Number(e.target.value))}
          >
            <option value="">Overview: the whole robot</option>
            {lessons.map((l) => (
              <option key={l.n} value={l.n}>
                {l.n}. {l.title}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2">{runButton}</div>
        <div className="ml-auto flex flex-wrap gap-2">
          <span className="lg:hidden">
            <ToolButton onClick={() => setSheet(!sheet)} pressed={sheet}>
              {current === null ? "Overview panel" : "Lesson panel"}
            </ToolButton>
          </span>
          {extraTools}
          <ToolButton onClick={() => setTopView(!topView)} pressed={topView}>
            Top view
          </ToolButton>
          <ToolButton onClick={toggleFull} pressed={full}>
            {full ? "Exit full screen" : "Full screen"}
          </ToolButton>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* the bench */}
        <div className="relative min-w-0 flex-1 bg-mat" role="region" aria-label="3D bench with the robot">
          {bench}
          <p role="status" aria-live="polite" className="pointer-events-none absolute left-1/2 top-3 max-w-[90%] -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-center text-sm text-paper">
            {status}
          </p>
          {zoomTip && (
            <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-ink/85 px-3 py-1.5 text-sm text-paper">
              To zoom, scroll while holding Ctrl, or pinch on the trackpad
            </p>
          )}
        </div>

        {/* side panel */}
        <aside
          aria-label={current === null ? "Overview panel" : "Lesson panel"}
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
            {panelTitle}
          </div>
          {tabs && (
            <div role="tablist" className="flex gap-1 border-b border-line px-3">
              {(["lesson", "code", "serial"] as Tab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tabs.tab === t}
                  onClick={() => tabs.setTab(t)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tabs.tab === t ? "border-jumper text-ink" : "border-transparent text-muted hover:text-ink"}`}
                >
                  {t === "lesson" ? "Lesson" : t === "code" ? "Code" : "Serial Monitor"}
                  {t === "serial" && tabs.serialDot && tabs.tab !== "serial" && <span className="ml-1 text-ok">●</span>}
                </button>
              ))}
            </div>
          )}
          <div className={`min-h-0 flex-1 ${tabs?.tab === "serial" ? "flex flex-col" : "overflow-y-auto"}`}>{panel}</div>
        </aside>
      </div>

      {drawer}
    </div>
  );
}
