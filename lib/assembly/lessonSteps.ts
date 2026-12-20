// One assembly lesson on the bench (plan W10 step A5): the robot as the earlier lessons left it, the lesson's own
// parts and wires as steps, and when each step counts as done. Pure, so the tests and the page share it.
import { Circuit, ref, splitRef, type PartInstance, type PinRef } from "../sim/circuit";
import { getPart } from "../sim/parts";
import { robotAfter, type RobotLesson } from "./robot010";

export type AssemblyStep =
  | { kind: "plug"; part: PartInstance }
  | { kind: "wire"; a: PinRef; b: PinRef; why?: string }
  | { kind: "run" };

/** What the student has done in this lesson so far. */
export interface LessonWork {
  /** Small parts plugged in. */
  plugged: string[];
  /** Jumper wires added (any, right or wrong: the checks say which). */
  wires: [PinRef, PinRef][];
}

export const NO_WORK: LessonWork = { plugged: [], wires: [] };

export function lessonSteps(lesson: RobotLesson): AssemblyStep[] {
  return [
    ...lesson.parts.filter((p) => p.plug).map((part): AssemblyStep => ({ kind: "plug", part })),
    ...lesson.wires.map(([a, b, why]): AssemblyStep => ({ kind: "wire", a, b, why })),
    { kind: "run" },
  ];
}

/** The bench for lesson n: the earlier lessons all done, this lesson's big parts out, its work so far. */
export function lessonCircuit(lessons: readonly RobotLesson[], n: number, work: LessonWork): Circuit {
  const before = robotAfter(lessons, n - 1);
  const lesson = lessons.find((l) => l.n === n);
  const own = (lesson?.parts ?? []).filter((p) => !p.plug || work.plugged.includes(p.id));
  const c = new Circuit([...before.parts, ...own]);
  for (const [a, b] of [...before.wires, ...work.wires]) c.connect(a, b);
  return c;
}

/** The wires that came with earlier lessons: they stay put. */
export function fixedWires(lessons: readonly RobotLesson[], n: number): Set<string> {
  return new Set(robotAfter(lessons, n - 1).wires.map(([a, b]) => wireKey(a, b)));
}

export function wireKey(a: PinRef, b: PinRef): string {
  return [a, b].sort().join("|");
}

/** A breadboard hole stands for its whole strip (column half or rail): any hole of it will do. */
function spot(circuit: Circuit, r: PinRef): string {
  const [inst, pin] = splitRef(r);
  const part = circuit.partList.find((p) => p.id === inst);
  if (!part || !part.partId.startsWith("breadboard")) return r;
  const def = getPart(part.partId).pins.find((p) => p.id === pin);
  return def?.internal ? `${inst}:${def.internal}` : r;
}

/** A wire step is done when a jumper joins the same two spots (either way round). */
export function wireDone(circuit: Circuit, a: PinRef, b: PinRef): boolean {
  const want = [spot(circuit, a), spot(circuit, b)].sort().join("|");
  return circuit.wires.some((w) => [spot(circuit, w.a), spot(circuit, w.b)].sort().join("|") === want);
}

export function stepDone(step: AssemblyStep, circuit: Circuit, work: LessonWork): boolean {
  if (step.kind === "plug") return work.plugged.includes(step.part.id);
  if (step.kind === "wire") return wireDone(circuit, step.a, step.b);
  return false;
}

/** A short name for a pin in a step: "Mega D33", "breadboard 2 hole D20", "breadboard 1 + rail". */
export function pinName(circuit: Circuit, r: PinRef): string {
  const [inst, pin] = splitRef(r);
  const part = circuit.partList.find((p) => p.id === inst);
  if (part?.partId.startsWith("breadboard")) {
    const board = inst === "bb1" ? "breadboard 1" : inst === "bb2" ? "breadboard 2" : circuit.nameOf(inst);
    const rail = pin.match(/^(T|B)(P|N)\d+$/);
    if (rail) return `${board} ${rail[1] === "T" ? "top" : "bottom"} ${rail[2] === "P" ? "+" : "−"} rail`;
    return `${board} hole ${pin}`;
  }
  return circuit.describe(ref(inst, pin));
}
