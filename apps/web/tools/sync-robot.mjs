// Copies the robot's test sketches from the robot project (the source) into this site, for the /assembly lessons.
// Source: ../icode-kids/iCodeJuniorsV1/v<version>/tests/<name>/<name>.ino   (ROBOT_SRC env var overrides the folder)
// Copy:   content/assembly/<version>/sketches/<name>/<name>.ino           (committed, so builds work without the source)
// Nothing is ever written to the robot project. When the source folder is missing (Vercel, a fresh clone) it
// says so and leaves the committed copies as they are.
// Usage: node tools/sync-robot.mjs [--check]   --check: only report copies that differ from the source (exit 1).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const VERSIONS = ["0.1.0"];
const check = process.argv.includes("--check");
const norm = (s) => s.replace(/\r\n/g, "\n");
let changed = 0;
let differ = 0;

for (const v of VERSIONS) {
  const src = join(process.env.ROBOT_SRC ?? join(ROOT, "..", "..", "..", "icode-kids", "iCodeJuniorsV1"), `v${v}`, "tests");
  const dest = join(ROOT, "content", "assembly", v, "sketches");
  if (!existsSync(src)) {
    console.log(`sync-robot: ${src} not found: keeping the committed copies for ${v}.`);
    continue;
  }
  for (const name of readdirSync(src)) {
    const ino = join(src, name, name + ".ino");
    if (!existsSync(ino)) continue;
    const code = norm(readFileSync(ino, "utf8"));
    const out = join(dest, name, name + ".ino");
    const old = existsSync(out) ? norm(readFileSync(out, "utf8")) : null;
    if (old === code) continue;
    if (check) {
      differ++;
      console.error(`✗ ${v}/${name}.ino differs from the robot project`);
      continue;
    }
    mkdirSync(join(dest, name), { recursive: true });
    writeFileSync(out, code);
    changed++;
    console.log(`sync-robot: ${v}/${name}.ino ${old === null ? "added" : "updated"}`);
  }
}
if (check && differ) process.exit(1);
if (!check) console.log(`sync-robot: ${changed} file(s) copied.`);
