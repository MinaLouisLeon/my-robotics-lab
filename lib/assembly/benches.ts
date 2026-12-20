// The robot each assembly version builds: its parts, wires and where the parts start on the bench.
// One entry per version folder in content/assembly/ (a PCB version gets its own parts here).
import type { PartInstance, PinRef } from "../sim/circuit";
import type { Placement } from "../bench/layout";
import { ROBOT_010_HOME } from "../bench/robotLayout";
import { ROBOT_010_LESSONS, ROBOT_010_PARTS, ROBOT_010_WIRES, type RobotLesson } from "./robot010";

export interface RobotBuild {
  parts: PartInstance[];
  wires: [PinRef, PinRef][];
  home: Record<string, Placement>;
  /** The same robot, lesson by lesson. */
  lessons: RobotLesson[];
}

export const ROBOT_BUILDS: Record<string, RobotBuild> = {
  "0.1.0": { parts: ROBOT_010_PARTS, wires: ROBOT_010_WIRES, home: ROBOT_010_HOME, lessons: ROBOT_010_LESSONS },
};
