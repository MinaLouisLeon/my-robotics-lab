"use client";

// The course page's bench: the one bench engine (Bench3D) with the course's standard bench, its store and runner.

import { useCallback, useMemo } from "react";
import { HOME, MAT, type Placement, type Vec3 } from "../../lib/bench/layout";
import { ROBOT_MAT } from "../../lib/bench/robotLayout";
import type { PinRef } from "../../lib/sim/circuit";
import { useBench, type BenchStore } from "./benchStore";
import { liveOf, type Runner } from "./runner";
import type { BenchLive } from "./live";
import Bench3D, { type BenchHands, type BenchView, type HoverInfo } from "./Bench3D";
import type { PinLook } from "./scene/Pin";
import { BenchPill, type PillAction } from "./ui";

export { CtrlWheelZoom, type HoverInfo } from "./Bench3D";

// framed so the breadboard (left) and the far modules (right) both fit at the start
const VIEW: BenchView = {
  mat: MAT,
  target: [MAT.center[0] - 1.5, 0, 0.5] as Vec3,
  view3d: [MAT.center[0] - 3, 15.5, 17.5] as Vec3,
  top: [MAT.center[0] - 1.5, 29, 0.51] as Vec3,
  minDistance: 6,
  maxDistance: 60,
};

// free build with robot parts: the robot's bigger mat, framed like the assembly page
const VIEW_BIG: BenchView = {
  mat: ROBOT_MAT,
  target: [ROBOT_MAT.center[0], 0, ROBOT_MAT.center[2]],
  view3d: [ROBOT_MAT.center[0], 47, ROBOT_MAT.center[2] + 44],
  top: [ROBOT_MAT.center[0], 72, ROBOT_MAT.center[2] + 0.5],
  minDistance: 8,
  maxDistance: 110,
};

export default function BenchScene({
  store,
  runner,
  onHover,
  wheelZoom,
  onPlainWheel,
  live: liveOverride,
}: {
  store: BenchStore;
  runner: Runner;
  /** Free build: what runs the boards (the multi-board runner), instead of the course runner. */
  live?: BenchLive;
  onHover: (h: HoverInfo) => void;
  /** Zoom with the plain wheel (full screen); otherwise only Ctrl+wheel zooms. */
  wheelZoom: boolean;
  onPlainWheel: () => void;
}) {
  const snap = useBench(store);
  const courseLive = useMemo(() => liveOf(runner), [runner]);
  const live = liveOverride ?? courseLive;
  const { pending, issues } = snap;

  const parts = useMemo(() => snap.parts.map((p) => ({ id: p.id, partId: p.partId, plug: p.plug, on: p.on })), [snap.parts]);
  const circuit = snap.circuit;
  const covered = useCallback((r: PinRef) => !!circuit.coveredBy(r), [circuit]);
  const free = store.isFree;
  const view = snap.mat === ROBOT_MAT ? VIEW_BIG : VIEW;
  const placementOf = useMemo(() => {
    const at = new Map<string, Placement>(snap.parts.map((p) => [p.id, p.at]));
    return (id: string) => at.get(id) ?? HOME.uno;
  }, [snap.parts]);
  const wired = useMemo(() => new Set(snap.wires.flatMap((w) => [w.a, w.b])), [snap.wires]);
  const problem = useMemo(() => new Set(issues.filter((i) => i.level === "error").flatMap((i) => i.pins)), [issues]);
  const hinted = useMemo(() => new Set(snap.hint?.pins ?? []), [snap.hint]);

  // breadboard holes skip the "target" ring: 400 rings at once is just noise
  const pinLook = useCallback(
    (r: PinRef, hole: boolean): PinLook =>
      pending === r || snap.moving === r
        ? "pending"
        : problem.has(r)
          ? "problem"
          : hinted.has(r) && !wired.has(r)
            ? "hint"
            : wired.has(r)
              ? "wired"
              : pending && !hole
                ? "target"
                : "idle",
    [pending, snap.moving, problem, hinted, wired],
  );

  const hands = useMemo<BenchHands>(
    () => ({
      onPin: (r) => store.clickPin(r),
      onMove: (id, x, z) => store.movePart(id, x, z),
      onDragEnd: () => store.endDrag(),
      onSelectPart: (id) => store.selectPart(id),
      onSelectWire: (id) => store.selectWire(id),
      onMiss: () => store.cancel(),
      liftPlugged: free,
      onKey: (k) => {
        if (k === "cancel") store.cancel();
        if (k === "delete") store.removeSelected();
        if (k === "rotate") {
          const id = store.getSnapshot().selectedPart;
          if (id) store.rotatePart(id);
        }
      },
    }),
    [store, free],
  );

  // the pill over the selection: what it is, and what you can do with it
  const pill = useMemo(() => {
    if (snap.selectedPart) {
      const id = snap.selectedPart;
      const actions: PillAction[] = [{ label: "Rotate", onClick: () => store.rotatePart(id) }];
      if (free) actions.push({ label: "Remove", onClick: () => store.removePart(id) });
      return { part: id, content: <BenchPill title={circuit.nameOf(id)} actions={actions} /> };
    }
    const w = snap.selectedWire ? circuit.wires.find((x) => x.id === snap.selectedWire) : undefined;
    if (w) {
      const end = snap.selectedEnd;
      const actions: PillAction[] = [];
      if (end) actions.push({ label: "Move this end", onClick: () => store.moveSelectedEnd() });
      actions.push({ label: "Remove", onClick: () => store.removeSelectedWire() });
      return {
        wire: w.id,
        end,
        content: <BenchPill title={`${circuit.describe(w.a)} → ${circuit.describe(w.b)}`} actions={actions} />,
      };
    }
    return null;
  }, [snap.selectedPart, snap.selectedWire, snap.selectedEnd, circuit, store, free]);

  return (
    <Bench3D
      parts={parts}
      placementOf={placementOf}
      wires={snap.wires}
      view={view}
      covered={covered}
      live={live}
      hands={hands}
      pinLook={pinLook}
      selectedPart={snap.selectedPart}
      selectedWire={snap.selectedWire}
      focus={snap.hint ? { at: snap.hint.focus, n: snap.hint.n } : null}
      topView={snap.topView}
      wheelZoom={wheelZoom}
      onPlainWheel={onPlainWheel}
      onHover={onHover}
      pill={pill}
    />
  );
}
