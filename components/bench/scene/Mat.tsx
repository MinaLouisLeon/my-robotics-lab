"use client";

import { useMemo } from "react";
import { MAT } from "@/lib/bench/layout";
import { makeMatTexture } from "./textures";

export default function Mat({ onMiss }: { onMiss: () => void }) {
  const tex = useMemo(() => makeMatTexture(), []);
  return (
    <group>
      {/* the table under the mat */}
      <mesh position={[MAT.center[0], -0.6, MAT.center[2]]} receiveShadow>
        <boxGeometry args={[MAT.w + 30, 1, MAT.d + 24]} />
        <meshStandardMaterial color="#d8cdb9" roughness={0.85} />
      </mesh>
      <mesh
        position={[MAT.center[0], -0.05, MAT.center[2]]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onMiss();
        }}
      >
        <boxGeometry args={[MAT.w, 0.1, MAT.d]} />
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
