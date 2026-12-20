// Compiles every sketch in content/sketches for the Arduino Uno and checks that
// each lesson's code block (<!-- sketch:NAME --> … <!-- /sketch -->) matches its .ino file.
// Usage: node tools/check-sketches.mjs   (ARDUINO_CLI env var overrides the arduino-cli path)
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SKETCHES = join(ROOT, "content", "sketches");
const COURSE = join(ROOT, "content", "course");
const CLI = process.env.ARDUINO_CLI ?? "C:/Program Files/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe";
let failed = 0;
const fail = (msg) => { failed++; console.error("✗ " + msg); };
// only warnings in the sketch itself (the Arduino core has a few of its own, not ours to fix)
const ownWarnings = (out, name) => out.split(/\r?\n/).filter((l) => l.includes(name + ".ino:") && /warning:/.test(l));
const norm = (s) => s.replace(/\r\n/g, "\n").trim();

// 1. compile every sketch: no errors, no warnings
for (const name of readdirSync(SKETCHES)) {
  const ino = join(SKETCHES, name, name + ".ino");
  if (!existsSync(ino)) { fail(`${name}: missing ${name}.ino`); continue; }
  const r = spawnSync(CLI, ["compile", "--clean", "-b", "arduino:avr:uno", "--warnings", "all", join(SKETCHES, name)], { encoding: "utf8" });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  if (r.error) fail(`${name}: cannot run arduino-cli (${r.error.message})`);
  else if (r.status !== 0) fail(`${name}: does not compile\n${out}`);
  else if (ownWarnings(out, name).length) fail(`${name}: compiler warnings\n${ownWarnings(out, name).join("\n")}`);
  else console.log(`✓ ${name} compiles for the Uno`);
}

// 2. every code block in the lessons matches its sketch
for (const file of readdirSync(COURSE).filter((f) => /^lesson\d+.*\.md$/.test(f))) {
  const md = readFileSync(join(COURSE, file), "utf8");
  const blocks = [...md.matchAll(/<!-- sketch:(\S+) -->\s*```cpp\r?\n([\s\S]*?)```\s*<!-- \/sketch -->/g)];
  if (blocks.length === 0) fail(`${file}: no <!-- sketch:… --> block`);
  for (const [, name, code] of blocks) {
    const ino = join(SKETCHES, name, name + ".ino");
    if (!existsSync(ino)) fail(`${file}: sketch ${name} does not exist`);
    else if (norm(readFileSync(ino, "utf8")) !== norm(code)) fail(`${file}: code differs from ${name}.ino`);
    else console.log(`✓ ${file} matches ${name}.ino`);
  }
}

if (failed) { console.error(`\n${failed} problem(s)`); process.exit(1); }
console.log("\nAll sketches compile and all lessons match.");
