"use client";

import { useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { Vec3 } from "../../../lib/bench/layout";

export type PinLook = "idle" | "pending" | "target" | "wired" | "problem" | "hint";

const RING: Record<PinLook, string | null> = {
  idle: null,
  pending: "#f5c518",
  target: "#f5c518",
  wired: null,
  problem: "#ff5a4a",
  hint: null, // drawn by HintPulse
};

/** Markers are only drawn: the pointer goes through them to the pin's own hit box. */
const noHit = () => null;

/**
 * The invisible hit boxes: one material and one geometry per size for all ~500 pins.
 * `visible: false` on the material means three.js never draws them (no draw call each),
 * while raycasting, which ignores material visibility, still finds them for clicks.
 */
const HIT_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });
const hitGeometries = new Map<string, THREE.BoxGeometry>();
function hitGeometry(size: Vec3): THREE.BoxGeometry {
  const key = size.join(",");
  let g = hitGeometries.get(key);
  if (!g) hitGeometries.set(key, (g = new THREE.BoxGeometry(...size)));
  return g;
}

/** "Show me": a bright ring that grows and fades over a pin, again and again. */
function HintPulse() {
  const ring = useRef<THREE.Mesh>(null);
  const dot = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * 1.3) % 1;
    if (ring.current) {
      ring.current.scale.setScalar(1 + t * 2.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }
    if (dot.current) dot.current.position.y = 0.55 + Math.sin(clock.elapsedTime * 5) * 0.08;
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} raycast={noHit}>
        <ringGeometry args={[0.1, 0.17, 32]} />
        <meshBasicMaterial color="#ff8a00" toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} raycast={noHit}>
        <ringGeometry args={[0.12, 0.17, 32]} />
        <meshBasicMaterial color="#ff8a00" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {/* a small arrow above the pin: easy to spot from far away */}
      <mesh ref={dot} rotation={[Math.PI, 0, 0]} raycast={noHit}>
        <coneGeometry args={[0.12, 0.3, 16]} />
        <meshBasicMaterial color="#ff8a00" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Reports where the pointer is over a pin, so the page can draw a tooltip there. */
export type PinHover = (info: { x: number; y: number } | null) => void;

/** A clickable pin end: a socket on the Uno or the tip of a male pin on a part. */
export default function Pin({
  pos,
  look,
  onClick,
  onHover,
  hit = [0.24, 0.5, 0.3],
  passPress = false,
}: {
  pos: Vec3;
  look: PinLook;
  onClick: () => void;
  onHover: PinHover;
  /** Size of the invisible hit box. Breadboard holes need a smaller one: rows are one pitch apart. */
  hit?: Vec3;
  /** Let a press through to the part, so a board covered in holes can still be dragged from anywhere. */
  passPress?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const ring = hover ? "#f5c518" : RING[look];
  return (
    <group position={pos}>
      {/* generous invisible hit area: pins are only 2.54 mm apart */}
      <mesh
        geometry={hitGeometry(hit)}
        material={HIT_MATERIAL}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
          onHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
        }}
        onPointerMove={(e) => onHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "";
          onHover(null);
        }}
        // pressing a module's pin must not start dragging the module
        onPointerDown={(e) => {
          if (!passPress) e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      />
      {look === "hint" && <HintPulse />}
      {ring && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noHit}>
          <ringGeometry args={[0.1, 0.16, 24]} />
          <meshBasicMaterial color={ring} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
