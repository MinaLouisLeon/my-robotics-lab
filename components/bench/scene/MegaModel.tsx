"use client";

import { useMemo } from "react";
import { PITCH } from "@/lib/bench/layout";
import { MEGA_DOUBLE, MEGA_HEADERS, MEGA_SIZE, megaLocalSockets } from "@/lib/bench/robotLayout";
import {
  aluminium,
  blackPlastic,
  boxGeo,
  cylGeo,
  epoxy,
  gold,
  hole,
  Instanced,
  MountHole,
  plastic,
  RBox,
  Silkscreen,
  solderMask,
  steel,
  tin,
  type SilkText,
  type V3,
} from "@/components/bench/scene/kit";

const { w: W, d: D, pcb: T } = MEGA_SIZE;
const TEAL = "#007780";
const HEADER_H = 0.85;

/** Pin names beside every header, the board's name and the serial / I²C labels the lessons talk about. */
const SILK: SilkText[] = (() => {
  const t: SilkText[] = [];
  for (const row of MEGA_HEADERS) {
    const back = row.z < 0;
    row.pins.forEach((id, i) => {
      if (!id) return;
      const label = id.replace(/^D/, "").replace(/^GND\d$/, "GND").replace("3V3", "3.3V");
      t.push({ text: label, x: row.x0 + i * PITCH, z: row.z + (back ? 0.36 : -0.36), size: 0.055, rot: -Math.PI / 2, align: back ? "left" : "right" });
    });
  }
  // the serial ports and I²C over the communication header
  const comm = MEGA_HEADERS[2];
  ["TX3", "RX3", "TX2", "RX2", "TX1", "RX1", "SDA", "SCL"].forEach((s, i) =>
    t.push({ text: s, x: comm.x0 + i * PITCH, z: comm.z + 0.95, size: 0.05, rot: -Math.PI / 2, align: "left" }),
  );
  MEGA_DOUBLE.rows.forEach((pair, r) => {
    const z = MEGA_DOUBLE.z0 + r * PITCH;
    t.push({ text: pair[0].replace(/^D/, "").replace("*", "").replace(/GND\d/, "GND"), x: MEGA_DOUBLE.x[0] - 0.2, z, size: 0.05, align: "right" });
  });
  t.push({ text: "ARDUINO MEGA 2560", x: -0.6, z: 0.95, size: 0.17, weight: 800 });
  t.push({ text: "DIGITAL", x: 2.6, z: -1.6, size: 0.08 });
  t.push({ text: "ANALOG IN", x: 1.9, z: 1.65, size: 0.08 });
  t.push({ text: "POWER", x: -1.6, z: 1.65, size: 0.08 });
  return t;
})();

const CHIP_TEXT: SilkText[] = [
  { text: "ATMEGA2560", x: 0, z: -0.12, size: 0.11, weight: 700 },
  { text: "16AU", x: 0, z: 0.12, size: 0.09, weight: 600 },
];

