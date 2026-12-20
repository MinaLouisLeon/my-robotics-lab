"use client";

import { useMemo, useState } from "react";
import * as THREE from "three";
import { pinPosition, wireColour, wirePath, type WireRole } from "@/lib/bench/layout";
import type { PinRef } from "@/lib/sim/circuit";

interface WireView {
  id: string;
  a: PinRef;
  b: PinRef;
  role: WireRole;
  index: number;
}

function Jumper({ wire, partOf, selected, onSelect }: { wire: WireView; partOf: (i: string) => string | undefined; selected: boolean; onSelect: () => void }) {
  const [hover, setHover] = useState(false);
  const geo = useMemo(() => {
    const a = pinPosition(wire.a, partOf);
    const b = pinPosition(wire.b, partOf);
    if (!a || !b) return null;
    const curve = new THREE.CatmullRomCurve3(wirePath(a, b).map((p) => new THREE.Vector3(...p)), false, "centripetal");
    return new THREE.TubeGeometry(curve, 64, 0.055, 8, false);
  }, [wire.a, wire.b, partOf]);
  if (!geo) return null;
  const colour = wireColour(wire.role, wire.index);
  return (
    <mesh
      geometry={geo}
      castShadow
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <meshStandardMaterial
        color={colour}
        roughness={0.45}
        emissive={selected || hover ? "#f5c518" : "#000"}
        emissiveIntensity={selected ? 0.6 : hover ? 0.3 : 0}
      />
    </mesh>
  );
}

export default function Wires({
  wires,
  partOf,
  selected,
  onSelect,
}: {
  wires: WireView[];
  partOf: (i: string) => string | undefined;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <group>
      {wires.map((w) => (
        <Jumper key={w.id} wire={w} partOf={partOf} selected={selected === w.id} onSelect={() => onSelect(w.id)} />
      ))}
    </group>
  );
}
