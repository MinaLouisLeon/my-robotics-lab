"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";

// Placeholder scene for build step 1: proves React Three Fiber renders inside the
// static export. The real Uno model, parts and wiring come in steps 2–4.
export default function BenchScene() {
  return (
    <Canvas camera={{ position: [4, 4, 5], fov: 40 }}>
      <color attach="background" args={["#e9eef2"]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 8, 4]} intensity={1.2} />
      <Grid args={[20, 20]} cellColor="#b8c4cc" sectionColor="#8a9aa6" infiniteGrid fadeDistance={25} />
      {/* stand-in for the Uno board: 68.6 × 53.4 mm, 1 unit = 2 cm */}
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[3.43, 0.1, 2.67]} />
        <meshStandardMaterial color="#1f7a8c" />
      </mesh>
      <OrbitControls makeDefault enableDamping />
    </Canvas>
  );
}
