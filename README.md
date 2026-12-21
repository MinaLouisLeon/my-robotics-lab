# iCodeJuniors · Arduino Uno workbench

A website where students wire an Arduino Uno on a 3D workbench, read the code and press Run. The plan and every decision are in [workbench-plan.md](workbench-plan.md).

## Layout
One repository, two apps (npm workspaces, [advanced-plan.md](advanced-plan.md) Phase A):
- `apps/web`: the website (Next.js static export). Vercel builds this folder.
- `apps/desktop`: iCodeJuniorsAdvanced, the Tauri 2 desktop app ([its README](apps/desktop/README.md))
- `packages/core`: the code both apps share: the simulator, bench, parts, wire router, the 3D bench and panels, and the theme (`@icodejuniors/core`)

## Develop
Run from the repository root. `dev`, `build` and `check:sketches` run in `apps/web`; `test`, `lint` and `typecheck` run in every workspace.
```
npm install
npm run dev        # http://localhost:3000
npm run desktop    # the desktop app's window (needs Rust)
npm run build      # static export into apps/web/out/ (plan W6)
npm run lint
npm test           # simulation and wiring tests (Vitest), in the core and the web app
npm run typecheck  # TypeScript check of the core
```

## Code map
- `packages/core/lib/sim/parts.ts`: every part and its pins
- `packages/core/lib/sim/circuit.ts`: wires, nets and wiring checks (shorts, missing power, wrong I²C pins…)
- `packages/core/lib/sim/runtime.ts`: the Uno pin model and the Arduino-like API that lesson behaviours use
- `packages/core/lib/sim/devices.ts`: how each part behaves (LED, RGB LED, buzzer, button, potentiometer, servo, HC-SR04)
- `packages/core/lib/course/wiring.ts`: the wiring each lesson needs, progress and "Wire it for me"
- `packages/core/components/bench`: the 3D bench and its panels; `packages/core/components/assembly`: the robot assembly page
- `apps/web/lib/content.ts`: reads the lessons from `apps/web/content` when the site is built

## Course
- Lessons: [content/course](apps/web/content/course/README.md)
- Sketches: `apps/web/content/sketches/<lesson>/<lesson>.ino`
- `npm run check:sketches` compiles every sketch for the Uno (arduino-cli) and checks that the lessons match the sketches.
