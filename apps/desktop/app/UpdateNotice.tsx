"use client";
// The app's version, and a notice when GitHub Releases has a newer one (tauri-plugin-updater, src-tauri/tauri.conf.json).
// The update is checked once when the window opens. It installs only when the student presses the button, and only if
// its signature matches the public key built into the app. Outside the Tauri window (the dev page in a browser) it shows nothing.
import { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

type State =
  | { kind: "none" }
  | { kind: "ready"; update: Update }
  | { kind: "installing"; percent: number | null }
  | { kind: "failed"; message: string };

export default function UpdateNotice() {
  const [version, setVersion] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "none" });

  useEffect(() => {
    if (!isTauri()) return;
    getVersion().then(setVersion, () => {});
    // offline, or no release yet: say nothing, the app works the same
    check().then((update) => update && setState({ kind: "ready", update }), () => {});
  }, []);

  async function install(update: Update) {
    let total = 0;
    let done = 0;
    setState({ kind: "installing", percent: null });
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        if (e.event === "Progress") {
          done += e.data.chunkLength;
          setState({ kind: "installing", percent: total ? Math.round((100 * done) / total) : null });
        }
      });
      await relaunch(); // on Windows the installer closes the app itself before this
    } catch (err) {
      setState({ kind: "failed", message: String(err) });
    }
  }

  if (!version) return null;
  return (
    <div className="ml-auto flex items-center gap-3 text-sm">
      {state.kind === "ready" && (
        <>
          <span>Version {state.update.version} is ready.</span>
          <button
            type="button"
            onClick={() => install(state.update)}
            className="h-8 rounded-md bg-jumper px-3 font-bold text-ink hover:bg-jumper-dark"
          >
            Install and restart
          </button>
        </>
      )}
      {state.kind === "installing" && (
        <span role="status">Installing the update{state.percent === null ? "…" : ` · ${state.percent}%`}</span>
      )}
      {state.kind === "failed" && (
        <span role="alert" className="text-problem" title={state.message}>
          The update could not be installed. Try again later.
        </span>
      )}
      <span className="text-muted">v{version}</span>
    </div>
  );
}
