import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadAssemblyLessons } from "../lib/content";
import { ROBOT_010_LESSONS } from "@icodejuniors/core/lib/assembly/robot010";
import { ROBOT_SKETCHES } from "@icodejuniors/core/lib/assembly/robotSim";

const lessons = loadAssemblyLessons("0.1.0");
const SRC = join(process.cwd(), "..", "..", "..", "icode-kids", "iCodeJuniorsV1", "v0.1.0", "tests");

describe("the 0.1.0 lesson texts", () => {
  it("are numbered and titled like the robot's lesson data", () => {
    expect(lessons.length).toBeGreaterThanOrEqual(4);
    for (const t of lessons) {
      const data = ROBOT_010_LESSONS.find((l) => l.n === t.n)!;
      expect(t.id).toBe(data.id);
      expect(t.title).toBe(data.title);
    }
  });

  it("show exactly the sketches their Run starts, and every one of them is in the simulator", () => {
    for (const t of lessons) {
      const data = ROBOT_010_LESSONS.find((l) => l.n === t.n)!;
      expect(t.sketches.map((s) => s.name).sort(), t.id).toEqual(data.runs.map((r) => r.sketch).sort());
      for (const r of data.runs) expect(ROBOT_SKETCHES["0.1.0"][r.sketch], r.sketch).toBeDefined();
    }
  });

  it("have a goal and a Try it section", () => {
    for (const t of lessons) {
      const keys = t.sections.map((s) => s.key);
      expect(keys, t.id).toContain("goal");
      expect(keys, t.id).toContain("try");
    }
  });

  it.skipIf(!existsSync(SRC))("show the robot project's sketches unchanged (run npm run sync:robot if not)", () => {
    for (const t of lessons) {
      for (const s of t.sketches) {
        const source = readFileSync(join(SRC, s.name, s.name + ".ino"), "utf8").replace(/\r\n/g, "\n");
        expect(s.code, s.name).toBe(source);
      }
    }
  });
});
