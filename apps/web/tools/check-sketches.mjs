// Compiles every sketch in content/sketches for the Arduino Uno and checks that
// each lesson's code block (<!-- sketch:NAME --> … <!-- /sketch -->) matches its .ino file.
// Then the assembly guide: every robot sketch in content/assembly/<version>/sketches compiles for its own board
// (Mega, Uno or ESP32-S3), every <!-- sketch:NAME --> in its lessons names one of them, every one is shown, and
// each copy is the same as the robot project's file (npm run sync:robot copies them).
// Usage: node tools/check-sketches.mjs [--course | --assembly]   (ARDUINO_CLI overrides the arduino-cli path,
// ROBOT_SRC the robot project's tests folder)
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SKETCHES = join(ROOT, "content", "sketches");
const COURSE = join(ROOT, "content", "course");
const CLI = process.env.ARDUINO_CLI ?? "C:/Program Files/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe";
const only = process.argv[2];
let failed = 0;
const fail = (msg) => { failed++; console.error("✗ " + msg); };
// only warnings in the sketch itself (the Arduino core has a few of its own, not ours to fix)
const ownWarnings = (out, name) => out.split(/\r?\n/).filter((l) => l.includes(name + ".ino:") && /warning:/.test(l));
const norm = (s) => s.replace(/\r\n/g, "\n").trim();

// 1. compile every sketch: no errors, no warnings
if (only !== "--assembly") for (const name of readdirSync(SKETCHES)) {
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
if (only !== "--assembly") for (const file of readdirSync(COURSE).filter((f) => /^lesson\d+.*\.md$/.test(f))) {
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

// 3. the assembly guide
const ASSEMBLY = join(ROOT, "content", "assembly");
const BOARD = {
  mega: "arduino:avr:mega:cpu=atmega2560",
  uno: "arduino:avr:uno",
  esp: "esp32:esp32:esp32s3:CDCOnBoot=cdc,FlashSize=8M,PartitionScheme=default_8MB,PSRAM=opi",
};
const boardOf = (name) =>
  /^(mega_|link_brain_mega|link_screen_mega)/.test(name) ? "mega" : /^(uno_|link_screen_uno)/.test(name) ? "uno" : /^(esp_|link_brain_esp)/.test(name) ? "esp" : null;
const ROBOT_SRC = process.env.ROBOT_SRC ?? join(ROOT, "..", "..", "..", "icode-kids", "iCodeJuniorsV1", "v0.1.0", "tests");
if (only !== "--course" && existsSync(ASSEMBLY)) {
  for (const version of readdirSync(ASSEMBLY).filter((v) => /^\d+\.\d+\.\d+$/.test(v))) {
    const dir = join(ASSEMBLY, version, "sketches");
    const names = existsSync(dir) ? readdirSync(dir) : [];
    for (const name of names) {
      const ino = join(dir, name, name + ".ino");
      const board = boardOf(name);
      if (!existsSync(ino)) { fail(`${version}/${name}: missing ${name}.ino`); continue; }
      if (!board) { fail(`${version}/${name}: which board? (name must start mega_, uno_, esp_ or link_…)`); continue; }
      const r = spawnSync(CLI, ["compile", "-b", BOARD[board], "--warnings", "all", join(dir, name)], { encoding: "utf8" });
      const out = (r.stdout ?? "") + (r.stderr ?? "");
      if (r.error) fail(`${version}/${name}: cannot run arduino-cli (${r.error.message})`);
      else if (r.status !== 0) fail(`${version}/${name}: does not compile for the ${board}\n${out.split(/\r?\n/).filter((l) => /error/.test(l)).slice(0, 8).join("\n")}`);
      else if (ownWarnings(out, name).length) fail(`${version}/${name}: compiler warnings\n${ownWarnings(out, name).join("\n")}`);
      else console.log(`✓ ${version}/${name} compiles for the ${board}`);
      const src = join(ROBOT_SRC, name, name + ".ino");
      if (version === "0.1.0" && existsSync(ROBOT_SRC)) {
        if (!existsSync(src)) fail(`${version}/${name}: not in the robot project any more`);
        else if (norm(readFileSync(src, "utf8")) !== norm(readFileSync(ino, "utf8"))) fail(`${version}/${name}: differs from the robot project (npm run sync:robot)`);
      }
    }
    const shown = new Set();
    for (const file of readdirSync(join(ASSEMBLY, version)).filter((f) => /^lesson\d+.*\.md$/.test(f))) {
      const md = readFileSync(join(ASSEMBLY, version, file), "utf8");
      for (const [, name] of md.matchAll(/<!-- sketch:(\S+) -->/g)) {
        if (!names.includes(name)) fail(`${version}/${file}: sketch ${name} is not in sketches/`);
        else { shown.add(name); console.log(`✓ ${version}/${file} shows ${name}.ino`); }
      }
    }
    for (const name of names) if (!shown.has(name)) fail(`${version}/${name}: no lesson shows it`);
  }
}

if (failed) { console.error(`\n${failed} problem(s)`); process.exit(1); }
console.log("\nAll sketches compile and all lessons match.");
