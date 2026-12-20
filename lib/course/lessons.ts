// Reads the course from content/ at build time (server only).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { sections, type Section } from "./markdown";

export interface LessonInfo {
  id: string; // e.g. "lesson01_blink"
  number: number;
  title: string; // e.g. "Blink"
  goal: string;
  code: string; // the sketch
  /** The lesson's ## sections as HTML, in order (goal, wiring, ideas, …). */
  sections: Section[];
}

const ROOT = join(process.cwd(), "content");

export function loadLessons(): LessonInfo[] {
  return readdirSync(join(ROOT, "course"))
    .filter((f) => /^lesson\d+_.*\.md$/.test(f))
    .sort()
    .map((f) => {
      const id = f.replace(/\.md$/, "");
      const md = readFileSync(join(ROOT, "course", f), "utf8").replace(/\r\n/g, "\n");
      const head = md.match(/^# Lesson (\d+) · (.+?)\s*\S*$/m);
      const goal = (md.split("## 🎯 Goal\n")[1]?.split("\n\n")[0]?.trim() ?? "").replace(/\*\*|`/g, ""); // plain text for the panel
      const code = readFileSync(join(ROOT, "sketches", id, id + ".ino"), "utf8").replace(/\r\n/g, "\n");
      return { id, number: Number(head?.[1] ?? 0), title: head?.[2] ?? id, goal, code, sections: sections(md) };
    });
}
