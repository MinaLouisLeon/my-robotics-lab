// Reads this site's lessons from content/ at build time (server only). The parsing is in the core.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseCourseLesson, type LessonInfo } from "@icodejuniors/core/lib/course/lessons";
import { parseLesson, type AssemblyLesson } from "@icodejuniors/core/lib/assembly/lessons";
import { compareVersions, parseVersion, type AssemblyVersion } from "@icodejuniors/core/lib/assembly/versions";

const CONTENT = join(process.cwd(), "content");
const ASSEMBLY = join(CONTENT, "assembly");

/** The course: content/course/lessonNN_<id>.md, each with content/sketches/<id>/<id>.ino. */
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

/** An assembly version's lessons. The code shown is read from content/assembly/<version>/sketches/ (made by tools/sync-robot.mjs). */
export function loadAssemblyLessons(version: string, root = ASSEMBLY): AssemblyLesson[] {
  const dir = join(root, version);
  if (!existsSync(dir)) return [];
  const code = (name: string) => {
    const file = join(dir, "sketches", name, name + ".ino");
    if (!existsSync(file)) throw new Error(`content/assembly/${version}: sketch ${name} is missing (run npm run sync:robot)`);
    return readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  };
  return readdirSync(dir)
    .filter((f) => /^lesson\d+_.*\.md$/.test(f))
    .sort()
    .map((f) => parseLesson(f.replace(/\.md$/, ""), readFileSync(join(dir, f), "utf8"), code));
}

/** Every assembly version, oldest first. */
export function loadAssemblyVersions(root = ASSEMBLY): AssemblyVersion[] {
  return readdirSync(root)
    .filter((d) => /^\d+\.\d+\.\d+$/.test(d) && existsSync(join(root, d, "README.md")))
    .sort(compareVersions)
    .map((d) => ({ ...parseVersion(d, readFileSync(join(root, d, "README.md"), "utf8")), lessons: loadAssemblyLessons(d, root) }));
}
