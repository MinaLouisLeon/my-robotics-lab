# iCodeJuniors · Arduino Uno workbench

A website where students wire an Arduino Uno on a 3D workbench, read the code and press Run. The plan and every decision are in [workbench-plan.md](workbench-plan.md).

## Develop
```
npm install
npm run dev        # http://localhost:3000
npm run build      # static export into out/ (plan W6)
npm run lint
npm test           # simulation and wiring tests (Vitest)
```

## Code map
- `lib/sim/parts.ts`: every part and its pins
- `lib/sim/circuit.ts`: wires, nets and wiring checks (shorts, missing power, wrong I²C pins…)
- `lib/sim/runtime.ts`: the Uno pin model and the Arduino-like API that lesson behaviours use
- `lib/sim/devices.ts`: how each part behaves (LED, RGB LED, buzzer, button, potentiometer, servo, HC-SR04)
- `lib/course/wiring.ts`: the wiring each lesson needs, progress and "Wire it for me"

## Course
- Lessons: [content/course](content/course/README.md)
- Sketches: `content/sketches/<lesson>/<lesson>.ino`
- `node tools/check-sketches.mjs` compiles every sketch for the Uno (arduino-cli) and checks that the lessons match the sketches.
