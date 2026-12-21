"use client";

// The assembly bench: the one bench engine (Bench3D) with the robot on its wide mat. Parts lying on the mat can be
// dragged and turned (R) like on the course bench (plan W11, B3); plugged parts and wires follow their breadboard.
// `layoutKey` changing puts every part back where the lesson has it ("Start over").

import { useCallback, useMemo, useRef, useState } from "react";
import type { Circuit, PinRef } from "@/lib/sim/circuit";
import type { PartInstance } from "@/lib/sim/circuit";
import type { Placement, Vec3, WireRole } from "@/lib/bench/layout";
import { ROBOT_MAT } from "@/lib/bench/robotLayout";
import { benchPinSpots } from "@/lib/bench/pins";
import Bench3D, { type BenchHands, type BenchView, type HoverInfo } from "@/components/bench/Bench3D";
import type { PinLook } from "@/components/bench/scene/Pin";
import { BenchPill, type PillAction } from "@/components/bench/ui";
import { wireKey } from "@/lib/assembly/lessonSteps";
import { liveOf, type RobotRunner } from "./robotRunner";

const VIEW: BenchView = {
  mat: ROBOT_MAT,
  target: [ROBOT_MAT.center[0], 0, ROBOT_MAT.center[2]],
  view3d: [ROBOT_MAT.center[0], 47, ROBOT_MAT.center[2] + 44],
  /** Straight down from above (a hair in front, so "up" on the screen is the back of the mat). */
  top: [ROBOT_MAT.center[0], 72, ROBOT_MAT.center[2] + 0.5],
  minDistance: 8,
  maxDistance: 90,
  zoomSpeed: 2,
};

function roleOf(circuit: Circuit, a: PinRef, b: PinRef): WireRole {
  const kinds = [...circuit.netOf(a), ...circuit.netOf(b)].map((r) => circuit.pinDef(r).kind);
  if (kinds.some((k) => k === "power5v" || k === "power3v3" || k === "vcc" || k === "supply")) return "power";
  if (kinds.some((k) => k === "gnd")) return "ground";
  return "signal";
}

/** The lesson's hands on the bench: pins take clicks, floating parts plug in, wires can be picked. */
export interface BenchLesson {
  floating: PartInstance[];
  pending: PinRef | null;
  hint: PinRef[];
  /** Counts up each time "Show me" points somewhere: the camera glides there. */
  hintN?: number;
  selectedWire: string | null;
  onPin: (r: PinRef) => void;
  onPlug: (id: string) => void;
  onWire: (id: string | null) => void;
  onCancel?: () => void;
  /** A wire the student added in this lesson: it can be removed or have an end moved. */
  canEdit: (a: PinRef, b: PinRef) => boolean;
  onRemoveWire: (a: PinRef, b: PinRef) => void;
  onMoveEnd: (a: PinRef, b: PinRef, from: PinRef, to: PinRef) => void;
}

