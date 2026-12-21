"use client";

import { useMemo } from "react";
import { MAT, type Vec3 } from "../../../lib/bench/layout";
import { makeMatTexture } from "./textures";

/** `area`: the mat's size and centre; the course bench's MAT when not given. */
export default function Mat({ onMiss, area = MAT }: { onMiss: () => void; area?: { w: number; d: number; center: Vec3 } }) {
  const tex = useMemo(() => makeMatTexture(area), [area]);
  return (
    <group>
      {/* the table under the mat */}
      <mesh position={[area.center[0], -0.6, area.center[2]]} receiveShadow>
        <boxGeometry args={[area.w + 30, 1, area.d + 24]} />
        <meshStandardMaterial color="#d8cdb9" roughness={0.85} />
      </mesh>
      <mesh
        position={[area.center[0], -0.05, area.center[2]]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onMiss();
        }}
      >
        <boxGeometry args={[area.w, 0.1, area.d]} />
        <meshStandardMaterial attach="material-0" color="#97a29d" />
        <meshStandardMaterial attach="material-1" color="#97a29d" />
        <meshStandardMaterial attach="material-2" map={tex} roughness={0.92} envMapIntensity={0.4} />
        <meshStandardMaterial attach="material-3" color="#97a29d" />
        <meshStandardMaterial attach="material-4" color="#97a29d" />
        <meshStandardMaterial attach="material-5" color="#97a29d" />
      </mesh>
    </group>
  );
}
