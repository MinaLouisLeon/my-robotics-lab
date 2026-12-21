# iCodeJuniors · Arduino Uno workbench

A website where students wire an Arduino Uno on a 3D workbench, read the code and press Run. The plan and every decision are in [workbench-plan.md](workbench-plan.md).

## Layout
One repository, two apps (npm workspaces, [advanced-plan.md](advanced-plan.md) Phase A):
- `apps/web`: the website (Next.js static export). Vercel builds this folder.
- `apps/desktop`: iCodeJuniorsAdvanced, the Tauri desktop app (from step A3)
- `packages/core`: the code both apps share (filled in step A2)

## Develop
Run from the repository root; each command runs in `apps/web`.
```
npm install
npm run dev        # http://localhost:3000
npm run build      # static export into apps/web/out/ (plan W6)
npm run lint
npm test           # simulation and wiring tests (Vitest)
```

## Code map
- `apps/web/lib/sim/parts.ts`: every part and its pins
- `apps/web/lib/sim/circuit.ts`: wires, nets and wiring checks (shorts, missing power, wrong I²C pins…)
- `apps/web/lib/sim/runtime.ts`: the Uno pin model and the Arduino-like API that lesson behaviours use
- `apps/web/lib/sim/devices.ts`: how each part behaves (LED, RGB LED, buzzer, button, potentiometer, servo, HC-SR04)
- `apps/web/lib/course/wiring.ts`: the wiring each lesson needs, progress and "Wire it for me"

## Course
- Lessons: [content/course](apps/web/content/course/README.md)
- Sketches: `apps/web/content/sketches/<lesson>/<lesson>.ino`
- `npm run check:sketches` compiles every sketch for the Uno (arduino-cli) and checks that the lessons match the sketches.
