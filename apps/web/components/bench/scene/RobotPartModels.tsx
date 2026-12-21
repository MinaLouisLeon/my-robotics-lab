"use client";

// The robot's parts other than the boards (plan W10, step A3), built in code like the course's modules.
// Parts with legs get their legs' ends (`legs`, in the part's own frame, at the breadboard's top: y = 0)
// and bend their legs down into those holes. Parts on a lead draw the lead to its plug (LEAD_PLUGS).

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PITCH, UNO_SIZE, type Vec3 } from "@/lib/bench/layout";
import { GY521, LEAD_PLUGS, MINI560, MX1508, TFT_SHIELD, UP_HEADERS } from "@/lib/bench/robotLayout";
import {
  aluminium,
  BoardArt,
  type BoardDraw,
  blackPlastic,
  boxGeo,
  cylGeo,
  epoxy,
  gold,
  hole,
  Instanced,
  MaleHeader,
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

export type Legs = Record<string, Vec3>;

// ---------- shared pieces ----------

/** A bent wire through points: a leg, a lead, a motor wire. */
function Bent({ points, r = 0.025, material }: { points: Vec3[]; r?: number; material: THREE.Material }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.05);
    return new THREE.TubeGeometry(curve, Math.max(8, points.length * 6), r, 6, false);
  }, [points, r]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={material} castShadow />;
}

/** A leg from a point on the part straight over its hole, then down into it. */
function Leg({ from, to, material = tin(), r = 0.025 }: { from: Vec3; to: Vec3; material?: THREE.Material; r?: number }) {
  const pts = useMemo<Vec3[]>(() => {
    const over: Vec3 = [to[0], from[1], to[2]];
    const flat = Math.hypot(to[0] - from[0], to[2] - from[2]) < 0.02;
    return flat ? [from, [to[0], to[1] - 0.12, to[2]]] : [from, [(from[0] + over[0]) / 2, from[1] + 0.02, (from[2] + over[2]) / 2], over, [to[0], to[1] + 0.1, to[2]], [to[0], to[1] - 0.12, to[2]]];
  }, [from, to]);
  return <Bent points={pts} r={r} material={material} />;
}

/** A female plug at the end of a lead (like the servo's): jumpers go into its top. */
function LeadPlug({ partId, colours, from }: { partId: string; colours: string[]; from: Vec3 }) {
  const p = LEAD_PLUGS[partId];
  const n = p.pins.length;
  const holes = useMemo<V3[]>(() => p.pins.map((_, i) => [p.x + (i - (n - 1) / 2) * PITCH, p.h + 0.001, p.z]), [p, n]);
  return (
    <group>
      <RBox size={[n * PITCH + 0.05, p.h, 0.6]} pos={[p.x, p.h / 2, p.z]} radius={0.03} material={blackPlastic()} />
      <Instanced geometry={boxGeo(0.1, 0.004, 0.1)} material={hole()} positions={holes} />
      {p.pins.map((_, i) => {
        const x = p.x + (i - (n - 1) / 2) * PITCH;
        const pts: Vec3[] = [
          [from[0] + (i - (n - 1) / 2) * 0.09, from[1], from[2]],
          [from[0] + (i - (n - 1) / 2) * 0.09, from[1] * 0.5 + 0.1, (from[2] + p.z) / 2],
          [x, p.h / 2, p.z - 0.3],
        ];
        return <Bent key={i} points={pts} r={0.04} material={plastic(colours[i % colours.length], 0.5)} />;
      })}
    </group>
  );
}

const silkPins = (ids: string[], z: number, align: CanvasTextAlign = "right"): SilkText[] =>
  ids.map((id, i) => ({ text: id, x: (i - (ids.length - 1) / 2) * PITCH, z, size: 0.05, rot: -Math.PI / 2, align }));

// ---------- the screen shield ----------

const TFT_SILK: SilkText[] = [{ text: '2.4" TFT LCD SHIELD', x: 0, z: -2.55, size: 0.11, weight: 800 }];

