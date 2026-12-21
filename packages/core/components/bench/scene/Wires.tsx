"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { pinPosition, wireColour, wirePath, type Placement, type Vec3, type WireRole } from "../../../lib/bench/layout";
import type { PinRef } from "../../../lib/sim/circuit";

interface WireView {
  id: string;
  a: PinRef;
  b: PinRef;
  role: WireRole;
  index: number;
}

/**
 * Where parts are. `position`, when given, finds a pin's place instead of the course bench's layout; `path`, when it
 * has one, is the wire's routed path (lib/bench/routing.ts).
 */
type Lookup = {
  partOf: (i: string) => string | undefined;
  placementOf: (i: string) => Placement;
  position?: (r: PinRef) => Vec3 | null;
  path?: (id: string) => Vec3[] | undefined;
};

/** A right-angle path with each corner rounded (radius r), as close points for a smooth curve. */
function rounded(pts: Vec3[], r = 0.14): THREE.Vector3[] {
  const v = pts.map((p) => new THREE.Vector3(...p));
  const out: THREE.Vector3[] = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i - 1];
    const b = v[i];
    const c = v[i + 1];
    const ra = Math.min(r, a.distanceTo(b) / 2);
    const rc = Math.min(r, c.distanceTo(b) / 2);
    const p1 = b.clone().add(a.clone().sub(b).setLength(ra));
    const p2 = b.clone().add(c.clone().sub(b).setLength(rc));
    for (let t = 0; t <= 1; t += 0.25) {
      // quadratic Bézier from p1 through the corner to p2
      const q = p1.clone().multiplyScalar((1 - t) ** 2).add(b.clone().multiplyScalar(2 * t * (1 - t))).add(p2.clone().multiplyScalar(t * t));
      out.push(q);
    }
  }
  out.push(v[v.length - 1]);
  return out.filter((p, i) => i === 0 || p.distanceTo(out[i - 1]) > 1e-4);
}

type WireHover = (info: { x: number; y: number } | null) => void;

function Jumper({ wire, lookup, selected, onSelect, onHover }: { wire: WireView; lookup: Lookup; selected: boolean; onSelect: (at: Vec3) => void; onHover: WireHover }) {
  const [hover, setHover] = useState(false);
  // `lookup` changes whenever a part moves, so the wire is rebuilt and follows it
  const geo = useMemo(() => {
    const routed = lookup.path?.(wire.id);
    if (routed && routed.length >= 2) {
      const pts = rounded(routed);
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0);
      // enough samples that a 1 cm arch over a crossing wire keeps its shape on a long wire
      const length = pts.reduce((sum, p, i) => (i ? sum + p.distanceTo(pts[i - 1]) : 0), 0);
      curve.arcLengthDivisions = Math.max(200, Math.ceil(length / 0.02));
      return new THREE.TubeGeometry(curve, Math.min(2000, Math.max(pts.length * 6, Math.ceil(length / 0.06))), 0.055, 8, false);
    }
    const at = (r: PinRef) => (lookup.position ? lookup.position(r) : pinPosition(r, lookup.partOf, lookup.placementOf));
    const a = at(wire.a);
    const b = at(wire.b);
    if (!a || !b) return null;
    const curve = new THREE.CatmullRomCurve3(wirePath(a, b).map((p) => new THREE.Vector3(...p)), false, "centripetal");
    return new THREE.TubeGeometry(curve, 64, 0.055, 8, false);
  }, [wire.id, wire.a, wire.b, lookup]);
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
        onSelect([e.point.x, e.point.y, e.point.z]);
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
  /** A wire was clicked, at this point (world). */
  onSelect: (id: string, at: Vec3) => void;
  onHover: (id: string, info: { x: number; y: number } | null) => void;
}) {
  return (
    <group>
      {wires.map((w) => (
        <Jumper key={w.id} wire={w} lookup={lookup} selected={selected === w.id} onSelect={(at) => onSelect(w.id, at)} onHover={(h) => onHover(w.id, h)} />
      ))}
    </group>
  );
}
