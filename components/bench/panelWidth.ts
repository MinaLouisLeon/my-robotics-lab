"use client";

import { useSyncExternalStore } from "react";

// The bench's two side panels: the lesson panel on the right, the parts panel on the left. Each has a width (CSS
// pixels) and can be collapsed to its edge. Both are remembered between visits; the server render (static export)
// always uses the defaults.

export type PanelSide = "left" | "right";

export const PANEL_DEFAULT: Record<PanelSide, number> = { right: 360, left: 260 };
export const PANEL_MIN: Record<PanelSide, number> = { right: 300, left: 200 };
export const PANEL_MAX: Record<PanelSide, number> = { right: 720, left: 480 };
/** Width of a collapsed panel's rail. */
export const RAIL_W = 36;
/** The 3D bench never gets narrower than this because of the panels. */
const BENCH_MIN = 360;

const KEY: Record<PanelSide, string> = { right: "icj.panelWidth", left: "icj.partsWidth" };
const KEY_SHUT: Record<PanelSide, string> = { right: "icj.panelShut", left: "icj.partsShut" };

const listeners = new Set<() => void>();
const width: Record<PanelSide, number | null> = { right: null, left: null };
const shut: Record<PanelSide, boolean | null> = { right: null, left: null };

const other = (s: PanelSide): PanelSide => (s === "left" ? "right" : "left");

/** What the other panel takes from the window right now. */
function taken(s: PanelSide): number {
  if (typeof window === "undefined") return 0;
  return readShut(s) ? RAIL_W : readWidth(s);
}

function clamp(s: PanelSide, w: number) {
  // never let the panels squeeze the 3D bench below BENCH_MIN
  const roomy = typeof window === "undefined" ? PANEL_MAX[s] : Math.max(PANEL_MIN[s], window.innerWidth - BENCH_MIN - taken(other(s)));
  return Math.round(Math.min(Math.max(w, PANEL_MIN[s]), PANEL_MAX[s], roomy));
}

function load(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // private mode: keep it for this visit only
  }
}

function readWidth(s: PanelSide): number {
  if (width[s] === null) {
    const saved = Number(load(KEY[s]));
    width[s] = PANEL_DEFAULT[s];
    width[s] = clamp(s, Number.isFinite(saved) && saved > 0 ? saved : PANEL_DEFAULT[s]);
  }
  return width[s]!;
}

function readShut(s: PanelSide): boolean {
  if (shut[s] === null) shut[s] = load(KEY_SHUT[s]) === "1";
  return shut[s]!;
}

function emit() {
  for (const l of listeners) l();
}

export function setPanelWidth(s: PanelSide, w: number, keep = true) {
  width[s] = clamp(s, w);
  if (keep) save(KEY[s], String(width[s]));
  emit();
}

export function setPanelCollapsed(s: PanelSide, value: boolean) {
  shut[s] = value;
  save(KEY_SHUT[s], value ? "1" : "0");
  if (!value) width[s] = clamp(s, readWidth(s));
  emit();
}

/** A smaller window may no longer fit a panel: shrink it (without saving the smaller width). */
function onResize() {
  let changed = false;
  for (const s of ["right", "left"] as PanelSide[]) {
    if (width[s] === null) continue;
    const w = clamp(s, width[s]!);
    if (w !== width[s]) {
      width[s] = w;
      changed = true;
    }
  }
  if (changed) emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) window.addEventListener("resize", onResize);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener("resize", onResize);
  };
}

export function usePanelWidth(s: PanelSide = "right") {
  return useSyncExternalStore(subscribe, () => readWidth(s), () => PANEL_DEFAULT[s]);
}

export function usePanelCollapsed(s: PanelSide) {
  return useSyncExternalStore(subscribe, () => readShut(s), () => false);
}
