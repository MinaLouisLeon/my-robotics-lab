"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { PITCH, UNO_HEADER_H, UNO_HEADERS, UNO_SIZE, unoLocalSockets } from "../../../lib/bench/layout";
import {
  aluminium,
  blackPlastic,
  boxGeo,
  cylGeo,
  epoxy,
  gold,
  hole,
  BoardArt,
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
const TEAL = "#007780";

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
  t.push({ text: "UNO", x: 1.55, z: -0.5, size: 0.42, weight: 800 });
  t.push({ text: "ARDUINO", x: 1.55, z: -0.98, size: 0.12, weight: 800 });
  t.push({ text: "∞", x: 0.62, z: -0.72, size: 0.42, weight: 700 });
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
// tinned pads under both ends of every SMD part
const SMD_PADS: V3[] = [...SMD_R, ...SMD_C].flatMap(([x, , z]) => [[x - 0.07, T + 0.004, z] as V3, [x + 0.07, T + 0.004, z] as V3]);

/** Copper traces seen through the solder mask: a lighter teal, with tinned vias. */
function drawUnoCopper(g: CanvasRenderingContext2D, X: (x: number) => number, Z: (z: number) => number, px: number) {
  const trace = (pts: [number, number][], width = 0.028) => {
    g.strokeStyle = "rgba(120, 226, 226, 0.26)";
    g.lineWidth = width * px;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  };
  const via = (x: number, z: number) => {
    g.fillStyle = "#c9d2d4";
    g.beginPath();
    g.arc(X(x), Z(z), 0.034 * px, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0c3c40";
    g.beginPath();
    g.arc(X(x), Z(z), 0.016 * px, 0, Math.PI * 2);
    g.fill();
  };
  /** Down from a header pin, across in its own lane, then on to a chip leg, with 45° corners. */
  const route = (fromX: number, fromZ: number, laneZ: number, toX: number, toZ: number) => {
    const b = 0.08;
    const s = Math.sign(toX - fromX) || 1;
    const dz1 = Math.sign(laneZ - fromZ);
    const dz2 = Math.sign(toZ - laneZ);
    if (Math.abs(toX - fromX) < 2 * b) return trace([[fromX, fromZ], [fromX, laneZ], [toX, laneZ], [toX, toZ]]);
    trace([
      [fromX, fromZ],
      [fromX, laneZ - dz1 * b],
      [fromX + s * b, laneZ],
      [toX - s * b, laneZ],
      [toX, laneZ + dz2 * b],
      [toX, toZ],
    ]);
  };
  const legX = (i: number) => 1.15 - 1.65 + i * PITCH;

  // digital pins → the chip's top row of legs
  const digital = [...UNO_HEADERS[0].pins.map((_, i) => UNO_HEADERS[0].x0 + i * PITCH).slice(3), ...UNO_HEADERS[1].pins.map((_, i) => UNO_HEADERS[1].x0 + i * PITCH)];
  digital.slice(0, 14).forEach((x, k) => {
    route(x, -2.3, -1.88 + k * 0.075, legX(k), 0.52);
    via(x, -2.3);
  });
  // analog pins → the chip's bottom row
  UNO_HEADERS[3].pins.forEach((_, k) => {
    const x = UNO_HEADERS[3].x0 + k * PITCH;
    route(x, 2.3, 2.0 - k * 0.07, legX(13 - k), 1.48);
    via(x, 2.3);
  });
  // power: wide traces from 5V and GND over to the regulator and the jack
  const pwr = (i: number) => UNO_HEADERS[2].x0 + i * PITCH;
  trace([[pwr(4), 2.3], [pwr(4), 2.08], [-1.4, 2.08], [-1.62, 1.86], [-1.62, 1.5]], 0.07);
  trace([[pwr(5), 2.3], [pwr(5), 2.0], [pwr(5) + 0.12, 1.88], [0.6, 1.88]], 0.07);
  trace([[pwr(3), 2.3], [pwr(3), 2.16], [-1.2, 2.16], [-1.45, 2.4], [-2.7, 2.4]], 0.05);
  via(-1.62, 1.5);
  via(0.6, 1.88);
  // USB socket → USB chip → the main chip
  for (let k = 0; k < 4; k++) trace([[-2.25, -1.22 + k * 0.1], [-1.62, -1.22 + k * 0.1], [-1.5, -1.12 + k * 0.08]]);
  for (let k = 0; k < 3; k++) {
    trace([[-0.92, -1.05 + k * 0.1], [-0.72, -1.05 + k * 0.1], [-0.6, -0.92 + k * 0.1], [-0.6, -0.4 + k * 0.08], [-0.75, -0.25 + k * 0.08], [-0.75, 0.5]]);
    via(-0.6, -0.6 + k * 0.08);
  }
  // crystal → chip
  trace([[-0.62, -0.15], [-0.62, 0.15], [-0.25, 0.4], [-0.25, 0.52]]);
  trace([[-0.08, -0.15], [-0.08, 0.1], [0.0, 0.2], [0.0, 0.52]]);
  // ICSP header → chip
  for (let k = 0; k < 3; k++) trace([[3.0, -0.35 + k * PITCH], [2.75, -0.35 + k * PITCH], [2.55, -0.15 + k * PITCH], [2.55, 0.52 - (2 - k) * 0.0]]);
  // a few stitching vias in the empty corners, as on the real board
  for (const [x, z] of [[-2.9, 0.2], [-2.9, 0.5], [2.9, 1.2], [3.1, 2.1], [-0.4, 2.3], [1.0, -1.25], [2.2, -1.3]] as [number, number][]) via(x, z);
}

const CHIP_TEXT: SilkText[] = [
  { text: "ATMEGA328P-PU", x: 0.1, z: -0.1, size: 0.11, weight: 700 },
  { text: "1846", x: 0.1, z: 0.14, size: 0.08, weight: 600 },
];
const USB_CHIP_TEXT: SilkText[] = [{ text: "16U2", x: 0, z: 0, size: 0.075, weight: 700 }];
const CRYSTAL_TEXT: SilkText[] = [{ text: "16.000", x: 0, z: 0, size: 0.1, weight: 700 }];

/** An Arduino Uno R3, built in code. `pins` draws the clickable sockets; `lit` lights the L LED, `tx` the TX LED. */
export default function UnoModel({ pins, lit, tx }: { pins?: React.ReactNode; lit?: boolean; tx?: boolean }) {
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
      <BoardArt w={W} d={D} y={T + 0.001} draw={drawUnoCopper} />
      <Silkscreen w={W} d={D} y={T + 0.002} texts={SILK} lines={SILK_LINES} />
      <Instanced geometry={boxGeo(0.06, 0.006, 0.1)} material={tin()} positions={SMD_PADS} />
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
      <group position={[1.15, T + 0.582, 1.0]}>
        <Silkscreen w={3.5} d={0.7} y={0.001} texts={CHIP_TEXT} color="#aab1b8" glow={0} />
      </group>
      <group position={[-1.2, T + 0.092, -0.95]}>
        <Silkscreen w={0.52} d={0.52} y={0.001} texts={USB_CHIP_TEXT} color="#9aa1a8" glow={0} />
      </group>
      <group position={[-0.35, T + 0.362, -0.15]}>
        <Silkscreen w={1.0} d={0.4} y={0.001} texts={CRYSTAL_TEXT} color="#4a4f55" glow={0} />
      </group>

      {/* the USB-to-serial chip and the 16 MHz crystal */}
      <RBox size={[0.55, 0.09, 0.55]} pos={[-1.2, T + 0.045, -0.95]} radius={0.02} material={epoxy()} />
      <RBox size={[1.12, 0.36, 0.46]} pos={[-0.35, T + 0.18, -0.15]} radius={0.17} material={aluminium()} />

      {/* SMD electrolytic capacitors: an aluminium can on a black base, dark mark on the negative side */}
      {[-2.0, -1.36].map((x) => (
        <group key={x} position={[x, T, 1.05]}>
          <RBox size={[0.64, 0.1, 0.64]} pos={[0, 0.05, 0]} radius={0.02} material={blackPlastic()} />
          <mesh position={[0, 0.36, 0]} geometry={cylGeo(0.29, 0.52, 40)} material={aluminium()} castShadow />
          <mesh position={[0, 0.621, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plastic("#1d2024", 0.5)}>
            <circleGeometry args={[0.285, 32, Math.PI * 0.62, Math.PI * 0.76]} />
          </mesh>
          <mesh position={[0, 0.622, 0]} material={plastic("#9aa1a6", 0.45)}>
            <boxGeometry args={[0.36, 0.004, 0.02]} />
          </mesh>
          <mesh position={[0, 0.622, 0]} material={plastic("#9aa1a6", 0.45)}>
            <boxGeometry args={[0.02, 0.004, 0.36]} />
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
        <meshStandardMaterial color={lit ? "#ffcf6b" : "#8a6d3b"} emissive="#ffb020" emissiveIntensity={lit ? 3 : 0} toneMapped={false} />
      </mesh>
      <mesh position={[-0.55, T + 0.03, -1.38]}>
        <boxGeometry args={[0.16, 0.06, 0.09]} />
        <meshStandardMaterial color={tx ? "#ffcf6b" : "#8a6d3b"} emissive="#ffb020" emissiveIntensity={tx ? 3 : 0} toneMapped={false} />
      </mesh>
      <mesh position={[-0.55, T + 0.03, -1.2]} material={plastic("#8a6d3b", 0.4)}>
        <boxGeometry args={[0.16, 0.06, 0.09]} />
      </mesh>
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
