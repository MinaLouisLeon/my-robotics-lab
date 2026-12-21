"use client";

// The one bench engine (plan W11, step B3): the course page and the assembly page both draw their bench with this.
// Parts lie on the mat (drag to move, R to turn) or sit plugged into a breadboard (they follow it); pins take clicks;
// jumper wires join them; the camera turns, zooms, looks straight down, and glides to "Show me" pins.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { PinRef } from "../../lib/sim/circuit";
import { getPart } from "../../lib/sim/parts";
import "../../lib/sim/robotParts";
import type { Placement, Vec3, WireRole } from "../../lib/bench/layout";
import { plugFrame } from "../../lib/bench/robotLayout";
import { benchPinSpots, footprintOf, localPins, type BenchPart } from "../../lib/bench/pins";
import type { BenchLive } from "./live";
import Mat from "./scene/Mat";
import Studio from "./scene/Studio";
import Pin, { type PinLook } from "./scene/Pin";
import Wires from "./scene/Wires";
import { routeBench } from "../../lib/bench/benchRoutes";
import AnyPart from "./scene/AnyPart";

/** What the pointer is over, for the page's tooltip: a pin, a wire, or a part. */
export type HoverInfo = (({ ref: PinRef } | { wire: string } | { part: string; text?: string }) & { x: number; y: number }) | null;

export interface BenchView {
  /** The mat: size and centre. */
  mat: { w: number; d: number; center: Vec3 };
  target: Vec3;
  view3d: Vec3;
  top: Vec3;
  minDistance: number;
  maxDistance: number;
  zoomSpeed?: number;
}

export interface WireView {
  id: string;
  a: PinRef;
  b: PinRef;
  role: WireRole;
  index: number;
}

const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const DRAG_START_PX = 4; // a press that moves less than this is a click (select), not a drag
const HOLE_HIT: Vec3 = [0.2, 0.3, 0.2];

/** Moves the camera when "Top view" is switched. */
function CameraRig({ top, view }: { top: boolean; view: BenchView }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const c = controls as unknown as OrbitControlsImpl | null;
    camera.position.set(...(top ? view.top : view.view3d));
    if (c) {
      c.target.set(...view.target);
      c.update();
    } else camera.lookAt(...view.target);
  }, [top, camera, controls, view]);
  return null;
}

/**
 * "Show me": glide the camera so the hinted pins are in the middle of the view. It slides (target and camera move
 * together), so the angle the student chose is kept.
 */
