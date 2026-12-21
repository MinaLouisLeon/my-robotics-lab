"use client";

// Toolbar buttons, the two side panels (resizable, collapsible, a sheet on small screens) and the parts list:
// shared by the course bench and the assembly bench.

import { useRef } from "react";
import { PANEL_DEFAULT, PANEL_MAX, PANEL_MIN, RAIL_W, setPanelCollapsed, setPanelWidth, usePanelCollapsed, usePanelWidth, type PanelSide } from "./panelWidth";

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

// Drag handle on a panel's inner edge (the right panel's left edge, the left panel's right edge): drag to resize,
// arrow keys for 16px steps, Home/End for the limits, double-click to reset.
export function PanelResizer({ side = "right", width, label }: { side?: PanelSide; width: number; label?: string }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  // dragging towards the bench makes the panel wider
  const grow = (x: number) => (side === "right" ? start.current!.x - x : x - start.current!.x);
  const wider = side === "right" ? "ArrowLeft" : "ArrowRight";
  const narrower = side === "right" ? "ArrowRight" : "ArrowLeft";
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label ?? (side === "right" ? "Resize the lesson panel" : "Resize the parts panel")}
      aria-valuemin={PANEL_MIN[side]}
      aria-valuemax={PANEL_MAX[side]}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      className={`group absolute inset-y-0 z-10 w-3 cursor-col-resize touch-none outline-none ${side === "right" ? "-left-1.5" : "-right-1.5"}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        if (start.current) setPanelWidth(side, start.current.w + grow(e.clientX), false);
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        setPanelWidth(side, start.current.w + grow(e.clientX));
        start.current = null;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onDoubleClick={() => setPanelWidth(side, PANEL_DEFAULT[side])}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16;
        const to =
          e.key === wider ? width + step
          : e.key === narrower ? width - step
          : e.key === "Home" ? PANEL_MAX[side]
          : e.key === "End" ? PANEL_MIN[side]
          : null;
        if (to === null) return;
        e.preventDefault();
        setPanelWidth(side, to);
      }}
    >
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-jumper group-focus-visible:bg-jumper group-active:bg-jumper" />
    </div>
  );
}

/**
 * A side panel of the bench. On large screens: resizable from its inner edge and collapsible to its outer edge (a
 * thin rail with the panel's name opens it again). Below the lg breakpoint: a sheet over the bench, shown while
 * `sheet` is true.
 */
export function SidePanel({
  side,
  name,
  sheet,
  onCloseSheet,
  header,
  children,
  id,
}: {
  side: PanelSide;
  /** "Lesson panel", "Parts": the aria label and the rail's text. */
  name: string;
  sheet: boolean;
  onCloseSheet: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  const width = usePanelWidth(side);
  const collapsed = usePanelCollapsed(side);
  const right = side === "right";
  const edge = right ? "border-l" : "border-r";
  return (
    <>
      {collapsed && (
        <div
          className={`flex shrink-0 flex-col items-center gap-3 ${edge} border-line bg-paper py-3 max-lg:hidden`}
          style={{ width: RAIL_W }}
        >
          <button
            type="button"
            onClick={() => setPanelCollapsed(side, false)}
            aria-label={`Open the ${name.toLowerCase()}`}
            title={`Open the ${name.toLowerCase()}`}
            className="h-8 w-7 rounded-md border border-line text-sm font-bold hover:bg-paper-2"
          >
            {right ? "«" : "»"}
          </button>
          <button
            type="button"
            onClick={() => setPanelCollapsed(side, false)}
            className="text-sm font-semibold text-muted hover:text-ink [writing-mode:vertical-rl]"
            style={right ? undefined : { transform: "rotate(180deg)" }}
          >
            {name}
          </button>
        </div>
      )}
      <aside
        id={id}
        aria-label={name}
        className={`relative flex shrink-0 flex-col ${edge} border-line bg-paper lg:w-(--panel-w) max-lg:absolute max-lg:inset-y-0 max-lg:z-30 max-lg:w-[min(440px,100%)] max-lg:shadow-2xl ${
          right ? "max-lg:right-0" : "max-lg:left-0"
        } ${sheet ? "" : "max-lg:hidden"} ${collapsed ? "lg:hidden" : ""}`}
        style={{ "--panel-w": `${width}px` } as React.CSSProperties}
        onKeyDown={(e) => {
          if (e.key === "Escape" && sheet) onCloseSheet();
        }}
      >
        <span className="max-lg:hidden">
          <PanelResizer side={side} width={width} />
        </span>
        <div className="relative border-b border-line py-4 pl-5 pr-12">
          <button
            type="button"
            onClick={onCloseSheet}
            aria-label="Close the panel"
            className="absolute right-3 top-3 h-8 rounded-md border border-line px-2.5 text-sm font-semibold hover:bg-paper-2 lg:hidden"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => setPanelCollapsed(side, true)}
            aria-label={`Collapse the ${name.toLowerCase()}`}
            title={`Collapse the ${name.toLowerCase()}`}
            className="absolute right-3 top-3 h-8 w-8 rounded-md border border-line text-sm font-bold hover:bg-paper-2 max-lg:hidden"
          >
            {right ? "»" : "«"}
          </button>
          {header}
        </div>
        {children}
      </aside>
    </>
  );
}

/** One row of the parts panel: a part's name and what it is; in free build, how many are on the bench and + Add. */
export interface PartsListItem {
  key: string;
  name: string;
  summary: string;
  /** Free build: "2 on the bench". */
  note?: string;
  onAdd?: () => void;
  addDisabled?: boolean;
  addTitle?: string;
}

export function PartsList({ items, empty }: { items: PartsListItem[]; empty?: { title: string; text: string } }) {
  if (items.length === 0 && empty)
    return (
      <div className="px-5 py-4">
        <p className="text-sm font-semibold">{empty.title}</p>
        <p className="text-sm text-muted">{empty.text}</p>
      </div>
    );
  return (
    <ul className="divide-y divide-line" role="list">
      {items.map((it) => (
        <li key={it.key} className="flex items-start justify-between gap-2 px-5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{it.name}</p>
            {it.note && <p className="text-xs font-semibold text-muted">{it.note}</p>}
            <p className="text-xs text-muted">{it.summary}</p>
          </div>
          {it.onAdd && (
            <button
              type="button"
              onClick={it.onAdd}
              disabled={it.addDisabled}
              aria-label={`Add a ${it.name}`}
              title={it.addTitle ?? `Add a ${it.name}`}
              className="h-8 shrink-0 whitespace-nowrap rounded-md bg-jumper px-2.5 text-sm font-bold text-ink hover:bg-jumper-dark disabled:cursor-not-allowed disabled:opacity-40"
            >
              + Add
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** One button in the selection pill. */
export interface PillAction {
  label: string;
  onClick: () => void;
}

/**
 * The pill over what is selected on the bench (a part, a board, a wire): its name (a wire: its ends, and what it is
 * for), then what you can do with it.
 */
export function BenchPill({ title, note, actions }: { title: string; note?: string; actions: PillAction[] }) {
  return (
    <div
      className="pointer-events-auto flex max-w-[min(90vw,32rem)] items-center gap-2 rounded-full border border-line bg-paper/95 py-1 pl-4 pr-1 text-sm shadow-lg backdrop-blur"
      // the pill sits inside the bench's event area: its clicks must not also reach the 3D scene (which would
      // take them as a click on empty mat and drop the selection)
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="min-w-0">
        <span className="block truncate font-semibold">{title}</span>
        {note && <span className="block truncate text-xs text-muted">{note}</span>}
      </span>
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          onClick={a.onClick}
          className="h-8 shrink-0 whitespace-nowrap rounded-full border border-line bg-paper px-3 font-semibold hover:bg-paper-2"
        >
          {a.label}
        </button>
      ))}
      {actions.length === 0 && <span className="w-2" />}
    </div>
  );
}
