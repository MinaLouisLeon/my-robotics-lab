"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { PITCH, UNO_HEADER_H, UNO_HEADERS, UNO_SIZE, unoLocalSockets } from "@/lib/bench/layout";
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
} from "./kit";

const { w: W, d: D, pcb: T } = UNO_SIZE;
const TEAL = "#008b93";

/** The board outline: a rectangle with the Uno's angled corner at the back right. */
function useBoardGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape();
    const x0 = -W / 2;
    const x1 = W / 2;
    const z0 = -D / 2;
    const z1 = D / 2;
    const r = 0.12;
    // drawn in the x / (−z) plane, then laid flat
    s.moveTo(x0 + r, -z1);
    s.lineTo(x1 - r, -z1);
    s.quadraticCurveTo(x1, -z1, x1, -z1 + r);
    s.lineTo(x1, -z0 - 0.75);
    s.lineTo(x1 - 0.25, -z0 - 0.5);
    s.lineTo(x1 - 0.25, -z0 - r);
    s.quadraticCurveTo(x1 - 0.25, -z0, x1 - 0.25 - r, -z0);
    s.lineTo(x0 + r, -z0);
    s.quadraticCurveTo(x0, -z0, x0, -z0 - r);
    s.lineTo(x0, -z1 + r);
    s.quadraticCurveTo(x0, -z1, x0 + r, -z1);
    const g = new THREE.ExtrudeGeometry(s, { depth: T - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.01, 0);
    return g;
  }, []);
}

// pin numbers next to the headers, and the board's printed names
const SILK: SilkText[] = (() => {
  const t: SilkText[] = [];
  for (const row of UNO_HEADERS) {
    const back = row.z < 0;
    row.pins.forEach((id, i) => {
      if (!id) return;
      const label = id.startsWith("D")
        ? ([3, 5, 6, 9, 10, 11].includes(Number(id.slice(1))) ? "~" : "") + id.slice(1)
        : id.replace(/^GND\d$/, "GND").replace("3V3", "3.3V").replace("IOREF", "IOREF");
      t.push({ text: label, x: row.x0 + i * PITCH, z: row.z + (back ? 0.42 : -0.42), size: 0.075, rot: -Math.PI / 2, align: back ? "right" : "left" });
    });
  }
  t.push({ text: "DIGITAL (PWM ~)", x: 1.45, z: -1.55, size: 0.1 });
  t.push({ text: "POWER", x: 0.05, z: 1.55, size: 0.1 });
  t.push({ text: "ANALOG IN", x: 2.16, z: 1.55, size: 0.1 });
  t.push({ text: "UNO", x: 1.55, z: -0.55, size: 0.42, weight: 800 });
  t.push({ text: "R3", x: 2.75, z: -0.3, size: 0.14 });
  t.push({ text: "L", x: -0.25, z: -1.62, size: 0.08 });
  t.push({ text: "TX", x: -0.22, z: -1.38, size: 0.08 });
  t.push({ text: "RX", x: -0.22, z: -1.2, size: 0.08 });
  t.push({ text: "ON", x: 2.75, z: 0.3, size: 0.08 });
  t.push({ text: "ICSP", x: 2.62, z: -0.62, size: 0.08 });
  t.push({ text: "RESET", x: -2.55, z: -1.75, size: 0.07 });
  return t;
})();
const SILK_LINES = [
  { x1: -1.75, z1: -2.05, x2: 2.85, z2: -2.05, width: 0.015 },
  { x1: -0.85, z1: 2.05, x2: 2.88, z2: 2.05, width: 0.015 },
];

// SMD resistors and capacitors around the board (local x, z)
const SMD_R: V3[] = [
  [-1.0, T + 0.03, -0.55], [-0.85, T + 0.03, -0.55], [-0.7, T + 0.03, -0.55], [0.35, T + 0.03, -1.35],
  [0.55, T + 0.03, -1.35], [2.3, T + 0.03, 0.2], [-2.0, T + 0.03, 0.4], [-0.1, T + 0.03, 0.25],
];
const SMD_C: V3[] = [
  [-1.25, T + 0.035, -0.25], [-0.55, T + 0.035, 0.55], [2.6, T + 0.035, -0.95], [0.2, T + 0.035, -0.6], [-1.75, T + 0.035, 2.25],
];

