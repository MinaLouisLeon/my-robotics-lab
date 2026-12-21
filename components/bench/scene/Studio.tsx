"use client";

import { useEffect, useMemo } from "react";
import { Environment } from "@react-three/drei";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Studio lighting for the bench, all made in code (nothing downloaded):
 * - a soft room reflected in every surface, so metal (pins, USB shell, crystal) shines
 *   instead of rendering black, and plastic and solder mask get gentle highlights;
 * - a warm key light that casts the shadows, a cool fill from the other side and a rim light
 *   from behind that picks out edges.
 */
export default function Studio() {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pmrem.fromScene(room, 0.03).texture;
    room.dispose();
    pmrem.dispose();
    return tex;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);

  return (
    <>
      <Environment map={env} environmentIntensity={0.75} />
      <hemisphereLight args={["#ffffff", "#b9b2a6", 0.55]} />
      <directionalLight
        position={[9, 24, 12]}
        intensity={2.1}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <directionalLight position={[-14, 12, 6]} intensity={0.7} color="#e8f0ff" />
      <directionalLight position={[0, 9, -18]} intensity={0.6} color="#ffffff" />
    </>
  );
}
