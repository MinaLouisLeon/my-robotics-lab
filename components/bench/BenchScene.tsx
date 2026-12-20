"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { bbLocalHoles, footprint, HOME, MAT, partLocalPins, unoLocalSockets, type Placement, type Vec3 } from "@/lib/bench/layout";
import type { PinRef } from "@/lib/sim/circuit";
import { useBench, type BenchStore } from "./benchStore";
import Mat from "./scene/Mat";
import Studio from "./scene/Studio";
import UnoModel from "./scene/UnoModel";
import BreadboardModel from "./scene/BreadboardModel";
import PartModel, { type PartActions } from "./scene/PartModel";
import { usePartLook, useUnoLook, type Runner } from "./runner";
import Pin, { type PinLook } from "./scene/Pin";
import Wires from "./scene/Wires";

/** The pin under the pointer and where it is on screen. */
/** What the pointer is over, for the page's tooltip: a pin, or a wire. */
export type HoverInfo = ({ ref: PinRef } | { wire: string }) & { x: number; y: number } | null;

// framed so the breadboard (left) and the far modules (right) both fit at the start
const TARGET: Vec3 = [MAT.center[0] - 1.5, 0, 0.5];
const VIEW_3D: Vec3 = [MAT.center[0] - 3, 15.5, 17.5];
const VIEW_TOP: Vec3 = [MAT.center[0] - 1.5, 29, 0.51];
const HOLE_HIT: Vec3 = [0.2, 0.3, 0.2];
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const DRAG_START_PX = 4; // a press that moves less than this is a click (select), not a drag

/** Moves the camera when "Top view" is switched. */
function CameraRig({ top }: { top: boolean }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const c = controls as unknown as OrbitControlsImpl | null;
    camera.position.set(...(top ? VIEW_TOP : VIEW_3D));
    if (c) {
      c.target.set(...TARGET);
      c.update();
    } else camera.lookAt(...TARGET);
  }, [top, camera, controls]);
  return null;
}

/**
 * "Show me": glide the camera so the hinted pins are in the middle of the view. It slides
 * (target and camera move together), so the angle the student chose is kept.
 */
function FocusRig({ hint }: { hint: { focus: Vec3; n: number } | null }) {
  const get = useThree((s) => s.get);
  const goal = useRef<{ to: THREE.Vector3; left: number } | null>(null);
  const n = hint?.n;
  const fx = hint?.focus[0];
  const fz = hint?.focus[2];
  useEffect(() => {
    if (n === undefined || fx === undefined || fz === undefined) return;
    goal.current = { to: new THREE.Vector3(fx, 0, fz), left: 0.7 };
  }, [n, fx, fz]);
  useFrame((_, dt) => {
    const g = goal.current;
    const c = get().controls as unknown as OrbitControlsImpl | null;
    if (!g || !c) return;
    const k = Math.min(1, dt / Math.max(g.left, dt)); // reach the goal as the time runs out
    const step = g.to.clone().sub(c.target).multiplyScalar(k);
    c.target.add(step);
    c.object.position.add(step);
    c.update();
    g.left -= dt;
    if (g.left <= 0) goal.current = null;
  });
  return null;
}

/** Wheel zooms only with Ctrl held (or a trackpad pinch), so plain scrolling still scrolls the page. */
export function CtrlWheelZoom({ always, onPlainWheel }: { always: boolean; onPlainWheel: () => void }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host) return;
    const onWheel = (e: WheelEvent) => {
      if (always || e.ctrlKey) {
        e.preventDefault(); // stop the browser zooming the page on Ctrl+wheel
        return;
      }
      e.stopPropagation(); // never reaches the canvas: OrbitControls does not zoom, the page scrolls
      onPlainWheel();
    };
    host.addEventListener("wheel", onWheel, { capture: true, passive: false });
    return () => host.removeEventListener("wheel", onWheel, { capture: true });
  }, [gl, always, onPlainWheel]);
  return null;
}