/** An Arduino Mega 2560, built in code like the Uno. `pins` draws the clickable sockets. */
export default function MegaModel({ pins }: { pins?: React.ReactNode }) {
  const sockets = useMemo(() => megaLocalSockets(), []);
  const socketHoles = useMemo<V3[]>(() => sockets.map((s) => [s.pos[0], s.pos[1] + 0.001, s.pos[2]]), [sockets]);
  // the TQFP-100 chip's legs on all four sides
  const qfp = useMemo<V3[]>(() => {
    const out: V3[] = [];
    for (let i = 0; i < 25; i++) {
      const o = -0.96 + i * 0.08;
      out.push([o, T + 0.02, -1.08], [o, T + 0.02, 1.08], [-1.08, T + 0.02, o], [1.08, T + 0.02, o]);
    }
    return out;
  }, []);
  const doubleBody = MEGA_DOUBLE.rows.length * PITCH;
  return (
    <group>
      <RBox size={[W, T, D]} pos={[0, T / 2, 0]} radius={0.1} material={solderMask(TEAL)} />
      <Silkscreen w={W} d={D} y={T + 0.002} texts={SILK} />
      {[
        [-3.6, -2.3],
        [-3.6, 2.3],
        [3.3, 1.9],
        [3.3, -2.0],
        [4.8, 2.3],
      ].map(([x, z]) => (
        <MountHole key={`${x},${z}`} pos={[x, T + 0.001, z]} />
      ))}

      {/* USB-B socket and the barrel jack on the left edge, as on the Uno */}
      <group position={[-W / 2 + 0.38, T, -1.0]}>
        <RBox size={[1.62, 1.08, 1.2]} pos={[0, 0.54, 0]} radius={0.06} material={steel()} />
        <RBox size={[0.05, 0.78, 0.86]} pos={[-0.8, 0.52, 0]} radius={0.04} material={plastic("#101113", 0.8)} castShadow={false} />
      </group>
      <group position={[-W / 2 + 0.5, T, 1.75]}>
        <RBox size={[1.42, 1.05, 0.9]} pos={[0, 0.52, 0]} radius={0.05} material={blackPlastic()} />
        <mesh position={[-0.71, 0.55, 0]} rotation={[0, 0, Math.PI / 2]} material={hole()}>
          <cylinderGeometry args={[0.3, 0.3, 0.02, 24]} />
        </mesh>
      </group>

      {/* ATmega2560 (TQFP-100) turned 45°, as on the real board */}
      <group position={[0.9, 0, -0.1]} rotation={[0, Math.PI / 4, 0]}>
        <RBox size={[2.0, 0.14, 2.0]} pos={[0, T + 0.07, 0]} radius={0.03} material={epoxy()} />
        <Instanced geometry={boxGeo(0.04, 0.03, 0.04)} material={tin()} positions={qfp} />
        <group position={[0, T + 0.142, 0]}>
          <Silkscreen w={1.8} d={0.6} y={0.001} texts={CHIP_TEXT} color="#aab1b8" glow={0} />
        </group>
      </group>
      {/* the USB chip, the crystal, two capacitors, the reset button */}
      <RBox size={[0.55, 0.09, 0.55]} pos={[-2.6, T + 0.045, -0.95]} radius={0.02} material={epoxy()} />
      <RBox size={[1.12, 0.36, 0.46]} pos={[-1.2, T + 0.18, -0.3]} radius={0.17} material={aluminium()} />
      {[-3.6, -3.0].map((x) => (
        <group key={x} position={[x, T, 0.95]}>
          <mesh position={[0, 0.3, 0]} geometry={cylGeo(0.29, 0.52, 32)} material={aluminium()} castShadow />
        </group>
      ))}
      <group position={[-3.95, T, -2.0]}>
        <RBox size={[0.6, 0.18, 0.6]} pos={[0, 0.09, 0]} radius={0.03} material={steel()} />
        <mesh position={[0, 0.24, 0]} geometry={cylGeo(0.16, 0.14, 24)} material={plastic("#c63b2a", 0.45)} />
      </group>
      <mesh position={[-1.9, T + 0.03, 0.3]}>
        <boxGeometry args={[0.16, 0.06, 0.09]} />
        <meshStandardMaterial color="#7dff9a" emissive="#3bff6b" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>

      {/* black female headers, the double header at the right end */}
      {MEGA_HEADERS.map((row, i) => (
        <RBox
          key={i}
          size={[row.pins.length * PITCH, HEADER_H, 0.25]}
          pos={[row.x0 + ((row.pins.length - 1) * PITCH) / 2, T + HEADER_H / 2, row.z]}
          radius={0.025}
          material={blackPlastic()}
        />
      ))}
      <RBox
        size={[0.5, HEADER_H, doubleBody]}
        pos={[(MEGA_DOUBLE.x[0] + MEGA_DOUBLE.x[1]) / 2, T + HEADER_H / 2, MEGA_DOUBLE.z0 + doubleBody / 2 - PITCH / 2]}
        radius={0.025}
        material={blackPlastic()}
      />
      <Instanced geometry={boxGeo(0.1, 0.004, 0.1)} material={hole()} positions={socketHoles} />
      {/* ICSP pins */}
      <Instanced
        geometry={boxGeo(0.064, 0.7, 0.064)}
        material={gold()}
        positions={Array.from({ length: 6 }, (_, i) => [3.6 + (i % 2) * PITCH, T + 0.42, -0.35 + Math.floor(i / 2) * PITCH] as V3)}
        castShadow
      />
      {pins}
    </group>
  );
}
