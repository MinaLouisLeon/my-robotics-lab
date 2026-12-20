"use client";

import { useSyncExternalStore } from "react";

// Width of the bench's lesson panel, in CSS pixels. Remembered between
// visits; the server render (static export) always uses the default.
export const PANEL_DEFAULT = 360;
export const PANEL_MIN = 300;
export const PANEL_MAX = 720;
const KEY = "icj.panelWidth";

const listeners = new Set<() => void>();
let width: number | null = null;

function clamp(w: number) {
  // never let the panel squeeze the 3D bench below ~360px
  const roomy = typeof window === "undefined" ? PANEL_MAX : Math.max(PANEL_MIN, window.innerWidth - 360);
  return Math.round(Math.min(Math.max(w, PANEL_MIN), PANEL_MAX, roomy));
}

function read(): number {
  if (width === null) {
    const saved = Number(window.localStorage.getItem(KEY));
    width = clamp(Number.isFinite(saved) && saved > 0 ? saved : PANEL_DEFAULT);
  }
  return width;
}

export function setPanelWidth(w: number, save = true) {
  width = clamp(w);
  if (save) {
    try {
      window.localStorage.setItem(KEY, String(width));
    } catch {
      // private mode: keep the width for this visit only
    }
  }
  for (const l of listeners) l();
}

/** A smaller window may no longer fit the panel: shrink it (without saving the smaller width). */
function onResize() {
  if (width === null) return;
  const w = clamp(width);
  if (w === width) return;
  width = w;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) window.addEventListener("resize", onResize);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener("resize", onResize);
  };
}

export function usePanelWidth() {
  return useSyncExternalStore(subscribe, read, () => PANEL_DEFAULT);
}
