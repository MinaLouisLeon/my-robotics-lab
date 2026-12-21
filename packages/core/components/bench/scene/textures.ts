"use client";

import * as THREE from "three";
import { MAT } from "../../../lib/bench/layout";

/** The self-healing cutting mat: 1 cm grid, stronger lines every 5 cm, numbered ruler edges. */
export function makeMatTexture(size: { w: number; d: number } = MAT): THREE.CanvasTexture {
  const pxPerCm = 32;
  const w = size.w * pxPerCm;
  const h = size.d * pxPerCm;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#aab5b0";
  g.fillRect(0, 0, w, h);
  for (let x = 0; x <= size.w; x++) {
    g.strokeStyle = x % 5 === 0 ? "rgba(36,58,52,0.42)" : "rgba(36,58,52,0.18)";
    g.lineWidth = x % 5 === 0 ? 2 : 1;
    g.beginPath();
    g.moveTo(x * pxPerCm + 0.5, 0);
    g.lineTo(x * pxPerCm + 0.5, h);
    g.stroke();
  }
  for (let y = 0; y <= size.d; y++) {
    g.strokeStyle = y % 5 === 0 ? "rgba(36,58,52,0.42)" : "rgba(36,58,52,0.18)";
    g.lineWidth = y % 5 === 0 ? 2 : 1;
    g.beginPath();
    g.moveTo(0, y * pxPerCm + 0.5);
    g.lineTo(w, y * pxPerCm + 0.5);
    g.stroke();
  }
  // a diagonal 45° guide, as printed on real cutting mats
  g.strokeStyle = "rgba(46,70,64,0.12)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, h);
  g.lineTo(h, 0);
  g.stroke();
  g.fillStyle = "rgba(46,70,64,0.6)";
  g.font = `600 ${pxPerCm * 0.42}px sans-serif`;
  for (let x = 5; x < size.w; x += 5) g.fillText(String(x), x * pxPerCm + 4, pxPerCm * 0.55);
  for (let y = 5; y < size.d; y += 5) g.fillText(String(y), 4, y * pxPerCm - 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
