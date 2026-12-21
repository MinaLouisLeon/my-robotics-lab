import { describe, expect, it } from "vitest";
import { footprintIssues } from "../footprint";
import { ROBOT_010_HOME } from "../robotLayout";
import { ROBOT_010_LESSONS, robotAfter } from "../../assembly/robot010";
import type { PartInstance } from "../../sim/circuit";
import "../../sim/robotParts";

const at = (id: string) => ROBOT_010_HOME[id] ?? { x: 0, z: 0, rot: 0 };
const boards: PartInstance[] = [{ id: "bb1", partId: "breadboard830" }];

describe("footprint check", () => {
  it("finds nothing wrong on the robot after any lesson", () => {
    for (const l of ROBOT_010_LESSONS) {
      const r = robotAfter(ROBOT_010_LESSONS, l.n);
      expect(footprintIssues(r.parts, r.wires, at), `after lesson ${l.n}`).toEqual([]);
    }
  });

  it("finds two resistors lying on each other", () => {
    const parts: PartInstance[] = [
      ...boards,
      { id: "ra", partId: "r10k", plug: { board: "bb1", holes: { "1": "TP45", "2": "A55" } } },
      { id: "rb", partId: "r4k7", plug: { board: "bb1", holes: { "1": "C55", "2": "TN45" } } },
    ];
    expect(footprintIssues(parts, [], at)).toContainEqual({ kind: "overlap", parts: ["ra", "rb"] });
  });

  it("finds a wire end under a module and a hole used twice", () => {
    const parts: PartInstance[] = [
      ...boards,
      {
        id: "drv",
        partId: "mx1508",
        plug: { board: "bb1", holes: { MA1: "C35", MA2: "C36", MB1: "C37", MB2: "C38", IN1: "G35", IN2: "G36", IN3: "G37", IN4: "G38" } },
      },
    ];
    // B: under the board (it reaches past row C); A: free
    const issues = footprintIssues(parts, [["bb1:TP7", "bb1:B37"], ["bb1:TN7", "bb1:A35"], ["bb1:TN8", "bb1:A35"]], at);
    expect(issues).toContainEqual({ kind: "under", part: "drv", hole: "bb1:B37" });
    expect(issues).not.toContainEqual(expect.objectContaining({ kind: "under", hole: "bb1:A35" }));
    expect(issues).toContainEqual(expect.objectContaining({ kind: "shared", hole: "bb1:A35" }));
  });
});