/** The 2.4" TFT shield pressed onto the Uno: the screen on top, the microSD slot on its edge. */
export function TftShieldModel({ image, onTouch }: { image?: THREE.Texture | null; onTouch?: (uv: { u: number; v: number } | null) => void }) {
  const { w, d, y, pcb } = TFT_SHIELD;
  const x0 = -UNO_SIZE.w / 2 + w / 2 - 0.15;
  return (
    <group position={[x0, y, 0]}>
      <RBox size={[w, pcb, d]} pos={[0, pcb / 2, 0]} radius={0.08} material={solderMask("#1d2b4a")} />
      <Silkscreen w={w} d={d} y={pcb + 0.002} texts={TFT_SILK} />
      {/* the panel: a white frame, glass, the picture area */}
      <RBox size={[6.1, 0.32, 4.4]} pos={[0.25, pcb + 0.16, 0.1]} radius={0.05} material={plastic("#eef0f2", 0.45)} />
      <mesh
        position={[0.25, pcb + 0.335, 0.1]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={
          onTouch &&
          ((e) => {
            e.stopPropagation(); // a press on the screen is a touch, not a turn of the bench
            if (e.uv) onTouch({ u: e.uv.x, v: e.uv.y });
          })
        }
        onPointerMove={onTouch && ((e) => e.buttons && e.uv && onTouch({ u: e.uv.x, v: e.uv.y }))}
        onPointerUp={onTouch && (() => onTouch(null))}
        onPointerLeave={onTouch && (() => onTouch(null))}
      >
        <planeGeometry args={[4.9, 3.68]} />
        {image ? <meshBasicMaterial map={image} toneMapped={false} /> : <meshPhysicalMaterial color="#0b0e13" roughness={0.12} clearcoat={1} />}
      </mesh>
      {/* microSD slot at the left edge */}
      <RBox size={[1.4, 0.18, 1.5]} pos={[-w / 2 + 0.7, -0.09, -1.4]} radius={0.02} material={steel()} />
    </group>
  );
}

// ---------- the brain ----------

const ESP_SILK: SilkText[] = [
  { text: "ELEGOO", x: 0.85, z: 1.05, size: 0.1, weight: 800 },
  { text: "ESP32-S3 CAMERA", x: 0.85, z: 1.22, size: 0.055 },
  { text: "BOOT", x: -1.55, z: -0.62, size: 0.05 },
  { text: "RST", x: -1.55, z: 0.82, size: 0.05 },
  { text: "RX TX G 5V", x: 0, z: 0.62, size: 0.05 },
];

/** The WROOM module's printed antenna: a gold meander on bare board. */
const antennaArt: BoardDraw = (g, X, Z, px) => {
  g.strokeStyle = "#c9a640";
  g.lineWidth = 0.035 * px;
  g.beginPath();
  g.moveTo(X(-0.25), Z(0.75));
  for (let k = 0; k < 6; k++) {
    const z = 0.75 - k * 0.26;
    g.lineTo(X(-0.05), Z(z));
    g.lineTo(X(-0.05), Z(z - 0.13));
    g.lineTo(X(-0.25), Z(z - 0.13));
    g.lineTo(X(-0.25), Z(z - 0.26));
  }
  g.stroke();
};

/**
 * The ELEGOO ESP32-S3 camera module (size estimated from photos, CHECK): a black board with the ESP32-S3-WROOM module
 * (metal can and printed antenna), the OV3660 camera, USB-C, BOOT / RST, and the white 4-pin XH socket with its cable.
 */
export function EspModuleModel() {
  const w = 4.0;
  const d = 2.8;
  const top = 0.16;
  return (
    <group>
      <group position={[0, 0.25, 0]}>
        <RBox size={[w, top, d]} pos={[0, top / 2, 0]} radius={0.08} material={solderMask("#141619")} />
        <Silkscreen w={w} d={d} y={top + 0.002} texts={ESP_SILK} />
        {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <MountHole key={`${sx}${sz}`} pos={[sx * (w / 2 - 0.22), top, sz * (d / 2 - 0.22)]} r={0.13} />))}
        {/* ESP32-S3-WROOM-1: its own blue-black board, the shield can, the antenna end bare */}
        <group position={[-0.35, top, -0.25]}>
          <RBox size={[2.55, 0.08, 1.8]} pos={[0, 0.04, 0]} radius={0.02} material={solderMask("#0f1a24")} />
          <RBox size={[1.75, 0.24, 1.5]} pos={[-0.35, 0.2, 0]} radius={0.02} material={aluminium()} />
          <group position={[0.95, 0.081, 0]}>
            <BoardArt w={0.55} d={1.7} y={0} draw={antennaArt} />
          </group>
        </group>
        {/* OV3660 camera: square holder, lens barrel, blue glass */}
        <group position={[1.25, top, -0.35]}>
          <RBox size={[0.85, 0.42, 0.85]} pos={[0, 0.21, 0]} radius={0.04} material={blackPlastic()} />
          <mesh position={[0, 0.58, 0]} geometry={cylGeo(0.3, 0.32, 32)} material={blackPlastic()} castShadow />
          <mesh position={[0, 0.741, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.19, 32]} />
            <meshPhysicalMaterial color="#1d2c48" roughness={0.04} clearcoat={1} metalness={0.4} />
          </mesh>
        </group>
        {/* USB-C on the left edge */}
        <RBox size={[0.75, 0.32, 0.9]} pos={[-w / 2 + 0.34, top + 0.16, 0.4]} radius={0.12} material={steel()} />
        {/* BOOT and RST: small tact switches */}
        {[-0.45, 0.65].map((z) => (
          <group key={z} position={[-1.2, top, z]}>
            <RBox size={[0.35, 0.12, 0.3]} pos={[0, 0.06, 0]} radius={0.02} material={steel()} />
            <mesh position={[0, 0.16, 0]} geometry={cylGeo(0.08, 0.08, 16)} material={blackPlastic()} />
          </group>
        ))}
        {/* small parts: regulator, capacitors, the power LED */}
        <RBox size={[0.3, 0.11, 0.16]} pos={[0.2, top + 0.055, 0.95]} radius={0.01} material={epoxy()} />
        {[-0.3, -0.55, 0.6].map((x) => (
          <RBox key={x} size={[0.16, 0.08, 0.08]} pos={[x, top + 0.04, 0.95]} radius={0.01} material={plastic("#b89a6a", 0.5)} />
        ))}
        <RBox size={[0.1, 0.06, 0.06]} pos={[1.75, top + 0.03, 0.4]} radius={0.01} material={plastic("#e33d2f", 0.3)} />
        {/* XH2.54-4P socket on the back edge, the cable leaving it */}
        <RBox size={[1.15, 0.6, 0.6]} pos={[0, top + 0.3, d / 2 - 0.32]} radius={0.03} material={plastic("#f3efe2", 0.5)} />
      </group>
      <LeadPlug partId="esp32" colours={["#f0e442", "#56b4e9", "#23282b", "#d93a2b"]} from={[0, 0.75, 1.4]} />
    </group>
  );
}

