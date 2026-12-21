import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { benchFor, LESSON_WIRING, lessonParts, wireItForMe, wiringProgress } from "@icodejuniors/core/lib/course/wiring";

const COURSE = join(import.meta.dirname, "..", "content", "course");

describe("lesson wiring", () => {
  it("has an entry for every lesson in content/course", () => {
    const lessons = readdirSync(COURSE)
      .filter((f) => /^lesson\d+.*\.md$/.test(f))
      .map((f) => f.replace(/\.md$/, ""));
    expect(Object.keys(LESSON_WIRING).sort()).toEqual(lessons.sort());
  });

  for (const lesson of Object.keys(LESSON_WIRING)) {
    it(`${lesson}: "Wire it for me" gives a complete wiring with no problems`, () => {
      const c = benchFor(lesson);
      wireItForMe(c, lesson);
      expect(wiringProgress(c, lesson).complete).toBe(true);
      expect(c.check()).toEqual([]);
      const used = c.wires.flatMap((w) => [w.a, w.b]);
      expect(new Set(used).size, "one wire per pin").toBe(used.length);
    });

    it(`${lesson}: every Uno pin it needs appears in the lesson's Wiring section`, () => {
      const md = readFileSync(join(COURSE, lesson + ".md"), "utf8").replace(/\r\n/g, "\n");
      const wiring = md.split("## 🔌 Wiring")[1]?.split("\n## ")[0] ?? "";
      for (const c of LESSON_WIRING[lesson]) {
        const pin = c.a.split(":")[1];
        expect(wiring, `${lesson} mentions ${pin}`).toContain(pin);
      }
    });
  }

  it("counts progress as wires are added", () => {
    const c = benchFor("lesson01_blink");
    expect(lessonParts("lesson01_blink")).toEqual(["uno", "led"]);
    expect(lessonParts("lesson03_buttons")).toEqual(["uno", "breadboard", "led", "button"]);
    expect(wiringProgress(c, "lesson01_blink").missing).toHaveLength(2);
    c.connect("uno:D13", "led:SIG");
    c.connect("uno:GND2", "led:GND"); // any GND pin counts
    expect(wiringProgress(c, "lesson01_blink").complete).toBe(true);
  });

  it("shares 5V and GND through the breadboard rails", () => {
    const c = benchFor("lesson11_radar");
    wireItForMe(c, "lesson11_radar");
    const toUno5V = c.wires.filter((w) => w.a === "uno:5V" || w.b === "uno:5V");
    expect(toUno5V).toHaveLength(1);
    expect(toUno5V[0].b).toMatch(/^breadboard:BP/);
  });
});
