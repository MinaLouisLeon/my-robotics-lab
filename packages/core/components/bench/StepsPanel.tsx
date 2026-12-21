"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LessonInfo } from "../../lib/course/lessons";
import { buildSteps, firstOpen, stepDone, type Step, type StepFacts } from "../../lib/course/steps";
import { LESSON_WIRING, planWires } from "../../lib/course/wiring";
import type { BenchSnapshot, BenchStore } from "./benchStore";
import { useRunInfo, type Runner } from "./runner";

/** How long the sketch must run before "Run it and try it" ticks itself off. */
const RAN_AFTER_MS = 1500;
/** Pause before moving on from a wire step that was just completed, so the tick is seen. */
const ADVANCE_MS = 700;

interface Progress {
  index: number;
  seen: string[];
  ran: boolean;
}

const START: Progress = { index: 0, seen: [], ran: false };

/** An updater for the per-lesson progress map that changes one lesson's entry. */
function patch(id: string, f: (p: Progress) => Progress) {
  return (all: Record<string, Progress>) => ({ ...all, [id]: f(all[id] ?? START) });
}

/** The lesson, one step at a time. Wire and Run steps tick themselves off from the bench. */
export default function StepsPanel({
  lesson,
  next,
  snap,
  store,
  runner,
  onRun,
  onNextLesson,
}: {
  lesson: LessonInfo;
  next?: LessonInfo;
  snap: BenchSnapshot;
  store: BenchStore;
  runner: Runner;
  onRun: () => void;
  onNextLesson: () => void;
}) {
  const run = useRunInfo(runner);
  const steps = useMemo(
    () => buildSteps(lesson.sections, LESSON_WIRING[lesson.id] ?? [], (r) => snap.circuit.describe(r as `${string}:${string}`)),
    [lesson, snap.circuit],
  );
  // where each lesson was left, so going back to a lesson returns to the same step
  const [all, setAll] = useState<Record<string, Progress>>({});
  const p = all[lesson.id] ?? START;

  const done = new Set(snap.progress.done);
  const facts: StepFacts = { wired: (c) => done.has(c), ran: p.ran, seen: new Set(p.seen) };
  const index = Math.min(p.index, steps.length - 1);
  const step = steps[index];
  const stepIsDone = stepDone(step, facts);

  const go = (i: number) => {
    store.clearHint();
    setAll(patch(lesson.id, (q) => ({ ...q, index: Math.max(0, Math.min(steps.length - 1, i)), seen: step.kind === "read" && i > index ? [...new Set([...q.seen, step.key])] : q.seen })));
  };

  // "Run it and try it" ticks once the sketch has run for a moment
  const lessonId = lesson.id;
  useEffect(() => {
    if (!run.running) return;
    const t = setTimeout(() => setAll(patch(lessonId, (q) => ({ ...q, ran: true }))), RAN_AFTER_MS);
    return () => clearTimeout(t);
  }, [run.running, lessonId]);

  // a wire step that just got done moves on by itself, past wire steps already done
  const wireJustDone = step.kind === "wire" && stepIsDone;
  let nextOpen = index + 1;
  while (nextOpen < steps.length && steps[nextOpen].kind === "wire" && stepDone(steps[nextOpen], facts)) nextOpen++;
  nextOpen = Math.min(nextOpen, steps.length - 1);
  const stepKey = step.key;
  useEffect(() => {
    if (!wireJustDone) return;
    const t = setTimeout(() => setAll(patch(lessonId, (q) => ({ ...q, index: nextOpen }))), ADVANCE_MS);
    return () => clearTimeout(t);
  }, [wireJustDone, stepKey, lessonId, nextOpen]);

  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [stepKey, lessonId]);

  const last = index === steps.length - 1;
  const wireSteps = steps.filter((s) => s.kind === "wire");
  const wiredCount = wireSteps.filter((s) => stepDone(s, facts)).length;
  const resume = firstOpen(steps, facts);

  return (
    <div className="flex flex-col">
      {/* where you are */}
      <div className="border-b border-line px-5 pb-3 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Step {index + 1} of {steps.length}
          </p>
          {wireSteps.length > 0 && (
            <p className="text-xs text-muted">
              {wiredCount} of {wireSteps.length} wires
            </p>
          )}
        </div>
        <ol className="mt-2 flex flex-wrap gap-1" aria-label="Steps">
          {steps.map((s, i) => {
            const d = stepDone(s, facts);
            return (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  title={s.title}
                  aria-label={`Step ${i + 1}: ${s.title}${d ? " (done)" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                  className={`block h-2 rounded-full transition-all ${i === index ? "w-6" : "w-3"} ${
                    d ? "bg-ok" : i === index ? "bg-jumper" : s.kind === "wire" ? "bg-line" : "bg-paper-2 ring-1 ring-inset ring-line"
                  }`}
                />
              </li>
            );
          })}
        </ol>
        <h3 className="mt-3 font-display text-lg font-extrabold leading-tight">
          {stepIsDone && <span className="mr-1.5 text-ok" aria-label="done">✓</span>}
          {step.title}
        </h3>
      </div>

      <div ref={body} className="space-y-4 px-5 py-4">
        {step.kind === "wire" ? (
          <WireStep step={step} done={stepIsDone} snap={snap} store={store} />
        ) : step.kind === "run" ? (
          <RunStep html={step.html} ran={p.ran} running={run.running} blocked={snap.issues.some((i) => i.level === "error")} onRun={onRun} />
        ) : (
          <div className="lesson-md" dangerouslySetInnerHTML={{ __html: step.html }} />
        )}

        {step.key === "wiring" && wireSteps.length > 0 && (
          <p className="rounded-md bg-paper-2 px-3 py-2 text-sm">
            Next you will add the wires <strong>one at a time</strong>. Stuck? Press <strong>Show me</strong> on any wire step.
          </p>
        )}
        {last && (
          <div className="rounded-md border border-ok/40 bg-ok/10 px-3 py-3 text-sm">
            <p className="font-semibold">🎉 Lesson {lesson.number} complete!</p>
            {resume !== index && !stepDone(steps[resume], facts) && (
              <p className="mt-1">
                Still open:{" "}
                <button type="button" className="font-semibold underline" onClick={() => go(resume)}>
                  {steps[resume].title}
                </button>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3">
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="h-9 shrink-0 whitespace-nowrap rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2 disabled:opacity-40"
        >
          ← Back
        </button>
        {last ? (
          next && (
            <button
              type="button"
              onClick={onNextLesson}
              className="flex min-h-9 min-w-0 items-center gap-3 rounded-md bg-jumper px-4 py-1.5 text-left text-ink hover:bg-jumper-dark"
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold">Next lesson</span>
                <span className="block text-sm font-bold leading-snug">{next.title}</span>
              </span>
              <span aria-hidden="true" className="text-base font-bold">→</span>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() => go(index + 1)}
            className={`h-9 shrink-0 whitespace-nowrap rounded-md px-4 text-sm font-bold ${
              stepIsDone || step.kind === "read" ? "bg-jumper text-ink hover:bg-jumper-dark" : "border border-line text-ink hover:bg-paper-2"
            }`}
          >
            {step.kind === "read" || stepIsDone ? "Next →" : "Skip for now →"}
          </button>
        )}
      </div>
    </div>
  );
}

function WireStep({ step, done, snap, store }: { step: Extract<Step, { kind: "wire" }>; done: boolean; snap: BenchSnapshot; store: BenchStore }) {
  const c = step.connection;
  // re-planned on every render: the circuit changes in place, and one plan is cheap
  const plan = done ? [] : planWires(snap.circuit, c, store.placementOf);
  const showing = snap.hint !== null;
  const viaRail = plan.length === 2 || (plan.length === 1 && plan[0][0].startsWith("breadboard:"));
  const unoPin = c.a.split(":")[1];
  const name = (r: string) => snap.circuit.describe(r as `${string}:${string}`);
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <PinChip>Uno {unoPin === "GND" ? "GND (any)" : unoPin}</PinChip>
        <span aria-hidden>→</span>
        <PinChip>{name(c.b)}</PinChip>
      </p>
      {c.why && <p className="text-sm text-muted">Why: {c.why}.</p>}

      {done ? (
        <p className="rounded-md border border-ok/40 bg-ok/10 px-3 py-2 text-sm font-semibold">✓ Connected</p>
      ) : (
        <>
          {viaRail && (
            <p className="rounded-md bg-paper-2 px-3 py-2 text-sm">
              {plan.length === 2 ? (
                <>
                  The Uno&apos;s {unoPin} pin goes to the breadboard first: a wire from <strong>{name(plan[0][0])}</strong> to the{" "}
                  <strong>{rail(plan[0][1])}</strong>, then one from the rail to <strong>{name(c.b)}</strong>.
                </>
              ) : (
                <>
                  The <strong>{rail(plan[0][0])}</strong> already carries {unoPin}: add a wire from any hole on it to <strong>{name(c.b)}</strong>.
                </>
              )}
            </p>
          )}
          {plan.length === 0 && (
            <p className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-sm">
              There is no free pin for this wire. Remove a wire that is in the wrong place, then try again.
            </p>
          )}
          <p className="text-sm">Click one end, then the other. The step ticks itself off when the wire is in.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={plan.length === 0}
              onClick={() => (showing ? store.clearHint() : store.showMe(c))}
              aria-pressed={showing}
              className="h-9 rounded-md bg-ink px-3 text-sm font-semibold text-paper hover:bg-ink/85 disabled:opacity-40"
            >
              {showing ? "Hide hint" : "Show me"}
            </button>
            <button
              type="button"
              disabled={plan.length === 0}
              onClick={() => store.wireOne(c)}
              className="h-9 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2 disabled:opacity-40"
            >
              Wire this one for me
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** "breadboard:BP7" → "red + rail (bottom)". */
function rail(r: string): string {
  const id = r.split(":")[1] ?? "";
  const side = id[0] === "T" ? "top" : "bottom";
  return id[1] === "P" ? `red + rail (${side})` : id[1] === "N" ? `blue − rail (${side})` : `breadboard hole ${id}`;
}

function PinChip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md border border-line bg-paper-2 px-2 py-1 font-mono text-[13px] font-semibold">{children}</span>;
}

function RunStep({ html, ran, running, blocked, onRun }: { html: string; ran: boolean; running: boolean; blocked: boolean; onRun: () => void }) {
  return (
    <div className="space-y-3">
      {!running && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onRun}
            disabled={blocked}
            className="h-9 rounded-md bg-ok px-4 text-sm font-bold text-paper hover:bg-ok/85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ▶ Run
          </button>
          <span className="text-sm text-muted">{blocked ? "Fix the problems below first." : ran ? "Run it again any time." : "Start the sketch on the Uno."}</span>
        </div>
      )}
      {running && <p className="rounded-md border border-ok/40 bg-ok/10 px-3 py-2 text-sm font-semibold">● Running. Watch the bench.</p>}
      <div className="lesson-md" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

