"use client";

// The dark cards of the side panel's Code and Serial tabs (plan W12): code on a dark card; the Serial Monitor as one
// entry per printed line, with when it was printed and which board printed it.

import { useEffect, useRef, type ReactNode } from "react";
import type { SerialLine } from "./serialLog";

const CARD = "rounded-xl bg-[#23211d] px-4 py-3 font-mono text-[12.5px] leading-relaxed text-[#f1ede3] shadow-sm";

/** One sketch's code on the dark card. Comments are dimmed. */
export function CodeCard({ code, title }: { code: string; title?: ReactNode }) {
  return (
    <div className={`${CARD} overflow-x-auto`}>
      {title && <p className="mb-2 text-xs font-semibold text-[#e39a55]">{title}</p>}
      <pre>
        <code>
          {code.split("\n").map((line, i) => {
            const c = commentAt(line);
            return (
              <span key={i}>
                {c < 0 ? line : line.slice(0, c)}
                {c >= 0 && <span className="text-[#8f897d]">{line.slice(c)}</span>}
                {"\n"}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}

/** Where a // comment starts on a line (not inside a string), or −1. */
function commentAt(line: string): number {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "/" && line[i + 1] === "/") return i;
  }
  return -1;
}

/** The Serial Monitor: each line printed (blank ones left out), newest at the bottom, the card following it. */
export function SerialCard({ lines: all, nameOf, empty }: { lines: SerialLine[]; nameOf: (board: string) => string; empty: string }) {
  const lines = all.filter((l) => l.text.trim() !== ""); // blank lines (Serial.println()) make no entry
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight; // follow the newest line
  }, [lines]);
  return (
    <div ref={box} aria-live="polite" className={`${CARD} min-h-[13.5rem] max-h-full overflow-y-auto`}>
      {lines.length === 0 ? (
        <p className="text-[#b9b2a4]">{empty}</p>
      ) : (
        <ol>
          {lines.map((l) => (
            <li key={l.id} className="border-b border-white/10 py-1.5 last:border-b-0">
              <p>
                <span className="text-[#8f897d]">{(l.t / 1000).toFixed(1)}s</span> <span className="text-[#e39a55]">{nameOf(l.board)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words font-semibold">{l.text || " "}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
