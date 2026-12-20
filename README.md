# iCodeJuniors · Arduino Uno workbench

A website where students wire an Arduino Uno on a 3D workbench, read the code and press Run. The plan and every decision are in [workbench-plan.md](workbench-plan.md).

## Develop
```
npm install
npm run dev        # http://localhost:3000
npm run build      # static export into out/ (plan W6)
npm run lint
```

## Course
- Lessons: [content/course](content/course/README.md)
- Sketches: `content/sketches/<lesson>/<lesson>.ino`
- `node tools/check-sketches.mjs` compiles every sketch for the Uno (arduino-cli) and checks that the lessons match the sketches.
