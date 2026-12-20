"use client";

// The robot's parts other than the boards (plan W10, step A3), built in code like the course's modules.
// Parts with legs get their legs' ends (`legs`, in the part's own frame, at the breadboard's top: y = 0)
// and bend their legs down into those holes. Parts on a lead draw the lead to its plug (LEAD_PLUGS).

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PITCH, UNO_SIZE, type Vec3 } from "@/lib/bench/layout";
import { LEAD_PLUGS, MX1508_BODY, MX1508_PADS, TFT_SHIELD, UP_HEADERS } from "@/lib/bench/robotLayout";
import {
  aluminium,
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
  { text: "ESP32-S3", x: -0.6, z: 0.95, size: 0.12, weight: 800 },
  { text: "BOOT", x: -1.55, z: -1.0, size: 0.06 },
  { text: "RST", x: 1.55, z: -1.0, size: 0.06 },
];

/** The ELEGOO ESP32-S3 camera module: the board, its camera, and its 4-wire cable to a plug. */
export function EspModuleModel() {
  const w = 4.0;
  const d = 2.8;
  return (
    <group>
      <group position={[0, 0.25, 0]}>
        <RBox size={[w, 0.16, d]} pos={[0, 0.08, 0]} radius={0.1} material={solderMask("#14161a")} />
        <Silkscreen w={w} d={d} y={0.162} texts={ESP_SILK} />
        {/* the ESP32-S3 module can */}
        <RBox size={[1.8, 0.32, 1.8]} pos={[-0.7, 0.32, -0.05]} radius={0.03} material={aluminium()} />
        {/* camera: square lens holder and the lens */}
        <RBox size={[0.9, 0.5, 0.9]} pos={[1.15, 0.41, -0.2]} radius={0.05} material={blackPlastic()} />
        <mesh position={[1.15, 0.72, -0.2]} geometry={cylGeo(0.3, 0.3, 32)} material={blackPlastic()} castShadow />
        <mesh position={[1.15, 0.871, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.2, 32]} />
          <meshPhysicalMaterial color="#20304a" roughness={0.05} clearcoat={1} metalness={0.3} />
        </mesh>
        {/* USB-C, BOOT and RST buttons, the 4-pin XH socket */}
        <RBox size={[0.9, 0.32, 0.75]} pos={[-w / 2 + 0.4, 0.32, 0.9]} radius={0.1} material={steel()} />
        {[-1.55, 1.55].map((x) => (
          <group key={x} position={[x, 0.16, -0.8]}>
            <RBox size={[0.45, 0.16, 0.35]} pos={[0, 0.08, 0]} radius={0.02} material={steel()} />
            <mesh position={[0, 0.2, 0]} geometry={cylGeo(0.09, 0.08, 16)} material={blackPlastic()} />
          </group>
        ))}
        <RBox size={[1.1, 0.6, 0.55]} pos={[0, 0.46, d / 2 - 0.3]} radius={0.03} material={plastic("#f3efe2", 0.5)} />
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
export function Mini560Model({ legs }: { legs: Legs }) {
  const y = 0.55;
  return (
    <group>
      <RBox size={[2.0, 0.14, 2.2]} pos={[0, y + 0.07, 0]} radius={0.06} material={solderMask("#1f4fa8")} />
      <RBox size={[0.9, 0.5, 0.9]} pos={[0.1, y + 0.39, 0]} radius={0.04} material={blackPlastic()} />
      <Silkscreen
        w={2.0}
        d={2.2}
        y={y + 0.142}
        texts={[
          { text: "IN", x: -0.7, z: -0.85, size: 0.09 },
          { text: "OUT 5V", x: -0.5, z: 0.85, size: 0.09 },
          { text: "MINI560", x: 0.1, z: -0.6, size: 0.07 },
        ]}
      />
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, y + 0.36, -0.7]} geometry={cylGeo(0.18, 0.4, 20)} material={aluminium()} castShadow />
      ))}
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0], y, p[2]]} to={p} material={gold()} />
      ))}
    </group>
  );
}

/** MX1508 on its pin header: + − IN1–IN4 in the breadboard; motor wires on the pins along its far edge. */
export function Mx1508Model({ legs }: { legs: Legs }) {
  const { w, d, y } = MX1508_BODY;
  const pads = useMemo<V3[]>(() => MX1508_PADS.map((_, i) => [(i - 1.5) * 0.5, y + 0.45, d - 0.1]), [y, d]);
  const texts = useMemo<SilkText[]>(
    () => [
      ...["+", "−", "IN1", "IN2", "IN3", "IN4"].map((id, i) => ({ text: id, x: (i - 2.5) * PITCH, z: -d / 2 + 0.45, size: 0.05, rot: -Math.PI / 2, align: "left" as const })),
      { text: "MOTOR-A", x: -0.5, z: d / 2 - 0.45, size: 0.05 },
      { text: "MOTOR-B", x: 0.5, z: d / 2 - 0.45, size: 0.05 },
    ],
    [d],
  );
  return (
    <group>
      <group position={[0, 0, d / 2 - 0.15]}>
        <RBox size={[w, 0.14, d]} pos={[0, y + 0.07, 0]} radius={0.06} material={solderMask("#b3262b")} />
        <RBox size={[0.7, 0.12, 0.7]} pos={[0, y + 0.2, 0.1]} radius={0.02} material={epoxy()} />
        <Silkscreen w={w} d={d} y={y + 0.142} texts={texts} />
      </group>
      <Instanced geometry={boxGeo(0.064, 0.6, 0.064)} material={gold()} positions={pads} castShadow />
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0], y, p[2]]} to={p} material={gold()} />
      ))}
    </group>
  );
}

/** A yellow TT gear motor on its side with its wheel, and a red / black lead to a plug. */
export function MotorModel({ spin = 0 }: { spin?: number }) {
  return (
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
      <LeadPlug partId="motor" colours={["#d93a2b", "#23282b"]} from={[-3.9, 1.0, 0]} />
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
  const y = 0.45;
  const ids = Object.keys(legs);
  return (
    <group>
      <group position={[0, 0, 0.75]}>
        <RBox size={[2.1, 0.14, 1.6]} pos={[0, y + 0.07, 0]} radius={0.06} material={solderMask("#1d2b4a")} />
        <RBox size={[0.4, 0.09, 0.4]} pos={[0, y + 0.185, 0.1]} radius={0.01} material={epoxy()} />
        <Silkscreen
          w={2.1}
          d={1.6}
          y={y + 0.142}
          texts={[
            ...ids.map((id, i) => ({ text: id, x: (i - (ids.length - 1) / 2) * PITCH, z: -0.5, size: 0.045, rot: -Math.PI / 2, align: "right" as const })),
            { text: "GY-521", x: 0.55, z: 0.55, size: 0.08, weight: 800 },
            { text: "X →", x: -0.6, z: 0.55, size: 0.08 },
          ]}
        />
      </group>
      {Object.entries(legs).map(([id, p]) => (
        <Leg key={id} from={[p[0], y, p[2]]} to={p} material={gold()} />
      ))}
    </group>
  );
}