/** A flat yellow frame round the selected part. */
function SelectionFrame({ w, d }: { w: number; d: number }) {
  const t = 0.06;
  const m = 0.25;
  const W = w + m * 2;
  const D = d + m * 2;
  const bars: [Vec3, Vec3][] = [
    [[0, 0, -D / 2], [W + t, 0.02, t]],
    [[0, 0, D / 2], [W + t, 0.02, t]],
    [[-W / 2, 0, 0], [t, 0.02, D]],
    [[W / 2, 0, 0], [t, 0.02, D]],
  ];
  return (
    <group position={[0, 0.03, 0]}>
      {bars.map(([p, s], i) => (
        <mesh key={i} position={p}>
          <boxGeometry args={s} />
          <meshBasicMaterial color="#f5c518" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A module showing what the running sketch makes it do; redraws only when its own look changes. */
function LivePart({ runner, id, partId }: { runner: Runner; id: string; partId: string }) {
  const look = usePartLook(runner, id);
  const actions = useMemo<PartActions>(
    () => ({
      press: (down) => runner.press(id, down),
      turn: (p) => runner.turn(id, p),
      knob: () => runner.knobOf(id),
    }),
    [runner, id],
  );
  return <PartModel partId={partId} look={look} actions={actions} />;
}

function LiveUno({ runner, pins }: { runner: Runner; pins: React.ReactNode }) {
  const uno = useUnoLook(runner);
  return <UnoModel lit={uno.l} tx={uno.tx} pins={pins} />;
}

/** Keeps a part's footprint on the mat. */
function clampToMat(partId: string, at: Placement, x: number, z: number): [number, number] {
  const f = footprint(partId);
  const across = at.rot % 2 === 1;
  const hw = (across ? f.d : f.w) / 2;
  const hd = (across ? f.w : f.d) / 2;
  const minX = MAT.center[0] - MAT.w / 2 + hw;
  const maxX = MAT.center[0] + MAT.w / 2 - hw;
  const minZ = MAT.center[2] - MAT.d / 2 + hd;
  const maxZ = MAT.center[2] + MAT.d / 2 - hd;
  return [Math.min(maxX, Math.max(minX, x)), Math.min(maxZ, Math.max(minZ, z))];
}

/**
 * A part on the bench at its placement. Press and drag to move it (the camera holds still
 * meanwhile); a press without moving selects it.
 */
function Placed({
  id,
  partId,
  at,
  selected,
  store,
  children,
}: {
  id: string;
  partId: string;
  at: Placement;
  selected: boolean;
  store: BenchStore;
  children: React.ReactNode;
}) {
  const get = useThree((s) => s.get);
  // read at event time: the camera must hold still while a part is dragged
  const orbit = (on: boolean) => {
    const c = get().controls as unknown as OrbitControlsImpl | null;
    if (c) c.enabled = on;
  };
  const drag = useRef<{ dx: number; dz: number; sx: number; sy: number; moved: boolean } | null>(null);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const f = footprint(partId);

  const end = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    orbit(true);
    document.body.style.cursor = "grab";
    if (d.moved) store.endDrag();
    // a press that did not move selects the part in onClick below: a pin's click stops there
    // first, so clicking a breadboard hole never clears the wire being made
  };

  return (
    <group
      position={[at.x, 0, at.z]}
      rotation={[0, (at.rot * Math.PI) / 2, 0]}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!e.ray.intersectPlane(FLOOR, hit)) return;
        drag.current = { dx: at.x - hit.x, dz: at.z - hit.z, sx: e.clientX, sy: e.clientY, moved: false };
        orbit(false);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        e.stopPropagation();
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_START_PX) return;
        if (!d.moved) {
          d.moved = true;
          (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
          store.selectPart(id);
          document.body.style.cursor = "grabbing";
        }
        if (!e.ray.intersectPlane(FLOOR, hit)) return;
        const [x, z] = clampToMat(partId, at, hit.x + d.dx, hit.z + d.dz);
        store.movePart(id, x, z);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => {
        e.stopPropagation(); // the mat underneath must not see it and deselect
        if (e.delta < DRAG_START_PX) store.selectPart(id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!drag.current) document.body.style.cursor = "grab";
      }}
      onPointerOut={() => {
        if (!drag.current) document.body.style.cursor = "";
      }}
    >
      {children}
      {selected && <SelectionFrame w={f.w} d={f.d} />}
    </group>
  );
}

export default function BenchScene({
  store,
  runner,
  onHover,
  wheelZoom,
  onPlainWheel,
}: {
  store: BenchStore;
  runner: Runner;
  onHover: (h: HoverInfo) => void;
  /** Zoom with the plain wheel (full screen); otherwise only Ctrl+wheel zooms. */
  wheelZoom: boolean;
  onPlainWheel: () => void;
}) {
  const snap = useBench(store);
  const controls = useRef<OrbitControlsImpl>(null);
  const { pending, issues } = snap;

  // a new lookup whenever any part moves: the wires redraw from it
  const lookup = useMemo(
    () => ({
      partOf: (inst: string) => snap.parts.find((p) => p.id === inst)?.partId,
      placementOf: (inst: string) => snap.parts.find((p) => p.id === inst)?.at ?? HOME.uno,
    }),
    [snap.parts],
  );
  const wired = useMemo(() => new Set(snap.wires.flatMap((w) => [w.a, w.b])), [snap.wires]);
  const problem = useMemo(() => new Set(issues.filter((i) => i.level === "error").flatMap((i) => i.pins)), [issues]);

  // breadboard holes (passed a hit size) skip the "target" ring: 400 rings at once is just noise
  const hinted = useMemo(() => new Set(snap.hint?.pins ?? []), [snap.hint]);
  const lookOf = (r: PinRef, hole: boolean): PinLook =>
    pending === r
      ? "pending"
      : problem.has(r)
        ? "problem"
        : hinted.has(r) && !wired.has(r)
          ? "hint"
          : wired.has(r)
            ? "wired"
            : pending && !hole
              ? "target"
              : "idle";

  const pin = (r: PinRef, pos: Vec3, hit?: Vec3) => (
    <Pin key={r} pos={pos} hit={hit} look={lookOf(r, hit !== undefined)} passPress={hit !== undefined} onClick={() => store.clickPin(r)} onHover={(h) => onHover(h ? { ref: r, ...h } : null)} />
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") store.cancel();
      if (e.key === "Delete" || e.key === "Backspace") store.removeSelected();
      if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey) {
        const id = store.getSnapshot().selectedPart;
        if (id) store.rotatePart(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store]);

  const unoPins = useMemo(() => unoLocalSockets().filter((s) => s.clickable && s.id), []);
  const holes = useMemo(() => bbLocalHoles(), []);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.98 }}
      camera={{ position: VIEW_3D, fov: 38, near: 0.1, far: 300 }}
      onPointerMissed={() => store.cancel()}
    >
      <color attach="background" args={["#ece8df"]} />
      <Studio />
      <Mat onMiss={() => store.cancel()} />
      {snap.parts.map((p) => (
        <Placed key={p.id} id={p.id} partId={p.partId} at={p.at} selected={snap.selectedPart === p.id} store={store}>
          {p.partId === "uno" ? (
            <LiveUno runner={runner} pins={unoPins.map((s) => pin(`${p.id}:${s.id}` as PinRef, s.pos))} />
          ) : p.partId === "breadboard" ? (
            <BreadboardModel pins={holes.map((h) => pin(`${p.id}:${h.id}` as PinRef, h.pos, HOLE_HIT))} />
          ) : (
            <>
              <LivePart runner={runner} id={p.id} partId={p.partId} />
              {partLocalPins(p.partId).map((s) => pin(`${p.id}:${s.id}` as PinRef, s.pos))}
            </>
          )}
        </Placed>
      ))}
      <Wires
        wires={snap.wires}
        lookup={lookup}
        selected={snap.selectedWire}
        onSelect={(id) => store.selectWire(id)}
        onHover={(id, h) => onHover(h ? { wire: id, ...h } : null)}
      />
      <OrbitControls
        ref={controls}
        makeDefault
        target={TARGET}
        enableDamping
        minDistance={6}
        maxDistance={60}
        maxPolarAngle={Math.PI / 2.15}
        enableRotate={!snap.topView}
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      />
      <CtrlWheelZoom always={wheelZoom} onPlainWheel={onPlainWheel} />
      <CameraRig top={snap.topView} />
      <FocusRig hint={snap.hint} />
    </Canvas>
  );
}
