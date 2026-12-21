"use client";

import { useMemo } from "react";
import { BB830, bb830LocalHoles } from "@/lib/bench/robotLayout";
import { PITCH } from "@/lib/bench/layout";
import { holeGridPos } from "@/lib/sim/parts";
import { boxGeo, hole, Instanced, onTop, plastic, RBox, Silkscreen, type SilkText, type V3 } from "@/components/bench/scene/kit";

const { w: W, d: D, h: H, columns: COLS, railHoles: RAIL } = BB830;
const colX = (c: number) => holeGridPos(`A${c}`, COLS, RAIL)![0] * PITCH;
const rowZ = (r: string) => holeGridPos(`${r}1`, COLS, RAIL)![1] * PITCH;
const RAIL_Z = { TP: -8.5 * PITCH, TN: -7.5 * PITCH, BN: 7.5 * PITCH, BP: 8.5 * PITCH };

/** Row letters at both ends, column numbers every five, + / − at the rails. */
function silk(): SilkText[] {
  const t: SilkText[] = [];
  for (const r of "ABCDEFGHIJ") {
    t.push({ text: r.toLowerCase(), x: colX(1) - 0.26, z: rowZ(r), size: 0.07 });
    t.push({ text: r.toLowerCase(), x: colX(COLS) + 0.26, z: rowZ(r), size: 0.07 });
  }
  for (let c = 1; c <= COLS; c++) {
    if (c === 1 || c % 5 === 0) {
      t.push({ text: String(c), x: colX(c), z: rowZ("A") - 0.27, size: 0.06 });
      t.push({ text: String(c), x: colX(c), z: rowZ("J") + 0.27, size: 0.06 });
    }
  }
  for (const x of [-W / 2 + 0.24, W / 2 - 0.24]) {
    t.push({ text: "+", x, z: RAIL_Z.TP, size: 0.11 }, { text: "−", x, z: RAIL_Z.TN, size: 0.11 });
    t.push({ text: "−", x, z: RAIL_Z.BN, size: 0.11 }, { text: "+", x, z: RAIL_Z.BP, size: 0.11 });
  }
  return t;
}

const LINES = [
  { z: RAIL_Z.TP - 0.17, color: "#d23a2c" },
  { z: RAIL_Z.TN + 0.17, color: "#2c63c9" },
  { z: RAIL_Z.BN - 0.17, color: "#2c63c9" },
  { z: RAIL_Z.BP + 0.17, color: "#d23a2c" },
].map((l) => ({ x1: -W / 2 + 0.5, x2: W / 2 - 0.5, z1: l.z, z2: l.z, width: 0.035, color: l.color }));

/** A white full-size breadboard: 63 columns of a–e / f–j, and a pair of power rails on each long side. */
export default function Breadboard830Model({ pins }: { pins?: React.ReactNode }) {
  const holes = useMemo<V3[]>(() => bb830LocalHoles().map((h) => [h.pos[0], H + 0.001, h.pos[2]]), []);
  const texts = useMemo(() => silk(), []);
  return (
    <group>
      <RBox size={[W, H, D]} pos={[0, H / 2, 0]} radius={0.08} material={plastic("#f3f1ea", 0.55)} />
      {/* the centre channel that a chip or a button straddles */}
      <mesh position={[0, H - 0.05, 0]} material={plastic("#d9d5ca", 0.6)}>
        <boxGeometry args={[W - 0.5, 0.1, 0.3]} />
      </mesh>
      {/* grooves that set the rails apart */}
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, H + 0.001, sz * 1.68]} rotation={[-Math.PI / 2, 0, 0]} material={onTop("#e2ded3", 0.6)}>
          <planeGeometry args={[W - 0.3, 0.05]} />
        </mesh>
      ))}
      <Silkscreen w={W} d={D} y={H + 0.002} texts={texts} lines={LINES} color="#6b6f73" />
      <Instanced geometry={boxGeo(PITCH * 0.42, 0.004, PITCH * 0.42)} material={hole()} positions={holes} />
      {pins}
    </group>
  );
}
