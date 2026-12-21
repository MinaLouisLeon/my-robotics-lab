"use client";

// A short tour on the first visit: four cards over the bench. Whether it was seen is kept in
// the browser; the static prerender always says "seen", so the page never flashes it.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const KEY = "icj.tourSeen.v1";
const listeners = new Set<() => void>();
let open: boolean | null = null;

function read(): boolean {
  if (open === null) {
    try {
      open = window.localStorage.getItem(KEY) !== "1";
    } catch {
      open = false;
    }
  }
  return open;
}

function set(value: boolean) {
  open = value;
  if (!value) {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // private mode: it shows again next visit
    }
  }
  for (const l of listeners) l();
}

export const openTour = () => set(true);

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const CARDS: { title: string; body: string }[] = [
  {
    title: "Welcome to the bench",
    body: "This is an Arduino Uno with real parts around it. Pick a lesson from the menu at the top, or choose Free build to make your own circuit.",
  },
  {
    title: "Wire it up",
    body: "Click a pin, then the pin it should go to: that is one jumper wire. An Uno pin takes one wire, so share 5V and GND through the breadboard's rails. Point at a pin to see its name.",
  },
  {
    title: "Look around",
    body: "Drag the mat to turn the view, right-drag to slide it, and hold Ctrl while you scroll to zoom. Drag a part to move it; R turns it.",
  },
  {
    title: "Follow the steps, then Run",
    body: "The Lesson panel walks you through, one wire at a time. Stuck? “Show me” points at the pins. When it is wired, press ▶ Run and watch the parts.",
  },
];

export default function Tour() {
  const isOpen = useSyncExternalStore(subscribe, read, () => false);
  if (!isOpen) return null;
  return <TourCard />;
}

function TourCard() {
  const [n, setN] = useState(0);
  const card = CARDS[n];
  const last = n === CARDS.length - 1;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), [n]);
  return (
    <div
      ref={box}
      role="dialog"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          set(false);
        }
      }}
      className="absolute bottom-4 left-4 z-40 w-[min(360px,calc(100%-2rem))] rounded-lg border border-line bg-paper p-4 shadow-2xl outline-none"
    >
      <p className="text-xs font-semibold text-muted">
        Tour · {n + 1} of {CARDS.length}
      </p>
      <h2 id="tour-title" className="mt-1 font-display text-lg font-extrabold leading-tight">
        {card.title}
      </h2>
      <p id="tour-body" className="mt-1.5 text-sm leading-relaxed">
        {card.body}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={() => set(false)} className="mr-auto text-sm font-semibold text-muted hover:text-ink">
          Skip the tour
        </button>
        {n > 0 && (
          <button type="button" onClick={() => setN(n - 1)} className="h-8 rounded-md border border-line px-3 text-sm font-semibold hover:bg-paper-2">
            Back
          </button>
        )}
        <button
          type="button"
          onClick={() => (last ? set(false) : setN(n + 1))}
          className="h-8 rounded-md bg-jumper px-3 text-sm font-bold text-ink hover:bg-jumper-dark"
        >
          {last ? "Start" : "Next"}
        </button>
      </div>
    </div>
  );
}
