"use client";

import { useMemo, type ReactNode } from "react";
import { PITCH, UNO_HEADER_H, UNO_HEADERS, UNO_SIZE, unoSockets } from "@/lib/bench/layout";
import { makeUnoTexture } from "./textures";

const { w: W, d: D, pcb: T } = UNO_SIZE;

function Box({ size, pos, color, metal = 0, rough = 0.6 }: { size: [number, number, number]; pos: [number, number, number]; color: string; metal?: number; rough?: number }) {
  return (
    <mesh position={pos} castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} metalness={metal} roughness={rough} />
    </mesh>
  );
}

/** An Arduino Uno R3, built from boxes and cylinders. `pins` draws the clickable sockets. */
export default function UnoModel({ pins, lit }: { pins: ReactNode; lit?: boolean }) {
  const tex = useMemo(() => makeUnoTexture(), []);
  const sockets = useMemo(() => unoSockets(), []);
  return (
    <group>
      {/* board, with the silkscreen on top */}
      <mesh position={[0, T / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial attach="material-0" color="#006a70" />
        <meshStandardMaterial attach="material-1" color="#006a70" />
        <meshStandardMaterial attach="material-2" map={tex} roughness={0.55} />
        <meshStandardMaterial attach="material-3" color="#006a70" />
        <meshStandardMaterial attach="material-4" color="#006a70" />
        <meshStandardMaterial attach="material-5" color="#006a70" />
      </mesh>

      {/* USB-B socket and the barrel power jack on the left edge */}
      <Box size={[1.6, 1.1, 1.2]} pos={[-W / 2 + 0.55, T + 0.55, -1.0]} color="#b9c0c4" metal={0.8} rough={0.3} />
      <Box size={[1.4, 1.05, 0.9]} pos={[-W / 2 + 0.5, T + 0.52, 1.75]} color="#1c1f22" />

      {/* ATmega328P in its socket */}
      <Box size={[3.6, 0.25, 0.95]} pos={[1.15, T + 0.13, 1.0]} color="#2a2d31" />
      <Box size={[3.5, 0.35, 0.75]} pos={[1.15, T + 0.4, 1.0]} color="#17191c" rough={0.4} />
      {Array.from({ length: 14 }, (_, i) => (
        <group key={i}>
          <Box size={[0.08, 0.2, 0.12]} pos={[1.15 - 1.65 + i * PITCH, T + 0.3, 0.6]} color="#c8ccd0" metal={0.8} rough={0.3} />
          <Box size={[0.08, 0.2, 0.12]} pos={[1.15 - 1.65 + i * PITCH, T + 0.3, 1.4]} color="#c8ccd0" metal={0.8} rough={0.3} />
        </group>
      ))}

      {/* USB chip, crystal, capacitors, reset button */}
      <Box size={[0.7, 0.12, 0.7]} pos={[-1.6, T + 0.06, -0.9]} color="#17191c" />
      <Box size={[0.9, 0.3, 0.35]} pos={[-0.3, T + 0.15, -0.3]} color="#c8ccd0" metal={0.8} rough={0.3} />
      {[
        [-1.9, 1.0],
        [-1.4, 1.0],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, T + 0.32, z]} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.64, 20]} />
          <meshStandardMaterial color="#2b2f86" roughness={0.4} />
        </mesh>
      ))}
      <Box size={[0.5, 0.25, 0.5]} pos={[-2.7, T + 0.12, -2.05]} color="#d0d4d6" metal={0.6} />
      <mesh position={[-2.7, T + 0.3, -2.05]}>
        <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
        <meshStandardMaterial color="#e05a3a" />
      </mesh>

      {/* the "L" LED next to D13, and the ON LED */}
      <Box size={[0.16, 0.06, 0.1]} pos={[-0.66, T + 0.03, -1.6]} color={lit ? "#ffb347" : "#6b5a3a"} />
      <Box size={[0.16, 0.06, 0.1]} pos={[2.2, T + 0.03, -0.2]} color="#7cf08a" />

      {/* black female headers */}
      {UNO_HEADERS.map((row, i) => (
        <Box
          key={i}
          size={[row.pins.length * PITCH, UNO_HEADER_H, 0.25]}
          pos={[row.x0 + ((row.pins.length - 1) * PITCH) / 2, T + UNO_HEADER_H / 2, row.z]}
          color="#1b1d20"
          rough={0.8}
        />
      ))}
      {sockets.map((s, i) => (
        <mesh key={i} position={[s.pos[0], s.pos[1] + 0.002, s.pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.11, 0.11]} />
          <meshBasicMaterial color="#050607" />
        </mesh>
      ))}
      {pins}
    </group>
  );
}
