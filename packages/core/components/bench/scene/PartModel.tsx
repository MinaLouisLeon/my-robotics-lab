"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { PART_BOARD_Y, PART_LAYOUT, PITCH, SERVO_PLUG } from "../../../lib/bench/layout";
import { OLED_H, OLED_W } from "../../../lib/sim/runtime";
import {
  aluminium,
  blackPlastic,
  BoardArt,
  type BoardDraw,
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
} from "./kit";

export interface PartLook {
  /** LED module: 0…1 */
  brightness?: number;
  /** RGB LED: 0…1 each */
  rgb?: { r: number; g: number; b: number };
  /** Servo arm angle in degrees */
  angle?: number;
  /** Button held down */
  pressed?: boolean;
  /** Potentiometer 0…1 */
  position?: number;
  /** Buzzer: the note being played (0 = silent) */
  hz?: number;
  /** HC-SR04: distance to the hand in cm, null = nothing in front */
  distance?: number | null;
  /** OLED: the picture on the screen */
  screen?: { pixels: Uint8Array; version: number; on: boolean };
}

/** What the student's hands can do to a part on the bench. */
export interface PartActions {
  press?(down: boolean): void;
  /** Knob: called while dragging, with the position the knob should go to. */
  turn?(position: number): void;
  /** Where the knob is now (read when a drag starts). */
  knob?(): number;
}

/** Stops a press from starting a drag of the part, and keeps the pointer until release. */
function grab(e: ThreeEvent<PointerEvent>) {
  e.stopPropagation();
  (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
}

/** Short names printed on each module, next to its pins. */
const MODULE_TITLE: Record<string, string> = {
  led: "LED",
  rgb: "RGB LED",
  buzzer: "BUZZER",
  button: "BUTTON",
  pot: "10K",
  hcsr04: "HC-SR04",
  oled: "OLED 128x64",
};

const silkCache = new Map<string, SilkText[]>();
function moduleSilk(partId: string): SilkText[] {
  let t = silkCache.get(partId);
  if (t) return t;
  const L = PART_LAYOUT[partId];
  const n = L.header.length;
  t = L.header.map((pin, i) => ({ text: pin, x: (i - (n - 1) / 2) * PITCH, z: L.d / 2 - 0.42, size: 0.055, rot: -Math.PI / 2, align: "right" as const }));
  const title = MODULE_TITLE[partId];
  if (title) t.push({ text: title, x: 0, z: -L.d / 2 + 0.2, size: partId === "hcsr04" ? 0.13 : 0.1, weight: 800 });
  if (partId === "hcsr04") t.push({ text: "T", x: -1.25, z: 0.72, size: 0.1 }, { text: "R", x: 1.25, z: 0.72, size: 0.1 });
  silkCache.set(partId, t);
  return t;
}

const artCache = new Map<string, BoardDraw>();
/** Copper traces under each module's solder mask: header pins out to the component, and a ground ring. */
function moduleArt(partId: string): BoardDraw {
  let draw = artCache.get(partId);
  if (draw) return draw;
  draw = (g, X, Z, px) => {
    const L = PART_LAYOUT[partId];
    const n = L.header.length;
    const hz = L.d / 2 - 0.18;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = "rgba(175, 205, 255, 0.16)";
    g.lineWidth = 0.05 * px;
    g.strokeRect(X(-L.w / 2 + 0.12), Z(-L.d / 2 + 0.12), (L.w - 0.24) * px, (L.d - 0.24) * px);
    g.strokeStyle = "rgba(175, 205, 255, 0.26)";
    g.lineWidth = 0.035 * px;
    L.header.forEach((_, i) => {
      const x = (i - (n - 1) / 2) * PITCH;
      const tx = (i - (n - 1) / 2) * 0.34;
      const bend = hz - 0.32;
      const dz = Math.min(Math.abs(tx - x), 0.5);
      g.beginPath();
      g.moveTo(X(x), Z(hz - 0.1));
      g.lineTo(X(x), Z(bend));
      g.lineTo(X(tx), Z(bend - dz));
      g.lineTo(X(tx), Z(-0.1));
      g.stroke();
      g.fillStyle = "#cfd6dc";
      g.beginPath();
      g.arc(X(tx), Z(bend - dz - 0.12), 0.034 * px, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#0d1630";
      g.beginPath();
      g.arc(X(tx), Z(bend - dz - 0.12), 0.015 * px, 0, Math.PI * 2);
      g.fill();
    });
  };
  artCache.set(partId, draw);
  return draw;
}

/** Tinned pads under both ends of a small SMD part. */
function SmdPads({ at, len = 0.2 }: { at: V3; len?: number }) {
  return (
    <>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[at[0] + (sx * len) / 2, at[1] + 0.003, at[2]]} material={tin()}>
          <boxGeometry args={[0.07, 0.006, 0.11]} />
        </mesh>
      ))}
    </>
  );
}

