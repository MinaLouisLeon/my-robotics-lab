// A running robot (plan W10 step A4): the wired circuit, its devices, a core per board, and the
// sketches a lesson's Run starts on them. The bench's runner and the tests both start here.
import { Circuit, type PartInstance, type PinRef } from "../sim/circuit";
import { Simulation, UNO_PROFILE } from "../sim/runtime";
import { behaviourFor } from "../course/behaviours";
import { ROBOT_BOARDS } from "./boards";
import { createRobotDevices } from "./devices";
import { makeLibraries } from "./libraries";
import { SKETCHES_010, type RobotSketch } from "./sketches/v010";

/** One sketch on one board: what a lesson's Run starts. */
export interface SketchOnBoard {
  /** The board's part id on the bench ("mega", "uno", "esp32"). */
  board: string;
  /** The sketch's folder name in the robot project's tests ("mega_motors"). */
  sketch: string;
  /**
   * Starts this long after Run (ms). Opening a board's Serial Monitor restarts it, so the board you
   * watch starts last: the others are already running, as they are on the real robot.
   */
  startAfter?: number;
}

/** The ported sketches of each assembly version. */
export const ROBOT_SKETCHES: Record<string, Record<string, RobotSketch>> = {
  "0.1.0": SKETCHES_010,
};

export function robotCircuit(parts: readonly PartInstance[], wires: readonly [PinRef, PinRef][]): Circuit {
  const c = new Circuit(parts);
  for (const [a, b] of wires) c.connect(a, b);
  return c;
}

export function robotSimulation(circuit: Circuit): Simulation {
  return new Simulation(circuit, createRobotDevices(circuit), { boards: ROBOT_BOARDS });
}

/** Free build (plan W11, B5): any of the boards, the course's Uno among them; every part's device. */
export function freeSimulation(circuit: Circuit): Simulation {
  return new Simulation(circuit, createRobotDevices(circuit), { boards: [UNO_PROFILE, ...ROBOT_BOARDS] });
}

/** A course lesson's sketch, as a free-build run names it: "lesson:lesson01_blink". */
export const LESSON_SKETCH = "lesson:";

/** Start each sketch on its board (boards with no sketch stay off). Throws on a sketch that is not ported. */
export function startSketches(sim: Simulation, version: string, runs: readonly SketchOnBoard[]): void {
  sim.reset();
  for (const r of runs) {
    if (r.sketch.startsWith(LESSON_SKETCH)) {
      const id = r.sketch.slice(LESSON_SKETCH.length);
      if (!behaviourFor(id)) throw new Error(`Sketch "${id}" is not in the simulator yet`);
      sim.startOn(r.board, () => behaviourFor(id)!);
      if (r.startAfter) sim.delayStart(r.board, r.startAfter);
      continue;
    }
    const sketch = ROBOT_SKETCHES[version]?.[r.sketch];
    if (!sketch) throw new Error(`Sketch "${r.sketch}" is not in the simulator yet`);
    sim.startOn(r.board, () => sketch(makeLibraries(sim, r.board)));
    if (r.startAfter) sim.delayStart(r.board, r.startAfter);
  }
}

/** Free build: the robot test sketches a board can run (by its part id), in the robot project's order. */
export function robotSketchesFor(boardPartId: string, version = "0.1.0"): string[] {
  const all = Object.keys(ROBOT_SKETCHES[version] ?? {});
  if (boardPartId === "mega") return all.filter((n) => n.startsWith("mega_") || n.endsWith("_mega"));
  if (boardPartId === "uno" || boardPartId === "uno-screen") return all.filter((n) => n.startsWith("uno_") || n.endsWith("_uno"));
  if (boardPartId === "esp32") return all.filter((n) => n.startsWith("esp_") || n.endsWith("_esp"));
  return [];
}
