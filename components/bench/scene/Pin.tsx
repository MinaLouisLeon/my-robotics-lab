"use client";

import { useState } from "react";
import type { Vec3 } from "@/lib/bench/layout";

export type PinLook = "idle" | "pending" | "target" | "wired" | "problem";

const RING: Record<PinLook, string | null> = {
  idle: null,
  pending: "#f5c518",
  target: "#f5c518",
  wired: null,
  problem: "#ff5a4a",
};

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
      >
        <boxGeometry args={hit} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {ring && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.1, 0.16, 24]} />
          <meshBasicMaterial color={ring} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
