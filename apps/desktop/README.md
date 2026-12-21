# iCodeJuniorsAdvanced (desktop app)

The desktop app of [advanced-plan.md](../../advanced-plan.md): a Tauri 2 window around this folder's Next.js pages (a static export in `out/`). The bench, parts and simulator come from `packages/core`, like the web app's.

## Run
From the repository root:
```
npm run desktop                                # dev window: next dev on port 3001 + the Rust shell
npm run tauri -w apps/desktop -- build --no-bundle   # release exe in src-tauri/target/release (installers: step A4)
```
Needs the Rust toolchain (`rustup`, MSVC on Windows) and, on Windows, WebView2 (part of Windows 11).

## Layout
- `app/`: the pages (Next.js, `output: "export"`)
- `lib/content.ts`: reads the Uno lessons from `apps/web/content` at build time, for the free build's sketches (until step H2)
- `src-tauri/`: the Rust shell (`tauri.conf.json`: window, identifier `com.icodejuniors.advanced`, dev URL)