/** A clear 5 mm LED: lens, flange and legs. */
function Led5mm({ color, glow, diffused }: { color: string; glow: number; diffused?: boolean }) {
  // declared in JSX: when the glow changes (PWM, many times a second) React sets the new
  // values on the same material instead of building a new one
  // a lit LED's lens takes the light's colour; an unlit clear red lens is a deep translucent red
  const lit = glow > 0.02;
  const body = diffused ? (lit ? mix("#eef0f2", color, Math.min(1, glow * 0.8)) : "#eef0f2") : lit ? color : "#9c1a10";
  const lens = (
    <meshPhysicalMaterial
      color={body}
      roughness={diffused ? 0.55 : 0.08}
      transmission={diffused ? 0 : 0.35}
      thickness={0.4}
      transparent
      opacity={diffused ? 0.96 : 0.88}
      clearcoat={1}
      toneMapped={false}
      emissive={lit ? color : "#000000"}
      emissiveIntensity={glow * 6}
    />
  );
  return (
    <group>
      {[-0.06, 0.06].map((x) => (
        <mesh key={x} position={[x, 0.12, 0]} geometry={cylGeo(0.022, 0.24, 6)} material={tin()} />
      ))}
      <mesh position={[0, 0.27, 0]} geometry={cylGeo(0.29, 0.06, 32)} castShadow>
        {lens}
      </mesh>
      <mesh position={[0, 0.52, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.46, 32]} />
        {lens}
      </mesh>
      <mesh position={[0, 0.75, 0]}>
        <sphereGeometry args={[0.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {lens}
      </mesh>
      {/* the glow around a lit LED: additive, so it brightens whatever is behind it */}
      <mesh position={[0, 0.6, 0]} visible={lit} renderOrder={2}>
        <sphereGeometry args={[0.7, 24, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.28 * glow} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Blend two hex colours: t = 0 gives a, t = 1 gives b. */
function mix(a: string, b: string, t: number): string {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getStyle();
}

/** The component on each module, in module space (board top at y = 0). */
function Component({ partId, look, actions }: { partId: string; look: PartLook; actions?: PartActions }) {
  switch (partId) {
    case "led": {
      const b = look.brightness ?? 0;
      return (
        <group>
          <group position={[0, 0, -0.15]}>
            <Led5mm color="#ff2a1a" glow={b} />
            <pointLight position={[0, 1.1, 0]} color="#ff4433" intensity={b * 5} distance={5} />
          </group>
          <SmdPads at={[0.55, 0, 0.15]} />
          <RBox size={[0.16, 0.06, 0.1]} pos={[0.55, 0.03, 0.15]} radius={0.01} material={plastic("#141517")} />
        </group>
      );
    }
    case "rgb": {
      const { r, g, b } = look.rgb ?? { r: 0, g: 0, b: 0 };
      const on = Math.max(r, g, b);
      const col = new THREE.Color(r, g, b).getStyle();
      return (
        <group position={[0, 0, -0.15]}>
          <Led5mm color={on ? col : "#ffffff"} glow={on} diffused />
          <pointLight position={[0, 1.1, 0]} color={on > 0 ? col : "#000"} intensity={on * 5} distance={5} />
          {[-0.6, -0.4, 0.4].map((x) => (
            <group key={x}>
              <SmdPads at={[x, 0, 0.45]} len={0.18} />
              <RBox size={[0.14, 0.05, 0.08]} pos={[x, 0.025, 0.45]} radius={0.01} material={plastic("#141517")} />
            </group>
          ))}
        </group>
      );
    }
    case "buzzer":
      return (
        <group position={[0, 0, -0.2]}>
          <mesh position={[0, 0.38, 0]} geometry={cylGeo(0.6, 0.76, 40)} material={plastic("#1a1b1e", 0.4)} castShadow />
          <mesh position={[0, 0.765, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plastic("#f1f1ee", 0.6)}>
            <ringGeometry args={[0.18, 0.5, 40]} />
          </mesh>
          <mesh position={[0, 0.767, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plastic("#050505", 0.9)}>
            <circleGeometry args={[0.1, 24]} />
          </mesh>
          {(look.hz ?? 0) > 0 && <SoundRings />}
        </group>
      );
    case "button": {
      const down = look.pressed ? 0.07 : 0;
      return (
        <group position={[0, 0, -0.2]}>
          <RBox size={[0.62, 0.32, 0.62]} pos={[0, 0.16, 0]} radius={0.03} material={blackPlastic()} />
          <RBox size={[0.6, 0.03, 0.6]} pos={[0, 0.335, 0]} radius={0.01} material={steel()} />
          {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <MountHole key={`${sx}${sz}`} pos={[sx * 0.22, 0.352, sz * 0.22]} r={0.035} />))}
          <mesh position={[0, 0.45 - down, 0]} geometry={cylGeo(0.19, 0.22, 32)} material={plastic("#f2c21b", 0.35)} castShadow />
          {/* a generous invisible target over the cap: hold to press */}
          <mesh
            position={[0, 0.5, 0]}
            onPointerDown={(e) => {
              grab(e);
              actions?.press?.(true);
            }}
            onPointerUp={() => actions?.press?.(false)}
            onPointerCancel={() => actions?.press?.(false)}
            onLostPointerCapture={() => actions?.press?.(false)}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => (document.body.style.cursor = "")}
          >
            <boxGeometry args={[0.8, 0.5, 0.8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      );
    }
    case "pot": {
      const turn = ((look.position ?? 0.5) - 0.5) * (Math.PI * 1.5);
      return (
        <group position={[0, 0, -0.2]}>
          <mesh position={[0, 0.3, 0]} geometry={cylGeo(0.85, 0.6, 40)} material={steel()} castShadow />
          <mesh position={[0, 0.66, 0]} geometry={cylGeo(0.36, 0.14, 32)} material={tin()} />
          <KnobGrip actions={actions} />
          <group position={[0, 0.72, 0]} rotation={[0, -turn, 0]}>
            {/* knurled knob */}
            <mesh position={[0, 0.32, 0]} castShadow material={plastic("#1d1f23", 0.5)}>
              <cylinderGeometry args={[0.52, 0.55, 0.64, 24, 1]} />
            </mesh>
            <mesh position={[0, 0.645, -0.28]} material={plastic("#f2f4f3", 0.4)}>
              <boxGeometry args={[0.06, 0.012, 0.36]} />
            </mesh>
          </group>
        </group>
      );
    }
    case "hcsr04":
      return (
        <group position={[0, 0, -0.1]}>
          {[-1.25, 1.25].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              {/* an open aluminium can: outer wall, rolled lip, and the dark mesh set down inside */}
              <mesh position={[0, 0.6, 0]} castShadow material={aluminium()}>
                <cylinderGeometry args={[0.8, 0.8, 1.2, 48, 1, true]} />
              </mesh>
              <mesh position={[0, 0.6, 0]} material={canInside()}>
                <cylinderGeometry args={[0.74, 0.74, 1.2, 48, 1, true]} />
              </mesh>
              <mesh position={[0, 1.2, 0]} rotation={[-Math.PI / 2, 0, 0]} material={aluminium()}>
                <ringGeometry args={[0.74, 0.8, 48]} />
              </mesh>
              <mesh position={[0, 0.95, 0]} rotation={[-Math.PI / 2, 0, 0]} material={meshTop()}>
                <circleGeometry args={[0.74, 40]} />
              </mesh>
            </group>
          ))}
          <RBox size={[0.5, 0.28, 0.2]} pos={[0, 0.14, -0.55]} radius={0.09} material={aluminium()} />
          {look.distance != null && <Hand cm={look.distance} />}
          {[-0.45, 0.45].map((x) => (
            <RBox key={x} size={[0.5, 0.12, 0.5]} pos={[x, 0.06, 0.5]} radius={0.02} material={epoxy()} />
          ))}
        </group>
      );
    case "oled":
      return (
        <group position={[0, 0, -0.15]}>
          <RBox size={[2.62, 0.14, 1.72]} pos={[0, 0.07, 0]} radius={0.02} material={glass()} />
          <OledPicture screen={look.screen} />
          <mesh position={[0, 0.02, 0.95]} material={plastic("#c58a2a", 0.4)}>
            <boxGeometry args={[0.9, 0.02, 0.22]} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

/** Rings rising from the buzzer while it plays, so a note is visible with the sound off. */
function SoundRings() {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((ring, i) => {
      const t = (clock.elapsedTime * 1.6 + i / 3) % 1;
      ring.position.y = 0.85 + t * 0.9;
      ring.scale.setScalar(0.6 + t * 0.9);
      ((ring as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    });
  });
  return (
    <group ref={group}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.56, 40]} />
          <meshBasicMaterial color="#f5c518" transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Drag across the knob to turn it: right = clockwise. */
function KnobGrip({ actions }: { actions?: PartActions }) {
  const start = useRef<{ x: number; pos: number } | null>(null);
  return (
    <mesh
      position={[0, 1.05, 0]}
      onPointerDown={(e) => {
        grab(e);
        start.current = { x: e.clientX, pos: actions?.knob?.() ?? 0.5 };
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        e.stopPropagation();
        actions?.turn?.(start.current.pos + (e.clientX - start.current.x) / 220);
      }}
      onPointerUp={() => (start.current = null)}
      onLostPointerCapture={() => (start.current = null)}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "ew-resize";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <cylinderGeometry args={[0.7, 0.7, 0.8, 24]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/**
 * A hand held over the sensor (its cans point up). The height grows with the distance,
 * capped so a far hand stays on screen; the slider in the side panel sets the distance.
 */
function Hand({ cm }: { cm: number }) {
  const y = 1.8 + Math.min(cm, 60) * 0.09;
  const skin = plastic("#e7b48f", 0.65);
  return (
    <group position={[0, y, 0]}>
      <RBox size={[2.2, 0.32, 1.5]} pos={[0, 0, 0]} radius={0.15} material={skin} />
      {[-0.75, -0.25, 0.25, 0.75].map((x, i) => (
        <RBox key={x} size={[0.36, 0.28, 1.1 + (i === 1 || i === 2 ? 0.2 : 0)]} pos={[x, 0, -1.2 - (i === 1 || i === 2 ? 0.1 : 0)]} radius={0.13} material={skin} />
      ))}
      {/* a thin line down to the sensor, so the gap reads as a distance */}
      <mesh position={[0, -y / 2 + 0.6, 0]} material={plastic("#f5c518", 0.5)}>
        <boxGeometry args={[0.03, Math.max(0.01, y - 1.2), 0.03]} />
      </mesh>
    </group>
  );
}

/** Draws the pixels (lit = pale blue-white, like an SSD1306) and tells three.js to upload them. */
function paintScreen(canvas: HTMLCanvasElement, tex: THREE.CanvasTexture, pixels: Uint8Array | undefined) {
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(OLED_W, OLED_H);
  for (let i = 0; i < OLED_W * OLED_H; i++) {
    const lit = pixels?.[i] === 1;
    img.data[i * 4] = lit ? 214 : 4;
    img.data[i * 4 + 1] = lit ? 241 : 6;
    img.data[i * 4 + 2] = lit ? 255 : 10;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  tex.needsUpdate = true;
}

/** The OLED's 128 × 64 pixels, drawn sharp (no smoothing), lit like a real screen. */
function OledPicture({ screen }: { screen?: { pixels: Uint8Array; version: number; on: boolean } }) {
  const { canvas, tex } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = OLED_W;
    canvas.height = OLED_H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return { canvas, tex };
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const version = screen?.version ?? -1;
  const on = screen?.on ?? false;
  const pixels = screen?.pixels;
  useLayoutEffect(() => paintScreen(canvas, tex, on ? pixels : undefined), [canvas, tex, version, on, pixels]);
  // the picture's top row is at the pin header, like the real module
  return (
    <mesh position={[0, 0.142, 0.03]} rotation={[-Math.PI / 2, 0, Math.PI]}>
      <planeGeometry args={[2.3, 1.15]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

let meshTopTex: THREE.Material | null = null;
/** The woven mesh over an ultrasonic transducer. */
function meshTop(): THREE.Material {
  if (meshTopTex) return meshTopTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#2b2f33";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#0e1012";
  for (let y = 0; y < 128; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < 128; x += 6) g.fillRect(x, y, 3, 3);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  meshTopTex = new THREE.MeshStandardMaterial({ map: t, roughness: 1, envMapIntensity: 0.25 });
  return meshTopTex;
}

let canInsideMat: THREE.Material | null = null;
/** The inside wall of a transducer can: aluminium, but in its own shadow. */
function canInside(): THREE.Material {
  canInsideMat ??= new THREE.MeshStandardMaterial({ color: "#6d7378", metalness: 0.7, roughness: 0.5, side: THREE.BackSide, envMapIntensity: 0.5 });
  return canInsideMat;
}

let glassMat: THREE.Material | null = null;
function glass(): THREE.Material {
  glassMat ??= new THREE.MeshPhysicalMaterial({ color: "#0c0f14", roughness: 0.08, clearcoat: 1, metalness: 0.2 });
  return glassMat;
}

/** The SG90: a translucent blue case with mounting tabs, a white arm, and a lead ending in a 3-pin plug. */
function ServoBody({ angle }: { angle: number }) {
  const L = PART_LAYOUT.servo;
  const body = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#2f63c8", roughness: 0.3, transmission: 0.25, thickness: 1, clearcoat: 0.6 }),
    [],
  );
  const hornHoles = useMemo<V3[]>(() => Array.from({ length: 5 }, (_, i) => [0.35 + i * 0.28, 0.07, 0] as V3), []);
  return (
    <group>
      <RBox size={[2.3, 2.2, L.d]} pos={[0, 1.1, 0]} radius={0.08} material={body} />
      <RBox size={[L.w, 0.22, L.d]} pos={[0, 1.6, 0]} radius={0.05} material={body} />
      {[-1.42, 1.42].map((x) => (
        <mesh key={x} position={[x, 1.712, 0]} rotation={[-Math.PI / 2, 0, 0]} material={blackPlastic()}>
          <circleGeometry args={[0.1, 16]} />
        </mesh>
      ))}
      <mesh position={[-0.2, 1.0, L.d / 2 + 0.003]} material={plastic("#e8edf3", 0.7)}>
        <planeGeometry args={[1.5, 0.7]} />
      </mesh>
      <mesh position={[-0.55, 2.3, 0]} geometry={cylGeo(0.5, 0.2, 32)} material={body} />
      <mesh position={[-0.55, 2.47, 0]} geometry={cylGeo(0.22, 0.16, 24)} material={plastic("#f4f5f2", 0.5)} />
      <group position={[-0.55, 2.55, 0]} rotation={[0, ((angle - 90) * Math.PI) / 180, 0]}>
        <RBox size={[1.95, 0.13, 0.34]} pos={[0.8, 0, 0]} radius={0.06} material={plastic("#f4f5f2", 0.5)} />
        <Instanced geometry={cylGeo(0.04, 0.005, 10)} material={plastic("#9aa0a4", 0.6)} positions={hornHoles} />
      </group>
      {["#6b4226", "#d93a2b", "#f2994a"].map((c, i) => (
        <mesh key={c} position={[(i - 1) * 0.12, 0.25, L.d / 2 + 0.45]} rotation={[Math.PI / 2, 0, 0]} geometry={cylGeo(0.055, 0.9, 10)} material={plastic(c, 0.45)} />
      ))}
      {/* the plug: a black 3-pin female socket, its holes facing up for the jumper wires */}
      <RBox size={[0.82, SERVO_PLUG.h, 0.32]} pos={[0, SERVO_PLUG.h / 2, SERVO_PLUG.z]} radius={0.03} material={blackPlastic()} />
      <Instanced geometry={boxGeo(0.1, 0.004, 0.1)} material={hole()} positions={[-1, 0, 1].map((i) => [i * PITCH, SERVO_PLUG.h + 0.001, SERVO_PLUG.z] as V3)} />
    </group>
  );
}

/** A module on the bench, in its own frame (the parent group places and turns it). */
export default function PartModel({ partId, look, actions }: { partId: string; look: PartLook; actions?: PartActions }) {
  const L = PART_LAYOUT[partId];
  if (!L) return null;
  if (partId === "servo") return <ServoBody angle={look.angle ?? 90} />;
  const top = PART_BOARD_Y + L.h;
  const holes: V3[] = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * (L.w / 2 - 0.2), top + 0.001, sz * (L.d / 2 - 0.2)] as V3));
  return (
    <group>
      <RBox size={[L.w, L.h, L.d]} pos={[0, PART_BOARD_Y + L.h / 2, 0]} radius={0.05} material={solderMask(L.color)} />
      <BoardArt w={L.w} d={L.d} y={top + 0.001} draw={moduleArt(partId)} />
      <Silkscreen w={L.w} d={L.d} y={top + 0.002} texts={moduleSilk(partId)} />
      {holes.map((p, i) => (
        <MountHole key={i} pos={p} r={0.13} />
      ))}
      <Instanced geometry={cylGeo(0.06, PART_BOARD_Y, 10)} material={tin()} positions={holes.map(([x, , z]) => [x, PART_BOARD_Y / 2, z] as V3)} />
      <MaleHeader count={L.header.length} pos={[0, top, L.d / 2 - 0.18]} />
      <group position={[0, top, 0]}>
        <Component partId={partId} look={look} actions={actions} />
      </group>
      {/* pads under the header pins */}
      <Instanced geometry={boxGeo(0.16, 0.004, 0.16)} material={gold()} positions={L.header.map((_, i) => [(i - (L.header.length - 1) / 2) * PITCH, top + 0.002, L.d / 2 - 0.18] as V3)} />
    </group>
  );
}
