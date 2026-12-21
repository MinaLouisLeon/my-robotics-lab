import { describe, expect, it } from "vitest";
import { matchesSearch } from "../FreeBuild";

describe("free-build parts search", () => {
  const motor = {
    name: "TT motor",
    summary: "Yellow gear motor that turns a wheel.",
  };
  it("matches name or summary, case ignored", () => {
    expect(matchesSearch(motor, "tt")).toBe(true);
    expect(matchesSearch(motor, "WHEEL")).toBe(true);
    expect(matchesSearch(motor, "led")).toBe(false);
  });
  it("needs every word, and an empty search shows all", () => {
    expect(matchesSearch(motor, "gear wheel")).toBe(true);
    expect(matchesSearch(motor, "gear led")).toBe(false);
    expect(matchesSearch(motor, "  ")).toBe(true);
  });
});
