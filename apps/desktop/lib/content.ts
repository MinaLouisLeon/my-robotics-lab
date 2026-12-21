// The Uno lessons, read at build time (server only) from the web app's content folder: the free build runs
// their sketches. Until step H2 of advanced-plan.md, the lessons live in apps/web/content.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseCourseLesson, type LessonInfo } from "@icodejuniors/core/lib/course/lessons";

const CONTENT = join(process.cwd(), "..", "web", "content");

export function loadLessons(root = CONTENT): LessonInfo[] {
  return readdirSync(join(root, "course"))
    .filter((f) => /^lesson\d+_.*\.md$/.test(f))
    .sort()
    .map((f) => {
      const id = f.replace(/\.md$/, "");
      const md = readFileSync(join(root, "course", f), "utf8");
      return parseCourseLesson(id, md, readFileSync(join(root, "sketches", id, id + ".ino"), "utf8"));
    });
}
