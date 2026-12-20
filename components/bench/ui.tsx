"use client";

// Toolbar buttons and the side panel's resize handle, shared by the course bench and the assembly bench.

import { useRef } from "react";
import { PANEL_DEFAULT, PANEL_MAX, PANEL_MIN, setPanelWidth } from "./panelWidth";

export function ToolButton({ children, onClick, pressed, primary }: { children: React.ReactNode; onClick: () => void; pressed?: boolean; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`h-9 rounded-md px-3 text-sm font-semibold transition-colors ${
        primary
          ? "bg-jumper text-ink hover:bg-jumper-dark"
          : pressed
            ? "bg-ink text-paper"
            : "border border-line bg-paper text-ink hover:bg-paper-2"
      }`}
    >
      {children}
    </button>
  );
}

// Drag handle on the lesson panel's left edge: drag to resize, arrow keys
// for 16px steps, Home/End for the limits, double-click to reset.
export function PanelResizer({ width }: { width: number }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the lesson panel"
      aria-valuemin={PANEL_MIN}
      aria-valuemax={PANEL_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      className="group absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none outline-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        if (start.current) setPanelWidth(start.current.w + (start.current.x - e.clientX), false);
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        setPanelWidth(start.current.w + (start.current.x - e.clientX));
        start.current = null;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onDoubleClick={() => setPanelWidth(PANEL_DEFAULT)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16;
        const to =
          e.key === "ArrowLeft" ? width + step
          : e.key === "ArrowRight" ? width - step
          : e.key === "Home" ? PANEL_MAX
          : e.key === "End" ? PANEL_MIN
          : null;
        if (to === null) return;
        e.preventDefault();
        setPanelWidth(to);
      }}
    >
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-jumper group-focus-visible:bg-jumper group-active:bg-jumper" />
    </div>
  );
}