// ---------- power ----------

/** The ELEGOO 7.4 V pack: two cells in a black wrap, a red and a black lead to its plug. */
export function BatteryModel() {
  return (
    <group>
      <RBox size={[7.2, 2.0, 3.6]} pos={[0, 1.0, 0]} radius={0.4} material={plastic("#24272b", 0.55)} />
      <Silkscreen
        w={7.2}
        d={3.6}
        y={2.002}
        texts={[
          { text: "7.4V  Li-ion", x: 0, z: -0.3, size: 0.3, weight: 800 },
          { text: "2S · 18650", x: 0, z: 0.45, size: 0.18 },
        ]}
        color="#f5c518"
      />
      <LeadPlug partId="battery" colours={["#d93a2b", "#23282b"]} from={[1.6, 1.0, 1.8]} />
    </group>
  );
}

/** A rocker switch on a small board, with two header pins for its jumpers. */
export function SwitchModel({ on = true }: { on?: boolean }) {
  const up = UP_HEADERS.switch;
  return (
    <group>
      <RBox size={[2.2, 0.16, 1.6]} pos={[0, 0.3, 0]} radius={0.06} material={solderMask("#1d2b4a")} />
      <RBox size={[1.4, 0.7, 0.9]} pos={[0, 0.73, -0.25]} radius={0.06} material={blackPlastic()} />
      <group position={[0, 1.1, -0.25]} rotation={[0, 0, on ? -0.18 : 0.18]}>
        <RBox size={[1.2, 0.18, 0.75]} pos={[0, 0, 0]} radius={0.06} material={plastic(on ? "#c63b2a" : "#55302c", 0.45)} />
      </group>
      <MaleHeader count={up.pins.length} pos={[0, 0.46, up.z]} />
      <Silkscreen w={2.2} d={1.6} y={0.462} texts={[{ text: "ON", x: -0.85, z: -0.6, size: 0.07 }]} />
    </group>
  );
}

