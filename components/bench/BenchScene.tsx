"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { MAT, partPins, unoSockets } from "@/lib/bench/layout";
import { getPart } from "@/lib/sim/parts";
import type { PinRef } from "@/lib/sim/circuit";
import { useBench, type BenchStore } from "./benchStore";
import Mat from "./scene/Mat";
import UnoModel from "./scene/UnoModel";
import PartModel, { type PartLook } from "./scene/PartModel";
import Pin, { type PinLook } from "./scene/Pin";

/** The pin under the pointer and where it is on screen. */
export type HoverInfo = { ref: PinRef; x: number; y: number } | null;
import Wires from "./scene/Wires";

const TARGET: [number, number, number] = [MAT.center[0], 0, 0];
const VIEW_3D: [number, number, number] = [MAT.center[0] - 2, 13, 14.5];
const VIEW_TOP: [number, number, number] = [MAT.center[0], 26, 0.01];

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

export default function BenchScene({ store, looks, onHover }: { store: BenchStore; looks?: Record<string, PartLook>; onHover: (h: HoverInfo) => void }) {
  const snap = useBench(store);
  const controls = useRef<OrbitControlsImpl>(null);
  const { pending, issues } = snap;

  const partOf = useCallback((inst: string) => snap.parts.find((p) => p.id === inst)?.partId, [snap.parts]);
  const wired = useMemo(() => new Set(snap.wires.flatMap((w) => [w.a, w.b])), [snap.wires]);
  const problem = useMemo(() => new Set(issues.filter((i) => i.level === "error").flatMap((i) => i.pins)), [issues]);

  const lookOf = (r: PinRef): PinLook =>
    pending === r ? "pending" : problem.has(r) ? "problem" : wired.has(r) ? "wired" : pending ? "target" : "idle";

  const pin = (r: PinRef, pos: [number, number, number]) => (
    <Pin key={r} pos={pos} look={lookOf(r)} onClick={() => store.clickPin(r)} onHover={(h) => onHover(h ? { ref: r, ...h } : null)} />
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") store.cancel();
      if ((e.key === "Delete" || e.key === "Backspace") && !(e.target instanceof HTMLInputElement)) store.removeSelectedWire();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store]);

  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: VIEW_3D, fov: 38, near: 0.1, far: 300 }} onPointerMissed={() => store.cancel()}>
      <color attach="background" args={["#d9d2c3"]} />
      <hemisphereLight args={["#ffffff", "#9a8f7a", 0.7]} />
      <directionalLight
        position={[8, 22, 10]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0004}
      />
      <Mat onMiss={() => store.cancel()} />
      {snap.parts.map((p) =>
        p.partId === "uno" ? (
          <UnoModel key={p.id} lit={looks?.uno?.brightness === 1} pins={unoSockets().filter((s) => s.clickable && s.id).map((s) => pin(`${p.id}:${s.id}` as PinRef, s.pos))} />
        ) : (
          <PartModel
            key={p.id}
            partId={p.partId}
            name={getPart(p.partId).name}
            look={looks?.[p.id] ?? {}}
            pins={partPins(p.id, p.partId).map((s) => pin(s.ref, s.pos))}
          />
        ),
      )}
      <Wires wires={snap.wires} partOf={partOf} selected={snap.selectedWire} onSelect={(id) => store.selectWire(id)} />
      <OrbitControls
        ref={controls}
        makeDefault
        target={TARGET}
        enableDamping
        minDistance={6}
        maxDistance={60}
        maxPolarAngle={Math.PI / 2.15}
        enableRotate={!snap.topView}
      />
      <CameraRig top={snap.topView} />
    </Canvas>
  );
}
