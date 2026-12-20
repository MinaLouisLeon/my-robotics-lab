// A running robot (plan W10 step A4): the wired circuit, its devices, a core per board, and the
// sketches a lesson's Run starts on them. The bench's runner and the tests both start here.
import { Circuit, type PartInstance, type PinRef } from "../sim/circuit";
import { Simulation } from "../sim/runtime";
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

/** Start each sketch on its board (boards with no sketch stay off). Throws on a sketch that is not ported. */
export function startSketches(sim: Simulation, version: string, runs: readonly SketchOnBoard[]): void {
  sim.reset();
  for (const r of runs) {
    const sketch = ROBOT_SKETCHES[version]?.[r.sketch];
    if (!sketch) throw new Error(`Sketch "${r.sketch}" is not in the simulator yet`);
    sim.startOn(r.board, () => sketch(makeLibraries(sim, r.board)));
    if (r.startAfter) sim.delayStart(r.board, r.startAfter);
  }
}