/** MINI560 5 V converter on header pins: input pins on one side, output pins across the channel. */
/**
 * MINI560, lying on the mat (it cannot plug in: its edge pads are off the 2.54 mm grid). Castellated pads on both short
 * edges, the shielded inductor, the input (2) and output (4) capacitors, the EN pad. Wires are soldered to the outer pads.
 */
export function Mini560Model() {
  const { w, d, pcb, top } = MINI560;
  const pads = useMemo<V3[]>(
    () => [-1, 1].flatMap((sx) => [-0.7, -0.446, 0.446, 0.7].map((z) => [sx * (w / 2 - 0.1), top + 0.001, z] as V3)),
    [w, top],
  );
  return (
    <group>
      <RBox size={[w, pcb, d]} pos={[0, top - pcb / 2, 0]} radius={0.03} material={solderMask("#1f4aa0")} />
      <Silkscreen
        w={w}
        d={d}
        y={top + 0.002}
        texts={[
          { text: "OUT", x: -1.0, z: 0, size: 0.09, weight: 800 },
          { text: "IN", x: 1.05, z: 0.05, size: 0.09, weight: 800 },
          { text: "−", x: -1.05, z: -0.58, size: 0.12 },
          { text: "+", x: -1.05, z: 0.58, size: 0.12 },
          { text: "−", x: 1.05, z: -0.58, size: 0.12 },
          { text: "+", x: 1.05, z: 0.58, size: 0.12 },
          { text: "EN", x: 0.55, z: -0.62, size: 0.06 },
          { text: "MINI560", x: -0.15, z: 0.78, size: 0.07 },
        ]}
      />
      {/* castellated pads and the EN pad */}
      <Instanced geometry={boxGeo(0.2, 0.01, 0.16)} material={tin()} positions={pads} />
      <mesh position={[0.55, top + 0.002, -0.81]} rotation={[-Math.PI / 2, 0, 0]} material={tin()}>
        <circleGeometry args={[0.07, 16]} />
      </mesh>
      {/* the shielded inductor and the converter chip */}
      <RBox size={[1.05, 0.5, 1.05]} pos={[-0.15, top + 0.25, -0.05]} radius={0.06} material={blackPlastic()} />
      <RBox size={[0.4, 0.12, 0.3]} pos={[0.65, top + 0.06, 0.05]} radius={0.01} material={epoxy()} />
      {/* ceramic capacitors: 4 on the output side, 2 on the input side */}
      {[
        [-0.95, -0.35],
        [-0.95, -0.05],
        [-0.95, 0.25],
        [-0.95, 0.5],
        [1.0, -0.3],
        [1.0, 0.35],
      ].map(([x, z]) => (
        <RBox key={`${x}${z}`} size={[0.3, 0.12, 0.16]} pos={[x, top + 0.06, z]} radius={0.01} material={plastic("#b89a6a", 0.45)} />
      ))}
    </group>
  );
}

/**
 * MX1508 on its two 4-pin columns (motor pads in row C, IN1–IN4 in row G), its board over the centre channel. + and −
 * are pads near the far end: their wires are soldered on.
 */
