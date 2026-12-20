"use client";

import * as THREE from "three";
import { MAT, PITCH, UNO_HEADERS, UNO_SIZE } from "@/lib/bench/layout";

/** The self-healing cutting mat: 1 cm grid, stronger lines every 5 cm, numbered ruler edges. */
export function makeMatTexture(): THREE.CanvasTexture {
  const pxPerCm = 32;
  const w = MAT.w * pxPerCm;
  const h = MAT.d * pxPerCm;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#1f5c4f";
  g.fillRect(0, 0, w, h);
  for (let x = 0; x <= MAT.w; x++) {
    g.strokeStyle = x % 5 === 0 ? "rgba(214,236,226,0.42)" : "rgba(214,236,226,0.16)";
    g.lineWidth = x % 5 === 0 ? 2 : 1;
    g.beginPath();
    g.moveTo(x * pxPerCm + 0.5, 0);
    g.lineTo(x * pxPerCm + 0.5, h);
    g.stroke();
  }
  for (let y = 0; y <= MAT.d; y++) {
    g.strokeStyle = y % 5 === 0 ? "rgba(214,236,226,0.42)" : "rgba(214,236,226,0.16)";
    g.lineWidth = y % 5 === 0 ? 2 : 1;
    g.beginPath();
    g.moveTo(0, y * pxPerCm + 0.5);
    g.lineTo(w, y * pxPerCm + 0.5);
    g.stroke();
  }
  // a diagonal 45° guide, as printed on real cutting mats
  g.strokeStyle = "rgba(214,236,226,0.12)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, h);
  g.lineTo(h, 0);
  g.stroke();
  g.fillStyle = "rgba(214,236,226,0.55)";
  g.font = `600 ${pxPerCm * 0.42}px sans-serif`;
  for (let x = 5; x < MAT.w; x += 5) g.fillText(String(x), x * pxPerCm + 4, pxPerCm * 0.55);
  for (let y = 5; y < MAT.d; y += 5) g.fillText(String(y), 4, y * pxPerCm - 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The Uno's top silkscreen: pin names next to the headers, white on the teal board. */
export function makeUnoTexture(): THREE.CanvasTexture {
  const px = 100; // pixels per cm
  const w = Math.round(UNO_SIZE.w * px);
  const h = Math.round(UNO_SIZE.d * px);
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#00878f";
  g.fillRect(0, 0, w, h);
  // copper traces, faint
  g.strokeStyle = "rgba(0,60,66,0.35)";
  g.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    const y = 90 + i * 26;
    g.moveTo(40, y);
    g.lineTo(w * 0.35 + i * 9, y);
    g.lineTo(w * 0.35 + i * 9 + 40, y + 40);
    g.stroke();
  }
  g.fillStyle = "#f2f7f6";
  g.textAlign = "center";
  const toPx = (x: number, z: number): [number, number] => [(x + UNO_SIZE.w / 2) * px, (z + UNO_SIZE.d / 2) * px];
  for (const row of UNO_HEADERS) {
    const back = row.z < 0;
    row.pins.forEach((id, i) => {
      if (!id) return;
      const [x, y] = toPx(row.x0 + i * PITCH, row.z);
      const label = id.startsWith("D") ? ([3, 5, 6, 9, 10, 11].includes(Number(id.slice(1))) ? "~" : "") + id.slice(1) : id.replace(/^GND\d$/, "GND").replace("3V3", "3.3V");
      g.save();
      g.translate(x, y + (back ? 34 : -34));
      g.rotate(-Math.PI / 2);
      g.font = "600 13px sans-serif";
      g.textAlign = back ? "right" : "left";
      g.fillText(label, 0, 5);
      g.restore();
    });
  }
  g.font = "700 22px sans-serif";
  g.textAlign = "left";
  g.fillText("DIGITAL (PWM ~)", toPx(-0.2, 0)[0], toPx(0, -1.55)[1]);
  g.fillText("POWER", toPx(-0.4, 0)[0], toPx(0, 1.75)[1]);
  g.fillText("ANALOG IN", toPx(1.6, 0)[0], toPx(0, 1.75)[1]);
  g.font = "800 64px sans-serif";
  g.fillText("UNO", toPx(0.7, 0)[0], toPx(0, -0.15)[1]);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
