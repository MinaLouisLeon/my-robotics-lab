// An assembly lesson, parsed from content/assembly/<version>/lessonNN_<id>.md (the app reads the files: apps/web/lib/content.ts).
// A lesson names its test sketch with a marker line, <!-- sketch:mega_battery -->, and the code shown is read from
// the copy in content/assembly/<version>/sketches/ (made by tools/sync-robot.mjs): it cannot drift from the robot
// project. The wiring steps are not in the text: they come from the lesson's data (lib/assembly/robot010.ts).
import { sections, type Section } from "../course/markdown";

export interface AssemblyLesson {
  id: string; // "lesson03_buttons"
  n: number;
  title: string;
  /** The lesson's ## sections as HTML, in order (goal, parts, ideas, steps, try, …). */
  sections: Section[];
  /** The test sketches it shows, by name, with their code. */
  sketches: { name: string; code: string }[];
}

const MARKER = /^<!-- sketch:(\S+) -->$/gm;

export function parseLesson(id: string, md: string, sketchCode: (name: string) => string): AssemblyLesson {
  const text = md.replace(/\r\n/g, "\n");
  const head = text.match(/^# Lesson (\d+) · (.+?)\s*$/m);
  if (!head) throw new Error(`${id}.md: first line must be "# Lesson <n> · <title>"`);
  const sketches: { name: string; code: string }[] = [];
  const filled = text.replace(MARKER, (_, name: string) => {
    const code = sketchCode(name);
    sketches.push({ name, code });
    return "```cpp\n" + code.trimEnd() + "\n```";
  });
  const title = head[2].replace(/\s*\p{Extended_Pictographic}[\p{Extended_Pictographic}\u{FE0F}\u{200D}]*$/u, ""); // the emoji is decoration
  return { id, n: Number(head[1]), title, sections: sections(filled), sketches };
}
