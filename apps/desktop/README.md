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

## Releases and updates (step A4)
1. Set the new version in `apps/desktop/package.json` (`tauri.conf.json` reads it from there) and commit.
2. Push a tag `desktop-v<version>`. `.github/workflows/desktop-release.yml` builds the Windows (`.msi`, `-setup.exe`), macOS (`.dmg`, universal) and Linux (`.AppImage`, `.deb`) installers into a **draft** release, with `latest.json` and the `.sig` files.
3. Publish the draft. Installed apps read `releases/latest/download/latest.json` of this repository when they open, and offer "Install and restart".

Rules:
- **Only desktop releases are published in this repository.** The update URL follows the latest published release: any other release here would hide the desktop update from every installed app.
- **The update signing key** is `~/.tauri/icodejuniors-advanced.key` on Mina's computer, with no password, and the repository secret `TAURI_SIGNING_PRIVATE_KEY` for CI. Its public half is in `tauri.conf.json`. Keep a backup: without it, installed apps can never be updated again. Never commit it.
- Code signing of the installers (no "unknown publisher" warning) is step A5.

Test an update locally without GitHub: build with `--config '{"plugins":{"updater":{"endpoints":["http://127.0.0.1:8765/latest.json"],"dangerousInsecureTransportProtocol":true}}}'` (and `"version":"0.1.1"` for the newer one), serve that build's `-setup.exe` and a hand-written `latest.json` on that port, and open the older installed app. Delete those builds afterwards: they trust plain http.
