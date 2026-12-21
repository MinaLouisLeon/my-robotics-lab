import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { HOME, pinSpots, toWorld, type Vec3 } from "../layout";

describe("toWorld", () => {
  it("matches a three.js group with the same position and quarter turns", () => {
    const local: Vec3 = [1.3, 0.7, -0.4];
    for (let rot = 0; rot < 4; rot++) {
      const p = { x: 2.5, z: -3, rot };
      const g = new THREE.Object3D();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = (rot * Math.PI) / 2;
      g.updateMatrixWorld();
      const v = g.localToWorld(new THREE.Vector3(...local));
      const w = toWorld(local, p);
      expect(w[0]).toBeCloseTo(v.x, 6);
      expect(w[1]).toBeCloseTo(v.y, 6);
      expect(w[2]).toBeCloseTo(v.z, 6);
    }
  });
});

describe("pinSpots", () => {
  it("moves every pin by exactly the drag distance", () => {
    for (const part of ["uno", "breadboard", "led", "servo"]) {
      const a = HOME[part];
      const b = { ...a, x: a.x + 1.5, z: a.z - 2 };
      const before = pinSpots(part, part, a);
      const after = pinSpots(part, part, b);
      expect(before.length).toBeGreaterThan(0);
      before.forEach((s, i) => {
        expect(after[i].pos[0] - s.pos[0]).toBeCloseTo(1.5, 6);
        expect(after[i].pos[2] - s.pos[2]).toBeCloseTo(-2, 6);
      });
    }
  });
});