export default function RobotBench({
  circuit,
  home,
  runner,
  lesson,
  layoutKey = 0,
  topView = false,
  wheelZoom = false,
  onPlainWheel = () => {},
  notes,
}: {
  circuit: Circuit;
  home: Record<string, Placement>;
  runner: RobotRunner;
  lesson?: BenchLesson;
  layoutKey?: number;
  /** Looking straight down (the toolbar's Top view). */
  topView?: boolean;
  /** The plain mouse wheel zooms (full screen); otherwise only Ctrl + wheel does, and onPlainWheel says so. */
  wheelZoom?: boolean;
  onPlainWheel?: () => void;
  /** What each wire is for (by wireKey), shown in its pill. */
  notes?: ReadonlyMap<string, string>;
}) {
  const live = useMemo(() => liveOf(runner), [runner]);
  // where the student moved parts to; a new layoutKey starts again from `home`
  const [moved, setMoved] = useState<{ key: number; at: Record<string, Placement> }>({ key: layoutKey, at: {} });
  const at = useMemo(() => (moved.key === layoutKey ? moved.at : {}), [moved, layoutKey]);
  const [selected, setSelected] = useState<string | null>(null);
  // the whole robot (no lesson open) still lets you pick a wire to read it
  const [ownWire, setOwnWire] = useState<string | null>(null);
  const selectedWire = lesson ? lesson.selectedWire : ownWire;
  const pickWire = useCallback((id: string | null) => (lesson ? lesson.onWire(id) : setOwnWire(id)), [lesson]);
  /** The end of the picked wire that was clicked; the end being moved. */
  const [end, setEnd] = useState<PinRef | null>(null);
  const [moving, setMoving] = useState<{ wire: string; from: PinRef } | null>(null);
  const [hover, setHover] = useState<HoverInfo>(null);
  // a drag ends with a click on whatever is under the pointer: that click must not deselect the part
  const dragEnded = useRef(0);

  const placementOf = useMemo(() => (id: string) => at[id] ?? home[id] ?? { x: 0, z: 0, rot: 0 }, [at, home]);
  const place = useCallback(
    (id: string, p: Placement) => setMoved((m) => ({ key: layoutKey, at: { ...(m.key === layoutKey ? m.at : {}), [id]: p } })),
    [layoutKey],
  );
  const parts = circuit.partList;
  const covered = useCallback((r: PinRef) => !!circuit.coveredBy(r), [circuit]);

  const wires = useMemo(() => {
    let signal = 0;
    return circuit.wires.map((w) => {
      const role = roleOf(circuit, w.a, w.b);
      return { ...w, role, index: role === "signal" ? signal++ : 0 };
    });
  }, [circuit]);
  const wired = useMemo(() => new Set(circuit.wires.flatMap((w) => [w.a, w.b])), [circuit]);
  const hinted = useMemo(() => new Set(lesson?.hint ?? []), [lesson?.hint]);
  const pending = lesson?.pending ?? null;
  const pinLook = useCallback(
    (r: PinRef): PinLook => (pending === r || moving?.from === r ? "pending" : hinted.has(r) ? "hint" : wired.has(r) ? "wired" : "idle"),
    [pending, moving, hinted, wired],
  );

  // "Show me": glide to the middle of the hinted pins
  const hint = lesson?.hint;
  const focus = useMemo(() => {
    if (!hint?.length) return null;
    const spots = benchPinSpots([...parts, ...(lesson?.floating ?? [])], placementOf).filter((s) => hint.includes(s.ref));
    if (!spots.length) return null;
    const c = spots.reduce<Vec3>((s, p) => [s[0] + p.pos[0] / spots.length, 0, s[2] + p.pos[2] / spots.length], [0, 0, 0]);
    return { at: c, n: lesson?.hintN ?? hint.join().length };
    // the camera glides only when the hint changes, not when a part moves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint, lesson?.hintN]);

  const hands = useMemo<BenchHands>(
    () => ({
      onPin: (r) => {
        setSelected(null);
        if (moving) {
          const w = circuit.wires.find((x) => x.id === moving.wire);
          if (w) lesson?.onMoveEnd(w.a, w.b, moving.from, r);
          setMoving(null);
          setEnd(null);
          pickWire(null);
          return;
        }
        const w = pending ? undefined : circuit.wireAt(r);
        if (w) {
          // a pin or hole with a wire in it: pick that wire, by this end
          pickWire(w.id);
          setEnd(r);
          return;
        }
        setEnd(null);
        pickWire(null);
        lesson?.onPin(r);
      },
      onPlug: (id) => lesson?.onPlug(id),
      onMove: (id, x, z) => place(id, { ...placementOf(id), x, z }),
      onDragEnd: () => {
        dragEnded.current = performance.now();
      },
      onSelectPart: (id) => {
        setSelected(id);
        setEnd(null);
        setMoving(null);
        if (id) pickWire(null);
      },
      onSelectWire: (id) => {
        pickWire(id);
        setEnd(null);
        setMoving(null);
        setSelected(null);
      },
      onMiss: () => {
        if (performance.now() - dragEnded.current < 250) return;
        setSelected(null);
        setHover(null);
        setEnd(null);
        setMoving(null);
        pickWire(null);
        lesson?.onCancel?.();
      },
      onKey: (k) => {
        if (k === "cancel") {
          setSelected(null);
          setEnd(null);
          setMoving(null);
          lesson?.onCancel?.();
        }
        if (k === "rotate" && selected) {
          const p = placementOf(selected);
          place(selected, { ...p, rot: (p.rot + 1) % 4 });
        }
      },
    }),
    [lesson, place, placementOf, selected, moving, pending, circuit, pickWire],
  );

  // the pill over the selection: a part's name and Rotate; a wire's ends, what it is for, and (a wire the student
  // added) Remove and Move this end
  const pill = useMemo(() => {
    if (selected) {
      const p = placementOf(selected);
      const actions: PillAction[] = circuit.partList.find((x) => x.id === selected)?.plug
        ? []
        : [{ label: "Rotate", onClick: () => place(selected, { ...p, rot: (p.rot + 1) % 4 }) }];
      return { part: selected, content: <BenchPill title={circuit.nameOf(selected)} actions={actions} /> };
    }
    const w = selectedWire ? circuit.wires.find((x) => x.id === selectedWire) : undefined;
    if (!w) return null;
    const actions: PillAction[] = [];
    if (lesson?.canEdit(w.a, w.b)) {
      if (end) actions.push({ label: "Move this end", onClick: () => setMoving({ wire: w.id, from: end }) });
      actions.push({
        label: "Remove",
        onClick: () => {
          lesson.onRemoveWire(w.a, w.b);
          pickWire(null);
          setEnd(null);
        },
      });
    }
    const note = notes?.get(wireKey(w.a, w.b)) ?? (lesson && !lesson.canEdit(w.a, w.b) ? "Came with an earlier lesson" : undefined);
    return {
      wire: w.id,
      end,
      content: <BenchPill title={`${circuit.describe(w.a)} → ${circuit.describe(w.b)}`} note={note} actions={actions} />,
    };
  }, [selected, selectedWire, end, circuit, lesson, notes, placementOf, place, pickWire]);

  const tip =
    hover === null
      ? null
      : "ref" in hover
        ? circuit.describe(hover.ref)
        : "wire" in hover
          ? (() => {
              const w = circuit.wires.find((x) => x.id === hover.wire);
              return w ? `${circuit.describe(w.a)} → ${circuit.describe(w.b)}` : null;
            })()
          : (hover.text ?? `${circuit.nameOf(hover.part)}${selected === hover.part ? " · drag to move · R turns it" : ""}`);

  return (
    <div className="relative h-full w-full">
      <Bench3D
        parts={parts}
        placementOf={placementOf}
        wires={wires}
        view={VIEW}
        live={live}
        hands={hands}
        pinLook={pinLook}
        covered={covered}
        floating={lesson?.floating ?? []}
        selectedPart={selected}
        selectedWire={selectedWire}
        focus={focus}
        topView={topView}
        wheelZoom={wheelZoom}
        onPlainWheel={onPlainWheel}
        onHover={setHover}
        pill={moving ? null : pill}
      />
      {hover && tip && (
        <div className="bench-tip pointer-events-none fixed z-50" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          {tip}
        </div>
      )}
    </div>
  );
}
