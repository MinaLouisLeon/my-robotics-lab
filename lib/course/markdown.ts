// A small Markdown → HTML converter for the course's own lesson files (trusted content,
// read at build time). It covers what the lessons use, nothing more: paragraphs, **bold**,
// `code`, tables, - and 1. lists, ``` code blocks; <!-- comments --> are dropped.
// Everything else is escaped, so a stray < in a lesson never becomes HTML.

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** **bold** and `code` inside a line. Code spans are taken out first, so ** inside code stays literal. */
export function inline(text: string): string {
  const parts = text.split(/(`[^`]+`)/);
  return parts
    .map((p) =>
      p.startsWith("`") && p.endsWith("`") && p.length > 1
        ? `<code>${escape(p.slice(1, -1))}</code>`
        : escape(p)
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            // *italic*: a word right after the opening star and before the closing one (2 * 3 stays as it is)
            .replace(/(^|[^*\w])\*([^*\s](?:[^*]*?[^*\s])?)\*(?![*\w])/g, "$1<em>$2</em>"),
    )
    .join("");
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

export function markdown(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // fenced code
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++; // closing fence
      out.push(`<pre><code${fence[1] ? ` class="lang-${fence[1]}"` : ""}>${escape(body.join("\n"))}</code></pre>`);
      continue;
    }
    // table: a header row, then |---|
    if (line.trim().startsWith("|") && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] ?? "")}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }
    // lists
    const bullet = /^\s*[-*] /;
    const numbered = /^\s*\d+\. /;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const marker = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i])) {
        let item = lines[i++].replace(marker, "");
        // a wrapped item continues on indented lines
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !marker.test(lines[i])) item += " " + lines[i++].trim();
        items.push(`<li>${inline(item)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    // heading inside a section (### …)
    const h = line.match(/^(#{3,6}) (.+)/);
    if (h) {
      out.push(`<h4>${inline(h[2])}</h4>`);
      i++;
      continue;
    }
    // paragraph: until a blank line or the start of another block
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^```|^\s*\||^\s*[-*] |^\s*\d+\. |^#{3,6} /.test(lines[i])) para.push(lines[i++].trim());
    if (para.length === 0) {
      out.push(`<p>${inline(lines[i++].trim())}</p>`); // a line no block took (e.g. a lone |)
      continue;
    }
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

export interface Section {
  /** A stable key from the heading: goal, wiring, ideas, plan, steps, try, error, challenges, learned. */
  key: string;
  /** The heading as written, without its emoji. */
  title: string;
  html: string;
}

const KEYS: [RegExp, string][] = [
  [/goal/i, "goal"],
  [/wiring/i, "wiring"],
  [/new ideas/i, "ideas"],
  [/plan first/i, "plan"],
  [/step by step/i, "steps"],
  [/try it/i, "try"],
  [/read the error/i, "error"],
  [/challenges/i, "challenges"],
  [/what you learned/i, "learned"],
];

/** A lesson's ## sections, in order, each as HTML. */
export function sections(md: string): Section[] {
  const parts = md.replace(/\r\n/g, "\n").split(/^## /m).slice(1);
  return parts.map((part) => {
    const nl = part.indexOf("\n");
    const heading = (nl < 0 ? part : part.slice(0, nl)).trim();
    const title = heading.replace(/^[^\p{L}\p{N}]+/u, "").trim();
    const key = KEYS.find(([re]) => re.test(title))?.[1] ?? title.toLowerCase().replace(/\W+/g, "-");
    return { key, title, html: markdown(nl < 0 ? "" : part.slice(nl + 1)) };
  });
}
