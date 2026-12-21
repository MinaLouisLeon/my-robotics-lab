import { describe, expect, it } from "vitest";
import { inline, markdown, sections } from "@icodejuniors/core/lib/course/markdown";
import { buildSteps, firstOpen, stepDone, type StepFacts } from "@icodejuniors/core/lib/course/steps";
import { loadLessons } from "../lib/content";
import { benchFor, LESSON_WIRING, planWires, wireConnection, wiringProgress } from "@icodejuniors/core/lib/course/wiring";

describe("markdown", () => {
  it("renders bold and code, and escapes everything else", () => {
    expect(inline("**D13** and `a < b`")).toBe("<strong>D13</strong> and <code>a &lt; b</code>");
    expect(inline("`**not bold**`")).toBe("<code>**not bold**</code>");
    expect(inline("<script>")).toBe("&lt;script&gt;");
  });

  it("renders tables, lists, code blocks and paragraphs; drops comments", () => {
    const html = markdown(
      [
        "| A | B |",
        "|---|---|",
        "| **x** | `y` |",
        "",
        "- one",
        "- two",
        "",
        "1. first",
        "2. second",
        "",
        "<!-- sketch:x -->",
        "```cpp",
        "if (a < b) {}",
        "```",
        "Some text",
        "on two lines.",
      ].join("\n"),
    );
    expect(html).toContain("<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><strong>x</strong></td><td><code>y</code></td></tr></tbody></table>");
    expect(html).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(html).toContain("<ol><li>first</li><li>second</li></ol>");
    expect(html).toContain('<pre><code class="lang-cpp">if (a &lt; b) {}</code></pre>');
    expect(html).toContain("<p>Some text on two lines.</p>");
    expect(html).not.toContain("sketch:x");
  });

  it("splits a lesson into keyed sections", () => {
    const s = sections("# Lesson 1 · Blink\n\n## 🎯 Goal\nMake it **blink**.\n\n## 🔌 Wiring\n| a | b |\n|---|---|\n| 1 | 2 |\n");
    expect(s.map((x) => x.key)).toEqual(["goal", "wiring"]);
    expect(s[0]).toEqual({ key: "goal", title: "Goal", html: "<p>Make it <strong>blink</strong>.</p>" });
  });
});

describe("lesson steps from the real course", () => {
  const lessons = loadLessons();
  const name = (r: string) => r;

  it("every lesson walks Goal → wiring → wires → code → Run → … → What you learned", () => {
    expect(lessons).toHaveLength(11);
    for (const l of lessons) {
      const steps = buildSteps(l.sections, LESSON_WIRING[l.id], name);
      const keys = steps.map((s) => s.key);
      expect(keys[0], l.id).toBe("goal");
      expect(keys.at(-1), l.id).toBe("learned");
      expect(keys.filter((k) => k.startsWith("wire-"))).toHaveLength(LESSON_WIRING[l.id].length);
      expect(keys.indexOf("steps"), l.id).toBeLessThan(keys.indexOf("run"));
      expect(keys.indexOf("run"), l.id).toBeLessThan(keys.indexOf("challenges"));
      for (const s of steps) if (s.kind !== "wire") expect(s.html.length, `${l.id} ${s.key}`).toBeGreaterThan(0);
      // nothing in a lesson file is left as raw markdown
      for (const s of steps) if (s.kind !== "wire") expect(s.html, `${l.id} ${s.key}`).not.toMatch(/\*\*|^\|/m);
    }
  });

  it("lesson 11 keeps its Plan first section, before the code", () => {
    const l = lessons.find((x) => x.id === "lesson11_radar")!;
    const keys = buildSteps(l.sections, LESSON_WIRING[l.id], name).map((s) => s.key);
    expect(keys.indexOf("plan")).toBeGreaterThan(-1);
    expect(keys.indexOf("plan")).toBeLessThan(keys.indexOf("steps"));
  });

  it("wire steps tick off from the bench; the first open step follows", () => {
    const l = lessons.find((x) => x.id === "lesson01_blink")!;
    const steps = buildSteps(l.sections, LESSON_WIRING[l.id], name);
    const c = benchFor(l.id);
    const facts = (): StepFacts => ({
      wired: (x) => wiringProgress(c, l.id).done.includes(x),
      ran: false,
      seen: new Set(["goal", "wiring"]),
    });
    expect(steps[firstOpen(steps, facts())].key).toBe("wire-0");
    wireConnection(c, LESSON_WIRING[l.id][0]);
    expect(stepDone(steps[2], facts())).toBe(true);
    expect(steps[firstOpen(steps, facts())].key).toBe("wire-1");
  });
});

describe("planWires (Show me / Wire this one for me)", () => {
  it("plans a direct wire without touching the bench", () => {
    const c = benchFor("lesson01_blink");
    expect(planWires(c, LESSON_WIRING.lesson01_blink[0])).toEqual([["uno:D13", "led:SIG"]]);
    expect(c.wires).toHaveLength(0);
  });

  it("routes power through the breadboard rail: two wires first, then one", () => {
    const lesson = "lesson03_buttons";
    const c = benchFor(lesson);
    const vcc = LESSON_WIRING[lesson].find((x) => x.b === "button:VCC")!;
    const plan = planWires(c, vcc);
    expect(plan).toHaveLength(2);
    expect(plan[0][0]).toBe("uno:5V");
    expect(plan[0][1]).toMatch(/^breadboard:BP\d+$/);
    expect(plan[1][1]).toBe("button:VCC");
    wireConnection(c, vcc);
    expect(planWires(c, vcc)).toEqual([]);
    // the next part's power only needs a wire from the rail
    const gnd = LESSON_WIRING[lesson].filter((x) => x.a === "uno:GND");
    wireConnection(c, gnd[0]);
    const second = planWires(c, gnd[1]);
    expect(second).toHaveLength(1);
    expect(second[0][0]).toMatch(/^breadboard:BN\d+$/);
  });
});