/** An Arduino Uno R3, built in code. `pins` draws the clickable sockets; `lit` lights the L LED. */
export default function UnoModel({ pins, lit }: { pins?: React.ReactNode; lit?: boolean }) {
  const board = useBoardGeometry();
  const sockets = useMemo(() => unoLocalSockets(), []);
  const socketHoles = useMemo<V3[]>(() => sockets.map((s) => [s.pos[0], s.pos[1] + 0.001, s.pos[2]]), [sockets]);
  const dipLegs = useMemo<V3[]>(
    () => Array.from({ length: 28 }, (_, i) => [1.15 - 1.65 + (i % 14) * PITCH, T + 0.36, i < 14 ? 0.6 : 1.4] as V3),
    [],
  );
  const icsp = useMemo<V3[]>(() => Array.from({ length: 6 }, (_, i) => [3.0 + (i % 2) * PITCH, T + 0.42, -0.35 + Math.floor(i / 2) * PITCH] as V3), []);
  const icsp2 = useMemo<V3[]>(() => Array.from({ length: 6 }, (_, i) => [-1.55 + Math.floor(i / 2) * PITCH, T + 0.42, -1.75 + (i % 2) * PITCH] as V3), []);

  return (
    <group>
      {/* board */}
      <mesh geometry={board} material={solderMask(TEAL)} castShadow receiveShadow />
      <Silkscreen w={W} d={D} y={T + 0.002} texts={SILK} lines={SILK_LINES} />
      <MountHole pos={[-2.03, T + 0.001, 2.42]} />
      <MountHole pos={[-1.9, T + 0.001, -2.4]} />
      <MountHole pos={[3.0, T + 0.001, 1.91]} />
      <MountHole pos={[3.0, T + 0.001, -0.88]} />

      {/* USB-B socket: a steel shell with its opening facing out to the left */}
      <group position={[-W / 2 + 0.38, T, -1.0]}>
        <RBox size={[1.62, 1.08, 1.2]} pos={[0, 0.54, 0]} radius={0.06} material={steel()} />
        <RBox size={[0.05, 0.78, 0.86]} pos={[-0.8, 0.52, 0]} radius={0.04} material={plastic("#101113", 0.8)} castShadow={false} />
        <mesh position={[-0.76, 0.6, 0]} material={plastic("#e9e6de", 0.6)}>
          <boxGeometry args={[0.04, 0.28, 0.5]} />
        </mesh>
        {[-0.35, 0.35].map((x) => (
          <mesh key={x} position={[x, 1.085, 0]} material={steel()}>
            <boxGeometry args={[0.32, 0.01, 0.75]} />
          </mesh>
        ))}
      </group>

      {/* barrel power jack */}
      <group position={[-W / 2 + 0.5, T, 1.75]}>
        <RBox size={[1.42, 1.05, 0.9]} pos={[0, 0.52, 0]} radius={0.05} material={blackPlastic()} />
        <mesh position={[-0.71, 0.55, 0]} rotation={[0, 0, Math.PI / 2]} material={hole()}>
          <cylinderGeometry args={[0.3, 0.3, 0.02, 24]} />
        </mesh>
        <mesh position={[-0.62, 0.55, 0]} rotation={[0, 0, Math.PI / 2]} material={tin()}>
          <cylinderGeometry args={[0.08, 0.08, 0.2, 12]} />
        </mesh>
      </group>

      {/* ATmega328P in a DIP-28 socket, with its notch */}
      <RBox size={[3.7, 0.22, 1.02]} pos={[1.15, T + 0.11, 1.0]} radius={0.03} material={blackPlastic()} />
      <RBox size={[3.56, 0.36, 0.74]} pos={[1.15, T + 0.4, 1.0]} radius={0.04} material={epoxy()} />
      <mesh position={[1.15 - 1.66, T + 0.585, 1.0]} rotation={[-Math.PI / 2, 0, 0]} material={plastic("#0b0c0e", 0.7)}>
        <circleGeometry args={[0.1, 20]} />
      </mesh>
      <Instanced geometry={boxGeo(0.09, 0.22, 0.14)} material={tin()} positions={dipLegs} />

      {/* the USB-to-serial chip and the 16 MHz crystal */}
      <RBox size={[0.55, 0.09, 0.55]} pos={[-1.2, T + 0.045, -0.95]} radius={0.02} material={epoxy()} />
      <RBox size={[1.12, 0.36, 0.46]} pos={[-0.35, T + 0.18, -0.15]} radius={0.17} material={aluminium()} />

      {/* electrolytic capacitors: dark sleeve, aluminium top with its vent cross */}
      {[-2.0, -1.38].map((x) => (
        <group key={x} position={[x, T, 1.05]}>
          <mesh position={[0, 0.3, 0]} geometry={cylGeo(0.3, 0.6, 32)} material={plastic("#2a2c31", 0.45)} castShadow />
          <mesh position={[0, 0.61, 0]} geometry={cylGeo(0.28, 0.02, 32)} material={aluminium()} />
          <mesh position={[0, 0.622, 0]} material={plastic("#7d8388", 0.6)}>
            <boxGeometry args={[0.4, 0.004, 0.025]} />
          </mesh>
          <mesh position={[0, 0.622, 0]} material={plastic("#7d8388", 0.6)}>
            <boxGeometry args={[0.025, 0.004, 0.4]} />
          </mesh>
          <mesh position={[0.3, 0.3, 0]} material={plastic("#c9ced2", 0.5)}>
            <boxGeometry args={[0.02, 0.55, 0.14]} />
          </mesh>
        </group>
      ))}

      {/* voltage regulator, reset button, ICSP pins */}
      <group position={[-1.95, T, 2.25]}>
        <RBox size={[0.65, 0.16, 0.36]} pos={[0, 0.08, 0]} radius={0.02} material={epoxy()} />
        <mesh position={[0, 0.02, -0.28]} material={tin()}>
          <boxGeometry args={[0.32, 0.03, 0.2]} />
        </mesh>
      </group>
      <group position={[-2.6, T, -2.1]}>
        <RBox size={[0.6, 0.18, 0.6]} pos={[0, 0.09, 0]} radius={0.03} material={steel()} />
        <mesh position={[0, 0.24, 0]} geometry={cylGeo(0.16, 0.14, 24)} material={plastic("#c63b2a", 0.45)} />
      </group>
      <RBox size={[0.52, 0.25, 0.78]} pos={[3.127, T + 0.125, -0.096]} radius={0.02} material={blackPlastic()} />
      <Instanced geometry={boxGeo(0.064, 0.7, 0.064)} material={gold()} positions={icsp} castShadow />
      <RBox size={[0.78, 0.25, 0.52]} pos={[-1.296, T + 0.125, -1.623]} radius={0.02} material={blackPlastic()} />
      <Instanced geometry={boxGeo(0.064, 0.7, 0.064)} material={gold()} positions={icsp2} castShadow />

      {/* SMD resistors (black, tinned ends) and capacitors (tan) */}
      <Instanced geometry={boxGeo(0.16, 0.05, 0.08)} material={plastic("#141517", 0.5)} positions={SMD_R} />
      <Instanced geometry={boxGeo(0.16, 0.06, 0.08)} material={plastic("#b8915a", 0.55)} positions={SMD_C} />

      {/* LEDs: L (pin 13), TX, RX, ON */}
      <mesh position={[-0.55, T + 0.03, -1.62]}>
        <boxGeometry args={[0.16, 0.06, 0.09]} />
        <meshStandardMaterial color={lit ? "#ffcf6b" : "#8a6d3b"} emissive="#ffb020" emissiveIntensity={lit ? 3 : 0} toneMapped={!lit} />
      </mesh>
      {[-1.38, -1.2].map((z) => (
        <mesh key={z} position={[-0.55, T + 0.03, z]} material={plastic("#8a6d3b", 0.4)}>
          <boxGeometry args={[0.16, 0.06, 0.09]} />
        </mesh>
      ))}
      <mesh position={[2.45, T + 0.03, 0.3]}>
        <boxGeometry args={[0.16, 0.06, 0.09]} />
        <meshStandardMaterial color="#7dff9a" emissive="#3bff6b" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>

      {/* black female headers with a square hole for every socket */}
      {UNO_HEADERS.map((row, i) => (
        <RBox
          key={i}
          size={[row.pins.length * PITCH, UNO_HEADER_H, 0.25]}
          pos={[row.x0 + ((row.pins.length - 1) * PITCH) / 2, T + UNO_HEADER_H / 2, row.z]}
          radius={0.025}
          material={blackPlastic()}
        />
      ))}
      <Instanced geometry={boxGeo(0.1, 0.004, 0.1)} material={hole()} positions={socketHoles} />
      {pins}
    </group>
  );
}