export function Mx1508Model({ legs }: { legs: Legs }) {
  const { x0, x1, z0, z1, y, pcb, pads } = MX1508;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  const rowZ = (ids: string[]) => ids.map((id) => legs[id]?.[2]).find((z) => z !== undefined) ?? 0;
  const motorZ = rowZ(["MA1", "MA2", "MB1", "MB2"]);
  const inZ = rowZ(["IN1", "IN2", "IN3", "IN4"]);
  const texts = useMemo<SilkText[]>(() => {
    const t: SilkText[] = [];
    for (const id of ["IN1", "IN2", "IN3", "IN4"]) if (legs[id]) t.push({ text: id, x: legs[id][0] - cx, z: inZ - cz - 0.2, size: 0.05, rot: -Math.PI / 2, align: "right" });
    if (legs.MA1 && legs.MA2) t.push({ text: "MOTOR-A", x: (legs.MA1[0] + legs.MA2[0]) / 2 - cx, z: motorZ - cz + 0.22, size: 0.05 });
    if (legs.MB1 && legs.MB2) t.push({ text: "MOTOR-B", x: (legs.MB1[0] + legs.MB2[0]) / 2 - cx, z: motorZ - cz + 0.22, size: 0.05 });
    t.push({ text: "−", x: pads["-"][0] - cx, z: pads["-"][1] - cz - 0.17, size: 0.1 });
    t.push({ text: "+", x: pads["+"][0] - cx, z: pads["+"][1] - cz - 0.17, size: 0.1 });
    return t;
  }, [legs, cx, cz, inZ, motorZ, pads]);
  const ids = Object.keys(legs);
  return (
    <group>
      {/* the two header strips' plastic, between the breadboard and the board */}
      {[motorZ, inZ].map((z) => (
        <RBox key={z} size={[4 * PITCH, y, 0.25]} pos={[0, y / 2, z]} radius={0.02} material={blackPlastic()} />
      ))}
      <group position={[cx, 0, cz]}>
        <RBox size={[w, pcb, d]} pos={[0, y + pcb / 2, 0]} radius={0.04} material={solderMask("#b8262b")} />
        <Silkscreen w={w} d={d} y={y + pcb + 0.002} texts={texts} />
        {/* the MX1508 chip (SOP-16) with its gull-wing pins, and two capacitors */}
        <group position={[-0.45 - cx, y + pcb, 0.05 - cz]}>
          <RBox size={[1.0, 0.15, 0.4]} pos={[0, 0.075, 0]} radius={0.01} material={epoxy()} />
          <Instanced
            geometry={boxGeo(0.04, 0.03, 0.1)}
            material={tin()}
            positions={Array.from({ length: 16 }, (_, k) => [-0.445 + (k % 8) * 0.127, 0.015, k < 8 ? -0.24 : 0.24] as V3)}
          />
        </group>
        {[0.25, 0.55].map((x) => (
          <RBox key={x} size={[0.2, 0.1, 0.12]} pos={[x - cx - 0.9, y + pcb + 0.05, 0.75 - cz]} radius={0.01} material={plastic("#b89a6a", 0.45)} />
        ))}
        <MountHole pos={[MX1508.hole[0] - cx, y + pcb, MX1508.hole[1] - cz]} r={0.1} />
        {Object.values(pads).map(([x, z]) => (
          <mesh key={`${x}`} position={[x - cx, y + pcb + 0.002, z - cz]} rotation={[-Math.PI / 2, 0, 0]} material={tin()}>
            <circleGeometry args={[0.08, 16]} />
          </mesh>
        ))}
      </group>
      {/* the header pins: through the board, straight down into the holes */}
      {ids.map((id) => (
        <Leg key={id} from={[legs[id][0], y + pcb + 0.08, legs[id][2]]} to={legs[id]} material={gold()} />
      ))}
    </group>
  );
}

/** A yellow TT gear motor on its side with its wheel, and a red / black lead to a plug. */
export function MotorModel({ spin = 0 }: { spin?: number }) {
  return (
    <group>
    <group position={[0, 0, -0.8]}>
      {/* gearbox and motor can */}
      <RBox size={[4.6, 1.9, 2.2]} pos={[-0.3, 0.95, 0]} radius={0.12} material={plastic("#f2c230", 0.5)} />
      <mesh position={[-3.2, 1.0, 0]} rotation={[0, 0, Math.PI / 2]} geometry={cylGeo(0.85, 1.6, 32)} material={steel()} castShadow />
      {/* the wheel on the shaft */}
      <group position={[1.0, 3.3, 1.9]} rotation={[Math.PI / 2, spin, 0]}>
        <mesh geometry={cylGeo(3.3, 2.6, 48)} material={plastic("#202326", 0.85)} castShadow />
        <mesh geometry={cylGeo(2.2, 2.62, 32)} material={plastic("#f2c230", 0.5)} />
        {[0, 1, 2, 3, 4].map((k) => (
          <mesh key={k} position={[Math.cos((k * 2 * Math.PI) / 5) * 1.3, 0, Math.sin((k * 2 * Math.PI) / 5) * 1.3]} geometry={cylGeo(0.35, 2.64, 16)} material={plastic("#202326", 0.7)} />
        ))}
      </group>
    </group>
      {/* the lead leaves the can's end and lies in front of the motor, left of the wheel, so the plug stays in sight */}
      <LeadPlug partId="motor" colours={["#d93a2b", "#23282b"]} from={[-3.9, 1.0, -0.8]} />
    </group>
  );
}

