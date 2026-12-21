import { describe, expect, it } from "vitest";
import { SerialLog } from "../serialLog";

describe("serial log", () => {
  it("splits lines and keeps the time each one started", () => {
    const log = new SerialLog();
    log.add("uno", "D13 HIGH", 0);
    log.add("uno", " - LED on\nD13 LOW", 100);
    log.add("uno", " - LED off\n", 500);
    expect(log.snapshot().map((l) => [l.t, l.text, l.open])).toEqual([
      [0, "D13 HIGH - LED on", false],
      [100, "D13 LOW - LED off", false],
    ]);
  });

  it("keeps each board's half-printed line apart, and clears one board", () => {
    const log = new SerialLog();
    log.add("mega", "ab", 0);
    log.add("esp32", "x\n", 10);
    log.add("mega", "c\n", 20);
    expect(log.snapshot().map((l) => `${l.board}:${l.text}`)).toEqual(["mega:abc", "esp32:x"]);
    log.clear("mega");
    expect(log.snapshot().map((l) => l.board)).toEqual(["esp32"]);
  });
});
