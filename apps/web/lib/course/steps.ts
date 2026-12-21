// A lesson as a guided walk-through: one step at a time, built from the lesson's own sections
// and its wiring. Wire steps and the Run step tick themselves off; reading steps are done
// when the student moves on.

import type { Section } from "./markdown";
import type { Connection } from "./wiring";

export type Step =
  | { kind: "read"; key: string; title: string; html: string }
  | { kind: "wire"; key: string; title: string; connection: Connection }
  | { kind: "run"; key: string; title: string; html: string };

/** Section order in the walk-through; sections a lesson does not have are skipped. */
const BEFORE_WIRES = ["goal", "wiring"];
const AFTER_WIRES = ["ideas", "plan", "steps"];
const AFTER_RUN = ["error", "challenges"];
const LAST = "learned";

const TITLES: Record<string, string> = {
  goal: "What you will build",
  wiring: "The wiring",
  ideas: "New ideas",
  plan: "Plan first",
  steps: "Read the code",
  error: "Read the error",
  challenges: "Challenges",
  learned: "What you learned",
};

/** Plain text of a pin for step titles: "uno:D13" → "D13", "led:SIG" → "SIG". */
function pinOf(r: string): string {
  return r.split(":")[1];
}

/**
 * The lesson's steps.
 * @param describe names a part pin for people, e.g. "led:SIG" → "5 mm LED module SIG".
 */
export function buildSteps(sections: Section[], wiring: Connection[], describe: (pin: string) => string): Step[] {
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const read = (key: string): Step[] => {
    const s = byKey.get(key);
    return s ? [{ kind: "read", key, title: TITLES[key] ?? s.title, html: s.html }] : [];
  };
  const wires: Step[] = wiring.map((c, i) => ({
    kind: "wire",
    key: `wire-${i}`,
    title: `Uno ${pinOf(c.a)} → ${describe(c.b)}`,
    connection: c,
  }));
  const known = [...BEFORE_WIRES, ...AFTER_WIRES, ...AFTER_RUN, "try", LAST];
  return [
    ...BEFORE_WIRES.flatMap(read),
    ...wires,
    ...AFTER_WIRES.flatMap(read),
    { kind: "run", key: "run", title: "Run it and try it", html: byKey.get("try")?.html ?? "" },
    ...AFTER_RUN.flatMap(read),
    // a section added to a lesson later still shows, before the summary
    ...sections.filter((s) => !known.includes(s.key)).flatMap((s) => read(s.key)),
    ...read(LAST),
  ];
}

export interface StepFacts {
  /** Connections made right now. */
  wired: (c: Connection) => boolean;
  /** The sketch has run (for long enough to see it work). */
  ran: boolean;
  /** Steps the student has read and moved past. */
  seen: Set<string>;
}

/** Whether a step is done. Wire steps follow the bench: unplugging a wire un-ticks its step. */
export function stepDone(step: Step, facts: StepFacts): boolean {
  if (step.kind === "wire") return facts.wired(step.connection);
  if (step.kind === "run") return facts.ran;
  return facts.seen.has(step.key);
}

/** The first step not done yet: where a student coming back to the lesson should be. */
export function firstOpen(steps: Step[], facts: StepFacts): number {
  const i = steps.findIndex((s) => !stepDone(s, facts));
  return i < 0 ? steps.length - 1 : i;
}
