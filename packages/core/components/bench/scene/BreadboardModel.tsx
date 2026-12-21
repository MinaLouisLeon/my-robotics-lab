"use client";

import { useMemo } from "react";
import { BB_SIZE, bbColumnX, bbLocalHoles, PITCH } from "../../../lib/bench/layout";
import { BB_COLUMNS } from "../../../lib/sim/parts";
import { boxGeo, hole, Instanced, onTop, plastic, RBox, Silkscreen, type SilkText, type V3 } from "./kit";

const { w: W, d: D, h: H } = BB_SIZE;
const RAIL_LINE = { top: [-2.4, -1.75], bottom: [1.75, 2.4] }; // [red, blue] for the top pair, [blue, red] below

/** Row letters down both ends, column numbers every five, and + / − at the rails. */
function silk(): SilkText[] {
  const t: SilkText[] = [];
  const rowZ = bbLocalHoles().filter((h) => /^[A-J]1$/.test(h.id));
  for (const h of rowZ) {
    t.push({ text: h.id[0].toLowerCase(), x: bbColumnX(1) - 0.24, z: h.pos[2], size: 0.07 });
    t.push({ text: h.id[0].toLowerCase(), x: bbColumnX(BB_COLUMNS) + 0.24, z: h.pos[2], size: 0.07 });
  }
  for (let c = 1; c <= BB_COLUMNS; c++) {
    if (c === 1 || c % 5 === 0) {
      t.push({ text: String(c), x: bbColumnX(c), z: -1.6, size: 0.06 });
      t.push({ text: String(c), x: bbColumnX(c), z: 1.6, size: 0.06 });
    }
  }
  for (const x of [-W / 2 + 0.22, W / 2 - 0.22]) {
    t.push({ text: "+", x, z: -2.2, size: 0.11 }, { text: "−", x, z: -1.95, size: 0.11 });
    t.push({ text: "−", x, z: 1.95, size: 0.11 }, { text: "+", x, z: 2.2, size: 0.11 });
  }
  return t;
}

const LINES = [
  { z: RAIL_LINE.top[0], color: "#d23a2c" },
  { z: RAIL_LINE.top[1], color: "#2c63c9" },
  { z: RAIL_LINE.bottom[0], color: "#2c63c9" },
  { z: RAIL_LINE.bottom[1], color: "#d23a2c" },
].map((l) => ({ x1: -W / 2 + 0.45, x2: W / 2 - 0.45, z1: l.z, z2: l.z, width: 0.035, color: l.color }));

/** A white half-size breadboard: 30 columns of a–e / f–j, and a pair of power rails on each long side. */
export default function BreadboardModel({ pins }: { pins?: React.ReactNode }) {
  const holes = useMemo<V3[]>(() => bbLocalHoles().map((h) => [h.pos[0], H + 0.001, h.pos[2]]), []);
  const texts = useMemo(() => silk(), []);
  const body = plastic("#f3f1ea", 0.55);
  return (
    <group>
      <RBox size={[W, H, D]} pos={[0, H / 2, 0]} radius={0.08} material={body} />
      {/* the centre channel that a chip straddles */}
      <mesh position={[0, H - 0.05, 0]} material={plastic("#d9d5ca", 0.6)}>
        <boxGeometry args={[W - 0.5, 0.1, 0.3]} />
      </mesh>
      {/* grooves that set the rails apart */}
      {[-1.6, 1.6].map((z) => (
        <mesh key={z} position={[0, H + 0.001, z + (z < 0 ? -0.08 : 0.08)]} rotation={[-Math.PI / 2, 0, 0]} material={onTop("#e2ded3", 0.6)}>
          <planeGeometry args={[W - 0.3, 0.05]} />
        </mesh>
      ))}
      <Silkscreen w={W} d={D} y={H + 0.002} texts={texts} lines={LINES} color="#6b6f73" />
      <Instanced geometry={boxGeo(PITCH * 0.42, 0.004, PITCH * 0.42)} material={hole()} positions={holes} />
      {pins}
    </group>
  );
}
