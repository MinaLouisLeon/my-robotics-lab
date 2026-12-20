"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { pinPosition, wireColour, wirePath, type Placement, type Vec3, type WireRole } from "@/lib/bench/layout";
import type { PinRef } from "@/lib/sim/circuit";

interface WireView {
  id: string;
  a: PinRef;
  b: PinRef;
  role: WireRole;
  index: number;
}

/** Where parts are. `position`, when given, finds a pin's place instead of the course bench's layout (the robot bench). */
type Lookup = { partOf: (i: string) => string | undefined; placementOf: (i: string) => Placement; position?: (r: PinRef) => Vec3 | null };

type WireHover = (info: { x: number; y: number } | null) => void;

function Jumper({ wire, lookup, selected, onSelect, onHover }: { wire: WireView; lookup: Lookup; selected: boolean; onSelect: () => void; onHover: WireHover }) {
  const [hover, setHover] = useState(false);
  // `lookup` changes whenever a part moves, so the wire is rebuilt and follows it
  const geo = useMemo(() => {
    const at = (r: PinRef) => (lookup.position ? lookup.position(r) : pinPosition(r, lookup.partOf, lookup.placementOf));
    const a = at(wire.a);
    const b = at(wire.b);
    if (!a || !b) return null;
    const curve = new THREE.CatmullRomCurve3(wirePath(a, b).map((p) => new THREE.Vector3(...p)), false, "centripetal");
    return new THREE.TubeGeometry(curve, 64, 0.055, 8, false);
  }, [wire.a, wire.b, lookup]);
  useEffect(() => () => geo?.dispose(), [geo]);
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
        onHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
      }}
      onPointerMove={(e) => onHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
        onHover(null);
      }}
      onPointerDown={(e) => e.stopPropagation()}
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
  lookup,
  selected,
  onSelect,
  onHover,
}: {
  wires: WireView[];
  lookup: Lookup;
  selected: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string, info: { x: number; y: number } | null) => void;
}) {
  return (
    <group>
      {wires.map((w) => (
        <Jumper key={w.id} wire={w} lookup={lookup} selected={selected === w.id} onSelect={() => onSelect(w.id)} onHover={(h) => onHover(w.id, h)} />
      ))}
    </group>
  );
}
