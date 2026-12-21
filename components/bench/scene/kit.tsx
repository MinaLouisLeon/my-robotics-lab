"use client";

// Shared building blocks for the bench models: materials, rounded boxes,
// header pins and silkscreen labels. Everything is built in code: no model files.

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";

export type V3 = [number, number, number];

// ---------- materials (created once, shared by every model) ----------

const mats = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = mats.get(key) as T | undefined;
  if (!m) {
    m = make();
    mats.set(key, m);
  }
  return m;
}

/** Solder mask: a glossy coat over the board colour. */
export const solderMask = (color: string) =>
  cached(`mask${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.18 }));
export const gold = () => cached("gold", () => new THREE.MeshStandardMaterial({ color: "#e2b54a", metalness: 1, roughness: 0.22 }));
export const tin = () => cached("tin", () => new THREE.MeshStandardMaterial({ color: "#d9dde0", metalness: 1, roughness: 0.28 }));
export const steel = () => cached("steel", () => new THREE.MeshStandardMaterial({ color: "#c4cace", metalness: 0.9, roughness: 0.32 }));
export const aluminium = () => cached("alu", () => new THREE.MeshStandardMaterial({ color: "#d8dcdf", metalness: 0.85, roughness: 0.4 }));
export const blackPlastic = () => cached("blackP", () => new THREE.MeshStandardMaterial({ color: "#1c1e21", roughness: 0.62 }));
export const epoxy = () => cached("epoxy", () => new THREE.MeshStandardMaterial({ color: "#16181b", roughness: 0.38 }));
/** Hole black: drawn over the surface it sits on (polygon offset), so it never flickers against it. */
export const hole = () =>
  cached("hole", () => new THREE.MeshBasicMaterial({ color: "#050607", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
/** A flat layer lying on a part's top face (a groove, a strip): drawn over that face, never flickering against it. */
export const onTop = (color: string, rough = 0.5) =>
  cached(`top${color}${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
export const plastic = (color: string, rough = 0.5) =>
  cached(`p${color}${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough }));

// ---------- shapes ----------

/** A box with softly rounded edges: the edges catch the light like real parts. */
export function RBox({
  size,
  pos = [0, 0, 0],
  radius = 0.03,
  material,
  castShadow = true,
}: {
  size: V3;
  pos?: V3;
  radius?: number;
  material: THREE.Material;
  castShadow?: boolean;
}) {
  const r = Math.min(radius, Math.min(...size) / 2 - 0.001);
  return <RoundedBox args={size} radius={r} smoothness={3} position={pos} material={material} castShadow={castShadow} receiveShadow />;
}

/** Many copies of one small mesh (pins, holes, SMD parts) drawn in a single call. */
export function Instanced({
  geometry,
  material,
  positions,
  rotation,
  castShadow,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  positions: V3[];
  rotation?: V3;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation ?? [0, 0, 0])));
    const one = new THREE.Vector3(1, 1, 1);
    positions.forEach((p, i) => ref.current!.setMatrixAt(i, m.compose(new THREE.Vector3(...p), q, one)));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [positions, rotation]);
  return <instancedMesh ref={ref} args={[geometry, material, positions.length]} castShadow={castShadow} />;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
export function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const k = `b${w},${h},${d}`;
  let g = geoCache.get(k);
  if (!g) geoCache.set(k, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
}
export function cylGeo(r: number, h: number, seg = 16): THREE.BufferGeometry {
  const k = `c${r},${h},${seg}`;
  let g = geoCache.get(k);
  if (!g) geoCache.set(k, (g = new THREE.CylinderGeometry(r, r, h, seg)));
  return g;
}

/** A row of male header pins on a black plastic spacer, as on every module. */
export function MaleHeader({ count, pos, pitch = 0.254 }: { count: number; pos: V3; pitch?: number }) {
  const xs = useMemo(() => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * pitch), [count, pitch]);
  const pins = useMemo<V3[]>(() => xs.map((x) => [x, 0.2, 0]), [xs]);
  return (
    <group position={pos}>
      <RBox size={[count * pitch - 0.01, 0.25, pitch - 0.01]} pos={[0, 0.125, 0]} radius={0.02} material={blackPlastic()} />
      <Instanced geometry={boxGeo(0.064, 0.85, 0.064)} material={gold()} positions={pins} castShadow />
    </group>
  );
}

/** Mounting hole: a tinned ring with a hole through the board. */
export function MountHole({ pos, r = 0.16 }: { pos: V3; r?: number }) {
  return (
    <group position={pos}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} material={tin()}>
        <ringGeometry args={[r * 0.62, r, 24]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} material={hole()}>
        <circleGeometry args={[r * 0.62, 24]} />
      </mesh>
    </group>
  );
}

// ---------- silkscreen ----------

export interface SilkText {
  text: string;
  x: number; // cm, from the board centre
  z: number;
  size: number; // cm (cap height, roughly)
  rot?: number; // radians, in the board plane
  weight?: number;
  align?: CanvasTextAlign;
}

/** White silkscreen print as a transparent texture, laid just above a board's top. */
export function Silkscreen({
  w,
  d,
  y,
  texts,
  lines = [],
  color = "#f4f7f6",
  glow = 0.22,
}: {
  w: number;
  d: number;
  y: number;
  texts: SilkText[];
  lines?: { x1: number; z1: number; x2: number; z2: number; width?: number; color?: string }[];
  color?: string;
  /** Self-light: white print stays crisp; set 0 for dark print such as chip markings. */
  glow?: number;
}) {
  const tex = useMemo(() => {
    const px = 160; // texture pixels per cm
    const cv = document.createElement("canvas");
    cv.width = Math.round(w * px);
    cv.height = Math.round(d * px);
    const g = cv.getContext("2d")!;
    const X = (x: number) => (x + w / 2) * px;
    const Z = (z: number) => (z + d / 2) * px;
    for (const l of lines) {
      g.strokeStyle = l.color ?? color;
      g.lineWidth = (l.width ?? 0.03) * px;
      g.beginPath();
      g.moveTo(X(l.x1), Z(l.z1));
      g.lineTo(X(l.x2), Z(l.z2));
      g.stroke();
    }
    g.fillStyle = color;
    g.textBaseline = "middle";
    for (const t of texts) {
      g.save();
      g.translate(X(t.x), Z(t.z));
      if (t.rot) g.rotate(t.rot);
      g.textAlign = t.align ?? "center";
      g.font = `${t.weight ?? 700} ${t.size * px * 1.35}px "Atkinson Hyperlegible Next", Arial, sans-serif`;
      g.fillText(t.text, 0, 0);
      g.restore();
    }
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    return tx;
  }, [w, d, texts, lines, color]);
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial
        map={tex}
        emissiveMap={tex}
        emissive="#ffffff"
        emissiveIntensity={glow}
        transparent
        roughness={0.5}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

/** Draws on a board-sized canvas: X / Z turn board cm into canvas pixels, px is pixels per cm. */
export type BoardDraw = (g: CanvasRenderingContext2D, X: (x: number) => number, Z: (z: number) => number, px: number) => void;

/**
 * Artwork under the silkscreen, such as copper traces seen through the solder mask.
 * `draw` must be a stable (module-level) function: the texture is made once.
 */
export function BoardArt({ w, d, y, draw, px = 160 }: { w: number; d: number; y: number; draw: BoardDraw; px?: number }) {
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = Math.round(w * px);
    cv.height = Math.round(d * px);
    const g = cv.getContext("2d")!;
    draw(g, (x) => (x + w / 2) * px, (z) => (z + d / 2) * px, px);
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    return tx;
  }, [w, d, draw, px]);
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w, d]} />
      <meshPhysicalMaterial map={tex} transparent roughness={0.4} clearcoat={1} clearcoatRoughness={0.18} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}
