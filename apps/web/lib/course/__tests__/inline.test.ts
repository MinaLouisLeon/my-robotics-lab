import { describe, expect, it } from "vitest";
import { inline } from "../markdown";

describe("inline markdown", () => {
  it("makes **bold**, *italic* and `code`", () => {
    expect(inline("**Pass:** plays *Twinkle, Twinkle* now")).toBe("<strong>Pass:</strong> plays <em>Twinkle, Twinkle</em> now");
    expect(inline("**Body:** *File → Examples*")).toBe("<strong>Body:</strong> <em>File → Examples</em>");
    expect(inline("`a * b` and `*p`")).toBe("<code>a * b</code> and <code>*p</code>");
  });

  it("leaves a lone star alone", () => {
    expect(inline("2 * 3 * 4")).toBe("2 * 3 * 4");
    expect(inline("x*y")).toBe("x*y");
  });
});