function FocusRig({ focus }: { focus: { at: Vec3; n: number } | null }) {
  const get = useThree((s) => s.get);
  const goal = useRef<{ to: THREE.Vector3; left: number } | null>(null);
  const n = focus?.n;
  const fx = focus?.at[0];
  const fz = focus?.at[2];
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

/** Keeps a part's footprint on the mat. */
function clampToMat(mat: BenchView["mat"], partId: string, at: Placement, x: number, z: number): [number, number] {
  const f = footprintOf(partId);
  const across = at.rot % 2 === 1;
  const hw = (across ? f.d : f.w) / 2;
  const hd = (across ? f.w : f.d) / 2;
  const minX = mat.center[0] - mat.w / 2 + hw;
  const maxX = mat.center[0] + mat.w / 2 - hw;
  const minZ = mat.center[2] - mat.d / 2 + hd;
  const maxZ = mat.center[2] + mat.d / 2 - hd;
  return [Math.min(maxX, Math.max(minX, x)), Math.min(maxZ, Math.max(minZ, z))];
}

/** The page's hands on the bench. Leave out what the page does not allow. */
export interface BenchHands {
  onPin?: (r: PinRef) => void;
  /** Drag a part (a lying one) to x / z. */
  onMove?: (id: string, x: number, z: number) => void;
  onDragEnd?: () => void;
  onSelectPart?: (id: string | null) => void;
  onSelectWire?: (id: string | null) => void;
  /** A click on the empty mat (or nothing): cancel what is half done. */
  onMiss?: () => void;
  /** A hovering part clicked: plug it in. */
  onPlug?: (id: string) => void;
  /** Parts plugged into a breadboard can be dragged too (they come out of their holes). */
  liftPlugged?: boolean;
  /** Keys: Esc, Delete / Backspace, R. */
  onKey?: (key: "cancel" | "delete" | "rotate") => void;
}

/**
 * A part on the bench at its placement. Press and drag to move it (the camera holds still meanwhile); a press
 * without moving selects it.
 */
function Placed({
  id,
  partId,
  at,
  selected,
  mat,
  hands,
  onHover,
  pose,
  children,
}: {
  id: string;
  partId: string;
  at: Placement;
  /** A plugged part: where its legs put it (instead of `at`). */
  pose?: { center: Vec3; theta: number };
  selected: boolean;
  mat: BenchView["mat"];
  hands: BenchHands;
  onHover: (h: HoverInfo) => void;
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
  const f = footprintOf(partId);
  const movable = !!hands.onMove;

  const end = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    orbit(true);
    document.body.style.cursor = "grab";
    if (d.moved) hands.onDragEnd?.();
  };

  const cx = pose ? pose.center[0] : at.x;
  const cz = pose ? pose.center[2] : at.z;
  return (
    <group
      position={pose ? pose.center : [at.x, 0, at.z]}
      rotation={[0, pose ? pose.theta : (at.rot * Math.PI) / 2, 0]}
      onPointerDown={(e) => {
        if (e.button !== 0 || !movable) return;
        e.stopPropagation();
        if (!e.ray.intersectPlane(FLOOR, hit)) return;
        drag.current = { dx: cx - hit.x, dz: cz - hit.z, sx: e.clientX, sy: e.clientY, moved: false };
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
          hands.onSelectPart?.(id);
          document.body.style.cursor = "grabbing";
        }
        if (!e.ray.intersectPlane(FLOOR, hit)) return;
        const [x, z] = clampToMat(mat, partId, at, hit.x + d.dx, hit.z + d.dz);
        hands.onMove?.(id, x, z);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => {
        e.stopPropagation(); // the mat underneath must not see it and deselect
        if (e.delta < DRAG_START_PX) hands.onSelectPart?.(id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!drag.current && movable) document.body.style.cursor = "grab";
        onHover({ part: id, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
      }}
      onPointerOut={() => {
        if (!drag.current) document.body.style.cursor = "";
        onHover(null);
      }}
    >
      {children}
      {selected && <SelectionFrame w={f.w} d={f.d} />}
    </group>
  );
}

/** A small part waiting to be plugged in: it hovers over its holes; a click drops it in. */
function Floating({ part, placementOf, live, onPlug, onHover }: { part: BenchPart; placementOf: (id: string) => Placement; live: BenchLive; onPlug?: (id: string) => void; onHover: (h: HoverInfo) => void }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.position.y = 1.6 + Math.sin(clock.elapsedTime * 2.4) * 0.25;
  });
  const frame = part.plug ? plugFrame(part as Parameters<typeof plugFrame>[0], placementOf(part.plug.board)) : null;
  if (!frame) return null;
  return (
    <group position={frame.center} rotation={[0, frame.theta, 0]}>
      <group
        ref={g}
        onClick={(e) => {
          e.stopPropagation();
          onPlug?.(part.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover({ part: part.id, text: `Click to plug in: ${getPart(part.partId).name}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover(null);
        }}
      >
        <AnyPart id={part.id} partId={part.partId} legs={frame.legs} live={live} />
      </group>
    </group>
  );
}

export default function Bench3D({
  parts,
  placementOf,
  wires,
  view,
  live,
  hands = {},
  pinLook,
  covered,
  floating = [],
  selectedPart = null,
  selectedWire = null,
  focus = null,
  topView,
  wheelZoom,
  onPlainWheel,
  onHover,
  pill = null,
}: {
  parts: readonly BenchPart[];
  placementOf: (id: string) => Placement;
  wires: readonly WireView[];
  view: BenchView;
  live: BenchLive;
  hands?: BenchHands;
  /** How a pin looks (wired, hinted, waiting…). `hole`: a breadboard hole. */
  pinLook: (r: PinRef, hole: boolean) => PinLook;
  /** Pins a shield sits on: not drawn. */
  covered?: (r: PinRef) => boolean;
  /** Parts hovering over their holes, waiting to be plugged in. */
  floating?: readonly BenchPart[];
  selectedPart?: string | null;
  selectedWire?: string | null;
  /** "Show me": the camera glides here (a new n each time). */
  focus?: { at: Vec3; n: number } | null;
  topView: boolean;
  /** Zoom with the plain wheel (full screen); otherwise only Ctrl+wheel zooms. */
  wheelZoom: boolean;
  onPlainWheel: () => void;
  onHover: (h: HoverInfo) => void;
  /** The pill over the selection: over a part, over a wire's middle, or over one of its ends. */
  pill?: { part?: string; wire?: string; end?: PinRef | null; content: ReactNode } | null;
}) {
  const spots = useMemo(() => benchPinSpots(parts, placementOf, covered), [parts, placementOf, covered]);
  const spotOf = useMemo(() => new Map(spots.map((s) => [s.ref, s.pos])), [spots]);

  // Wires are routed when nothing is being dragged (plan W12): while a part or board moves, the wires it carries
  // stretch straight from their ends; when it is let go, every wire is routed again around everything.
  const [dragging, setDragging] = useState(false);
  const [settled, setSettled] = useState({ parts, placementOf });
  if (!dragging && (settled.parts !== parts || settled.placementOf !== placementOf)) setSettled({ parts, placementOf });
  const settledSpotOf = useMemo(
    () => new Map(benchPinSpots(settled.parts, settled.placementOf, covered).map((s) => [s.ref, s.pos])),
    [settled, covered],
  );
  // flat on the breadboards, low around the parts and boards on the mat, never under a plugged part (W11 B4, W12)
  const routes = useMemo(
    () => routeBench({ parts: settled.parts, placementOf: settled.placementOf, wires, pin: (r) => settledSpotOf.get(r) ?? null, mat: view.mat }),
    [settled, wires, settledSpotOf, view.mat],
  );
  // a new lookup whenever any part moves: the wires redraw from it
  const lookup = useMemo(
    () => ({
      partOf: (i: string) => parts.find((p) => p.id === i)?.partId,
      placementOf,
      position: (r: PinRef) => spotOf.get(r) ?? null,
      path: (id: string) => {
        const r = routes.get(id);
        if (!r || !dragging) return r;
        // during a drag: the routed path only while both ends are still where it was routed
        const w = wires.find((x) => x.id === id);
        const same = (p: PinRef) => {
          const a = spotOf.get(p);
          const b = settledSpotOf.get(p);
          return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
        };
        return w && same(w.a) && same(w.b) ? r : undefined;
      },
    }),
    [parts, placementOf, spotOf, routes, dragging, wires, settledSpotOf],
  );
  // the bench's hands, plus knowing when a drag starts and ends (the wires wait for the drop)
  const handsX = useMemo<BenchHands>(
    () => ({
      ...hands,
      onMove: hands.onMove
        ? (id, x, z) => {
            setDragging(true);
            hands.onMove!(id, x, z);
          }
        : undefined,
      onDragEnd: () => {
        setDragging(false);
        hands.onDragEnd?.();
      },
    }),
    [hands],
  );

  // where a wire was last clicked: its pill floats there
  const [wireClick, setWireClick] = useState<{ id: string; at: Vec3 } | null>(null);
  // where the pill floats: just above the selected part, the wire's end, or where the wire was clicked (its middle
  // when it was picked another way)
  const pillAt = useMemo<Vec3 | null>(() => {
    if (!pill) return null;
    if (pill.end) {
      const p = spotOf.get(pill.end);
      return p ? [p[0], p[1] + 0.5, p[2]] : null;
    }
    if (pill.wire && wireClick?.id === pill.wire) return [wireClick.at[0], wireClick.at[1] + 0.4, wireClick.at[2]];
    if (pill.wire) {
      const path = routes.get(pill.wire);
      const w = wires.find((x) => x.id === pill.wire);
      const mid = path?.length ? path[Math.floor(path.length / 2)] : null;
      if (mid) return [mid[0], mid[1] + 0.5, mid[2]];
      const a = w && spotOf.get(w.a);
      const b = w && spotOf.get(w.b);
      return a && b ? [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.5, (a[2] + b[2]) / 2] : null;
    }
    const part = pill.part ? parts.find((p) => p.id === pill.part) : undefined;
    if (!part) return null;
    const f = footprintOf(part.partId);
    if (part.plug) {
      const frame = plugFrame(part as Parameters<typeof plugFrame>[0], placementOf(part.plug.board));
      return frame ? [frame.center[0], frame.center[1] + 1.2, frame.center[2]] : null;
    }
    const at = placementOf(part.on ?? part.id);
    return [at.x, f.h + 0.5, at.z];
  }, [pill, wireClick, spotOf, routes, wires, parts, placementOf]);

  const shieldOf = useMemo(() => new Map(parts.filter((p) => p.on && p.partId === "tft").map((p) => [p.on!, p.id])), [parts]);

  useEffect(() => {
    const onKey = hands.onKey;
    if (!onKey) return;
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") onKey("cancel");
      if (e.key === "Delete" || e.key === "Backspace") onKey("delete");
      if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey) onKey("rotate");
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [hands.onKey]);

  const pin = (r: PinRef, pos: Vec3, hole: boolean) => (
    <Pin
      key={r}
      pos={pos}
      hit={hole ? HOLE_HIT : undefined}
      look={pinLook(r, hole)}
      passPress={hole}
      onClick={() => hands.onPin?.(r)}
      onHover={(h) => onHover(h ? { ref: r, ...h } : null)}
    />
  );

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.98 }}
      camera={{ position: view.view3d, fov: 38, near: 1, far: 400 }}
      onPointerMissed={() => hands.onMiss?.()}
    >
      <color attach="background" args={["#ece8df"]} />
      <Studio />
      <Mat onMiss={() => hands.onMiss?.()} area={view.mat} />
      {parts.map((p) => {
        if (p.on) return null; // a shield is drawn with its board
        if (p.plug) {
          const frame = plugFrame(p as Parameters<typeof plugFrame>[0], placementOf(p.plug.board));
          if (!frame) return null;
          if (hands.liftPlugged)
            return (
              <Placed key={p.id} id={p.id} partId={p.partId} at={{ x: frame.center[0], z: frame.center[2], rot: 0 }} pose={frame} selected={selectedPart === p.id} mat={view.mat} hands={handsX} onHover={onHover}>
                <AnyPart id={p.id} partId={p.partId} legs={frame.legs} live={live} />
              </Placed>
            );
          return (
            <group
              key={p.id}
              position={frame.center}
              rotation={[0, frame.theta, 0]}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHover({ part: p.id, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
              }}
              onPointerOut={() => onHover(null)}
            >
              <AnyPart id={p.id} partId={p.partId} legs={frame.legs} live={live} />
            </group>
          );
        }
        const at = placementOf(p.id);
        const hole = p.partId.startsWith("breadboard");
        const pins = localPins(p.partId).filter((l) => !covered?.(`${p.id}:${l.id}` as PinRef));
        return (
          <Placed key={p.id} id={p.id} partId={p.partId} at={at} selected={selectedPart === p.id} mat={view.mat} hands={handsX} onHover={onHover}>
            <AnyPart id={p.id} partId={p.partId} live={live} tftId={shieldOf.get(p.id)} />
            {pins.map((l) => pin(`${p.id}:${l.id}` as PinRef, l.pos, hole))}
          </Placed>
        );
      })}
      {floating.map((p) => (
        <Floating key={p.id} part={p} placementOf={placementOf} live={live} onPlug={hands.onPlug} onHover={onHover} />
      ))}
      <Wires
        wires={wires as WireView[]}
        lookup={lookup}
        selected={selectedWire}
        onSelect={(id, at) => {
          setWireClick({ id, at });
          hands.onSelectWire?.(id);
        }}
        onHover={(id, h) => onHover(h ? { wire: id, ...h } : null)}
      />
      <OrbitControls
        makeDefault
        target={view.target}
        enableDamping
        minDistance={view.minDistance}
        maxDistance={view.maxDistance}
        zoomSpeed={view.zoomSpeed ?? 1}
        maxPolarAngle={Math.PI / 2.15}
        enableRotate={!topView}
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      />
      <CtrlWheelZoom always={wheelZoom} onPlainWheel={onPlainWheel} />
      {pill && pillAt && (
        <Html position={pillAt} zIndexRange={[30, 0]} style={{ transform: "translate(-50%, -100%)", pointerEvents: "none" }}>
          {pill.content}
        </Html>
      )}
      <CameraRig top={topView} view={view} />
      <FocusRig focus={focus} />
    </Canvas>
  );
}
