// A course lesson, parsed from its markdown file and its sketch. The app reads the files (apps/web/lib/content.ts).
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

/** One lesson from content/course/<id>.md and the code of its sketch. */
export function parseCourseLesson(id: string, source: string, sketch: string): LessonInfo {
  const md = source.replace(/\r\n/g, "\n");
  const head = md.match(/^# Lesson (\d+) · (.+?)\s*\S*$/m);
  const goal = (md.split("## 🎯 Goal\n")[1]?.split("\n\n")[0]?.trim() ?? "").replace(/\*\*|`/g, ""); // plain text for the panel
  const code = sketch.replace(/\r\n/g, "\n");
  return { id, number: Number(head?.[1] ?? 0), title: head?.[2] ?? id, goal, code, sections: sections(md) };
}