// ---------- small parts with bendable legs ----------

const BANDS: Record<string, string[]> = {
  r100: ["#7a4a1c", "#111111", "#7a4a1c"],
  r330: ["#e8801c", "#e8801c", "#7a4a1c"],
  r1k: ["#7a4a1c", "#111111", "#c8372a"],
  r2k: ["#c8372a", "#111111", "#c8372a"],
  r4k7: ["#e8d21c", "#7b3fb0", "#c8372a"],
  r10k: ["#7a4a1c", "#111111", "#e8801c"],
};

/** A resistor lying over the board, its colour bands telling its value, legs bent into two holes. */
export function ResistorModel({ partId, legs }: { partId: string; legs: Legs }) {
  const [a, b] = Object.values(legs);
  const y = 0.32;
  const bands = BANDS[partId] ?? BANDS.r1k;
  const len = 0.62;
  const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const half = Math.min(len / 2, span / 2 - 0.05);
  return (
    <group>
      <group position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh geometry={cylGeo(0.1, len, 20)} material={plastic("#d9c49a", 0.55)} castShadow />
        {[...bands, "#c9a227"].map((c, i) => (
          <mesh key={i} position={[0, -len / 2 + 0.12 + i * 0.12 + (i === 3 ? 0.04 : 0), 0]} geometry={cylGeo(0.103, 0.045, 20)} material={plastic(c, 0.5)} />
        ))}
      </group>
      <Leg from={[-half, y, 0]} to={a} />
      <Leg from={[half, y, 0]} to={b} />
    </group>
  );
}

/** Capacitors: the 470 µF can standing up (stripe on −), the 100 nF yellow disc. */
export function CapacitorModel({ partId, legs }: { partId: string; legs: Legs }) {
  const big = partId === "cap470";
  const ends = Object.values(legs);
  const h = big ? 1.6 : 0.45;
  const y = 0.35;
  return (
    <group>
      {big ? (
        <group position={[0, y, 0]}>
          <mesh position={[0, h / 2, 0]} geometry={cylGeo(0.5, h, 32)} material={plastic("#1d3f8f", 0.4)} castShadow />
          <mesh position={[0, h / 2, 0]} rotation={[0, Math.PI * 0.5, 0]}>
            <cylinderGeometry args={[0.505, 0.505, h - 0.05, 24, 1, true, -0.35, 0.7]} />
            <meshStandardMaterial color="#d8dde6" roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, h + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={aluminium()}>
            <circleGeometry args={[0.47, 32]} />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, y + h / 2, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={cylGeo(0.25, 0.14, 24)} material={plastic("#e3b23c", 0.45)} castShadow />
      )}
      {ends.map((p, i) => (
        <Leg key={i} from={[(i - 0.5) * (big ? 0.25 : 0.2), y, 0]} to={p} r={0.022} />
      ))}
    </group>
  );
}

/** 2N2222 in a TO-92 case: a black half-cylinder with its flat face forward, three legs. */
export function TransistorModel({ legs }: { legs: Legs }) {
  const y = 0.55;
  return (
    <group>
      <mesh position={[0, y + 0.3, 0]}>
        <cylinderGeometry args={[0.25, 0.25, 0.6, 24, 1, false, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#16181b" roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, y + 0.3, 0]} material={plastic("#16181b", 0.45)}>
        <boxGeometry args={[0.5, 0.6, 0.004]} />
      </mesh>
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0], y, 0]} to={p} r={0.02} />
      ))}
    </group>
  );
}

