import { describe, expect, it } from "vitest";
import { compareVersions, parseVersion } from "@icodejuniors/core/lib/assembly/versions";
import { loadAssemblyVersions } from "../lib/content";

describe("assembly versions", () => {
  it("sorts versions by number, not by text", () => {
    expect(["0.10.0", "0.2.0", "0.9.1", "1.0.0"].sort(compareVersions)).toEqual(["0.2.0", "0.9.1", "0.10.0", "1.0.0"]);
  });

  it("reads the title and drops it from the body", () => {
    const v = parseVersion("0.2.0", "# Assembly 0.2.0 · PCB robot\n\nIntro **text**.\n");
    expect(v.title).toBe("PCB robot");
    expect(v.html).toContain("<strong>text</strong>");
    expect(v.html).not.toContain("PCB robot");
  });

  it("refuses a README whose title names another version", () => {
    expect(() => parseVersion("0.2.0", "# Assembly 0.1.0 · Breadboard robot\n")).toThrow(/title says 0.1.0/);
  });

  it("finds 0.1.0 in content/assembly", () => {
    const versions = loadAssemblyVersions();
    expect(versions[0]?.version).toBe("0.1.0");
    expect(versions[0]?.html).toContain("mega_battery");
    expect(versions[0]?.html).toContain("<h2>Lessons</h2>");
    expect(versions[0]?.html).not.toContain("## ");
  });
});
