"use client";

// What the one bench scene (plan W11, step B3) needs from whatever runs the sketches: each part's look while it runs,
// and the student's hands on the parts. The course's Runner and the robot's RobotRunner each give one (liveOf).

import { useSyncExternalStore } from "react";
import type { PartLook } from "./scene/PartModel";

/** One part's look: the course modules' fields (PartLook) and the robot parts' own. */
export interface LiveLook extends PartLook {
  /** Uno: the L LED and the TX LED. */
  lit?: boolean;
  tx?: boolean;
  /** TT motor: the wheel's angle in degrees. */
  wheel?: number;
  /** WS2812: its colour, null when dark. */
  colour?: string | null;
  /** TFT: the picture's version (the pixels come from screenPixels). */
  screenVersion?: number;
  /** A power switch: on (its two pins joined). A battery: switched on. */
  on?: boolean;
}

export interface BenchLive {
  /** Call `fn` when part `id`'s look changes; returns the way to stop. */
  subscribe(id: string, fn: () => void): () => void;
  /** Part `id`'s look: the same object until it changes. */
  look(id: string): LiveLook;
  /** A button held down or let go. */
  press?(id: string, down: boolean): void;
  /** A knob dragged to a position (0…1), and where it is now. */
  turn?(id: string, position: number): void;
  knob?(id: string): number;
  /** A click on a part that toggles (a power switch). */
  toggle?(id: string): void;
  /** A finger on the TFT (pixels) or lifted (null). */
  touch?(point: { x: number; y: number } | null): void;
  /** The TFT's RGB565 pixels, or null while it is dark. */
  screenPixels?(id: string): Uint16Array | null;
}

const EMPTY: LiveLook = {};

/** Nothing runs: every part at rest. */
export const STILL: BenchLive = { subscribe: () => () => {}, look: () => EMPTY };

export function useLiveLook(live: BenchLive, id: string): LiveLook {
  return useSyncExternalStore(
    (fn) => live.subscribe(id, fn),
    () => live.look(id),
    () => live.look(id),
  );
}

/**
 * Keeps one derived look per part while its sources stay the same objects, so useSyncExternalStore sees a stable
 * value: `make` runs again only when a source changes.
 */
export function lookCache<S extends unknown[]>(make: (...sources: S) => LiveLook): (id: string, ...sources: S) => LiveLook {
  const cache = new Map<string, { sources: S; look: LiveLook }>();
  return (id, ...sources) => {
    const hit = cache.get(id);
    if (hit && hit.sources.length === sources.length && hit.sources.every((s, i) => s === sources[i])) return hit.look;
    const look = make(...sources);
    cache.set(id, { sources, look });
    return look;
  };
}