/** A 12 × 12 mm push button straddling the centre channel; `pressed` pushes its cap down. */
export function PushButtonModel({ legs, pressed = false }: { legs: Legs; pressed?: boolean }) {
  const y = 0.15;
  return (
    <group>
      <RBox size={[1.2, 0.35, 1.2]} pos={[0, y + 0.175, 0]} radius={0.04} material={steel()} />
      <mesh position={[0, y + 0.42, 0]} geometry={cylGeo(0.45, 0.12, 24)} material={blackPlastic()} />
      <mesh position={[0, y + (pressed ? 0.5 : 0.62), 0]} geometry={cylGeo(0.38, 0.3, 24)} material={plastic("#2b2f33", 0.5)} castShadow />
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0] * 0.6, y, p[2] * 0.6]} to={p} r={0.03} />
      ))}
    </group>
  );
}

/** A 5 mm WS2812 LED: a clear dome that glows in `colour`, four legs in a row. */
export function Ws2812Model({ legs, colour }: { legs: Legs; colour?: string | null }) {
  const y = 0.7;
  return (
    <group>
      <mesh position={[0, y + 0.35, 0]} geometry={cylGeo(0.25, 0.7, 24)} castShadow>
        <meshPhysicalMaterial color={colour ?? "#f4f6f8"} transmission={0.6} roughness={0.15} emissive={colour ?? "#000000"} emissiveIntensity={colour ? 2.5 : 0} toneMapped={!colour} />
      </mesh>
      <mesh position={[0, y + 0.7, 0]}>
        <sphereGeometry args={[0.25, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color={colour ?? "#f4f6f8"} transmission={0.6} roughness={0.15} emissive={colour ?? "#000000"} emissiveIntensity={colour ? 2.5 : 0} toneMapped={!colour} />
      </mesh>
      <mesh position={[0, y + 0.02, 0]} geometry={cylGeo(0.29, 0.06, 24)} material={plastic("#eef0f2", 0.3)} />
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0] * 0.4, y, 0]} to={p} r={0.02} />
      ))}
    </group>
  );
}

/** A speaker on a lead: a round frame, a paper cone, a magnet underneath. */
export function SpeakerModel() {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} geometry={cylGeo(1.0, 0.5, 32)} material={steel()} castShadow />
      <mesh position={[0, 0.55, 0]} geometry={cylGeo(1.4, 0.12, 40)} material={plastic("#202326", 0.5)} castShadow />
      <mesh position={[0, 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.25, 1.25, 40]} />
        <meshStandardMaterial color="#3b3a37" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.65, 0]} geometry={cylGeo(0.25, 0.06, 24)} material={plastic("#2a2a28", 0.6)} />
      <LeadPlug partId="speaker" colours={["#d93a2b", "#23282b"]} from={[0, 0.4, 1.3]} />
    </group>
  );
}

// ---------- sensors ----------

const MODULE_Y = 0.3;

/** The LTI line board: three reflective sensors underneath, a 5-pin header. */
export function LineBoardModel() {
  const up = UP_HEADERS.line;
  return (
    <group position={[0, MODULE_Y, 0]}>
      <RBox size={[6.4, 0.16, 1.8]} pos={[0, 0.08, 0]} radius={0.08} material={solderMask("#1d2b4a")} />
      <Silkscreen
        w={6.4}
        d={1.8}
        y={0.162}
        texts={[...silkPins(up.pins, up.z - 0.3), { text: "LTI-PCB · L   M   R", x: 0, z: -0.55, size: 0.1, weight: 800 }]}
      />
      {[-2.2, 0, 2.2].map((x) => (
        <RBox key={x} size={[0.7, 0.35, 0.45]} pos={[x, -0.15, -0.2]} radius={0.03} material={blackPlastic()} />
      ))}
      <MaleHeader count={up.pins.length} pos={[0, 0.16, up.z]} />
      <MountHole pos={[-2.9, 0.161, 0]} />
      <MountHole pos={[2.9, 0.161, 0]} />
    </group>
  );
}

