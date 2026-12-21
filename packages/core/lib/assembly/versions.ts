// The assembly guide's versions, parsed from content/assembly/<version>/README.md (the app reads the files: apps/web/lib/content.ts).
// Each version folder has a README.md: "# Assembly <version> · <title>", an intro, then ## sections.
import { inline, markdown, sections } from "../course/markdown";
import type { AssemblyLesson } from "./lessons";

export interface AssemblyVersion {
  version: string; // e.g. "0.1.0"
  title: string; // e.g. "Breadboard robot"
  /** The README below its # title, as HTML. */
  html: string;
  /** Its lessons, in order (empty until written). */
  lessons: AssemblyLesson[];
}

/** "0.10.0" sorts after "0.9.0". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export function parseVersion(version: string, md: string): AssemblyVersion {
  const text = md.replace(/\r\n/g, "\n");
  const head = text.match(/^# Assembly (\S+) · (.+?)\s*$/m);
  if (!head) throw new Error(`content/assembly/${version}/README.md: first line must be "# Assembly ${version} · <title>"`);
  if (head[1] !== version) throw new Error(`content/assembly/${version}/README.md: title says ${head[1]}`);
  const body = text.slice(text.indexOf(head[0]) + head[0].length);
  // the course's converter leaves "## " headings to the lesson panel: here each section gets its own <h2>
  const cut = body.search(/^## /m);
  const intro = markdown(cut < 0 ? body : body.slice(0, cut));
  const rest = cut < 0 ? [] : sections(body.slice(cut));
  const html = intro + rest.map((sec) => `<h2>${inline(sec.title)}</h2>${sec.html}`).join("");
  return { version, title: head[2], html, lessons: [] };
}