/** HC-SR501 PIR: a green board under a white faceted dome, three pins and two little knobs. */
export function PirModel() {
  const up = UP_HEADERS.pir;
  return (
    <group position={[0, MODULE_Y, 0]}>
      <RBox size={[3.3, 0.16, 2.5]} pos={[0, 0.08, 0]} radius={0.06} material={solderMask("#1d6b3a")} />
      <Silkscreen w={3.3} d={2.5} y={0.162} texts={silkPins(up.pins, up.z - 0.3)} />
      <mesh position={[0, 0.16, -0.25]}>
        <sphereGeometry args={[1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f3f2ee" roughness={0.6} flatShading />
      </mesh>
      {[-1.25, 1.25].map((x) => (
        <group key={x} position={[x, 0.16, 0.7]}>
          <RBox size={[0.45, 0.25, 0.45]} pos={[0, 0.125, 0]} radius={0.03} material={plastic("#e7a33a", 0.5)} />
        </group>
      ))}
      <MaleHeader count={up.pins.length} pos={[0, 0.16, up.z]} />
    </group>
  );
}

/** GY-521 (MPU-6050) on its 8 header pins, lying flat; the X arrow points forward. */
export function Gy521Model({ legs }: { legs: Legs }) {
  const { w, z0, z1, y, pcb, holes, holeZ } = GY521;
  const d = z1 - z0;
  const cz = (z0 + z1) / 2;
  const top = y + pcb;
  const ids = Object.keys(legs);
  const texts = useMemo<SilkText[]>(
    () => [
      ...ids.map((id) => ({ text: id, x: legs[id][0], z: 0.17 - cz, size: 0.05, rot: -Math.PI / 2, align: "left" as const })),
      { text: "GY-521", x: 0, z: 1.25 - cz, size: 0.1, weight: 800 },
      { text: "X", x: 0.62, z: 0.5 - cz, size: 0.07 },
      { text: "Y", x: 0.35, z: 0.78 - cz, size: 0.07 },
    ],
    [ids, legs, cz],
  );
  return (
    <group>
      {/* the header's plastic under the board */}
      <RBox size={[8 * PITCH, y, 0.25]} pos={[0, y / 2, 0]} radius={0.02} material={blackPlastic()} />
      <group position={[0, 0, cz]}>
        <RBox size={[w, pcb, d]} pos={[0, y + pcb / 2, 0]} radius={0.05} material={solderMask("#1d56a8")} />
        <Silkscreen w={w} d={d} y={top + 0.002} texts={texts} />
        {holes.map((x) => (
          <MountHole key={x} pos={[x, top, holeZ - cz]} r={0.16} />
        ))}
        {/* MPU-6050 (4 × 4 mm QFN), the 3.3 V regulator, the power LED, small capacitors and resistors */}
        <RBox size={[0.4, 0.09, 0.4]} pos={[0, top + 0.045, 0.68 - cz]} radius={0.01} material={epoxy()} />
        <mesh position={[-0.12, top + 0.091, 0.56 - cz]} rotation={[-Math.PI / 2, 0, 0]} material={plastic("#5b5f63", 0.6)}>
          <circleGeometry args={[0.025, 12]} />
        </mesh>
        <RBox size={[0.3, 0.11, 0.16]} pos={[-0.55, top + 0.055, 0.42 - cz]} radius={0.01} material={epoxy()} />
        <RBox size={[0.16, 0.07, 0.08]} pos={[0.6, top + 0.035, 0.32 - cz]} radius={0.01} material={plastic("#e33d2f", 0.3)} />
        {[
          [-0.5, 0.75],
          [-0.5, 0.95],
          [0.45, 0.85],
          [0.45, 1.0],
          [0.2, 0.35],
        ].map(([x, z]) => (
          <RBox key={`${x}${z}`} size={[0.16, 0.06, 0.08]} pos={[x, top + 0.03, z - cz]} radius={0.01} material={plastic(z > 0.9 ? "#23282b" : "#b89a6a", 0.45)} />
        ))}
      </group>
      {/* the header pins: through the board, straight down into the holes */}
      {ids.map((id) => (
        <Leg key={id} from={[legs[id][0], top + 0.08, legs[id][2]]} to={legs[id]} material={gold()} />
      ))}
    </group>
  );
}
