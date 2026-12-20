"use client";

import { type ReactNode } from "react";
import { PART_BOARD_Y, PART_LAYOUT, PITCH } from "@/lib/bench/layout";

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
}

function Std({ color, metal = 0, rough = 0.6, emissive, glow = 0 }: { color: string; metal?: number; rough?: number; emissive?: string; glow?: number }) {
  return <meshStandardMaterial color={color} metalness={metal} roughness={rough} emissive={emissive ?? "#000"} emissiveIntensity={glow} toneMapped={!glow} />;
}

/** The parts' own components, sitting on the board (local space, board top at y = 0). */
function Component({ partId, look }: { partId: string; look: PartLook }) {
  switch (partId) {
    case "led": {
      const b = look.brightness ?? 0;
      return (
        <group position={[0, 0, -0.2]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.27, 0.5, 24]} />
            <Std color="#e0342a" rough={0.2} emissive="#ff3b2b" glow={b * 4} />
          </mesh>
          <mesh position={[0, 0.55, 0]} castShadow>
            <sphereGeometry args={[0.25, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Std color="#e0342a" rough={0.2} emissive="#ff3b2b" glow={b * 4} />
          </mesh>
          {b > 0 && <pointLight position={[0, 1.2, 0]} color="#ff4433" intensity={b * 6} distance={6} />}
        </group>
      );
    }
    case "rgb": {
      const { r, g, b } = look.rgb ?? { r: 0, g: 0, b: 0 };
      const on = Math.max(r, g, b);
      const col = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
      return (
        <group position={[0, 0, -0.2]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.27, 0.29, 0.5, 24]} />
            <Std color="#e8ecef" rough={0.3} emissive={on ? col : "#000"} glow={on * 3} />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <sphereGeometry args={[0.27, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Std color="#e8ecef" rough={0.3} emissive={on ? col : "#000"} glow={on * 3} />
          </mesh>
          {on > 0 && <pointLight position={[0, 1.2, 0]} color={col} intensity={on * 6} distance={6} />}
        </group>
      );
    }
    case "buzzer":
      return (
        <group position={[0, 0, -0.25]}>
          <mesh position={[0, 0.4, 0]} castShadow>
            <cylinderGeometry args={[0.6, 0.6, 0.8, 32]} />
            <Std color="#17191c" rough={0.5} />
          </mesh>
          <mesh position={[0, 0.81, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.02, 16]} />
            <Std color="#000" />
          </mesh>
        </group>
      );
    case "button": {
      const down = look.pressed ? 0.08 : 0;
      return (
        <group position={[0, 0, -0.25]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[0.65, 0.36, 0.65]} />
            <Std color="#1b1d20" />
          </mesh>
          <mesh position={[0, 0.46 - down, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.2, 0.22, 24]} />
            <Std color="#e2b714" rough={0.4} />
          </mesh>
        </group>
      );
    }
    case "pot": {
      const turn = ((look.position ?? 0.5) - 0.5) * (Math.PI * 1.5);
      return (
        <group position={[0, 0, -0.25]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <boxGeometry args={[1.0, 0.6, 1.0]} />
            <Std color="#2f6fd0" rough={0.5} />
          </mesh>
          <group position={[0, 0.6, 0]} rotation={[0, -turn, 0]}>
            <mesh position={[0, 0.3, 0]} castShadow>
              <cylinderGeometry args={[0.32, 0.34, 0.6, 24]} />
              <Std color="#eef1f2" rough={0.5} />
            </mesh>
            <mesh position={[0, 0.61, -0.18]}>
              <boxGeometry args={[0.06, 0.02, 0.28]} />
              <Std color="#17262b" />
            </mesh>
          </group>
        </group>
      );
    }
    case "hcsr04":
      return (
        <group position={[0, 0, -0.25]}>
          {[-1.25, 1.25].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh position={[0, 0.6, 0]} castShadow>
                <cylinderGeometry args={[0.8, 0.8, 1.2, 32]} />
                <Std color="#c3c9cd" metal={0.85} rough={0.35} />
              </mesh>
              <mesh position={[0, 1.205, 0]}>
                <cylinderGeometry args={[0.62, 0.62, 0.02, 32]} />
                <Std color="#2a2f33" rough={0.9} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.2, 0]}>
            <boxGeometry args={[0.5, 0.4, 0.3]} />
            <Std color="#c3c9cd" metal={0.8} rough={0.3} />
          </mesh>
        </group>
      );
    case "oled":
      return (
        <group position={[0, 0, -0.25]}>
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[2.5, 0.12, 1.6]} />
            <Std color="#0d0f12" rough={0.2} />
          </mesh>
          <mesh position={[0, 0.125, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.2, 1.1]} />
            <meshBasicMaterial color="#05070a" />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

/** The SG90: a blue case with mounting tabs, a white arm, and a lead ending in a 3-pin plug. */
function ServoBody({ angle }: { angle: number }) {
  const L = PART_LAYOUT.servo;
  return (
    <group>
      <mesh position={[0, 1.1, 0]} castShadow>
        <boxGeometry args={[2.3, 2.2, L.d]} />
        <Std color="#2a5fb0" rough={0.5} />
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <boxGeometry args={[L.w, 0.22, L.d]} />
        <Std color="#2a5fb0" rough={0.5} />
      </mesh>
      <mesh position={[-0.55, 2.35, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.3, 24]} />
        <Std color="#f1f3f4" />
      </mesh>
      <group position={[-0.55, 2.55, 0]} rotation={[0, ((angle - 90) * Math.PI) / 180, 0]}>
        <mesh position={[0.8, 0, 0]} castShadow>
          <boxGeometry args={[1.9, 0.12, 0.36]} />
          <Std color="#f1f3f4" />
        </mesh>
      </group>
      {/* lead: brown, red, orange, to the plug in front */}
      {["#6b4226", "#d93a2b", "#f2994a"].map((c, i) => (
        <mesh key={c} position={[(i - 1) * PITCH, 0.2, L.d / 2 + 0.45]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.9, 8]} />
          <Std color={c} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, L.d / 2 + 0.9]} castShadow>
        <boxGeometry args={[0.85, 0.4, 0.3]} />
        <Std color="#1b1d20" />
      </mesh>
    </group>
  );
}

/** A part on the bench: board, male header, component, name tag and its clickable pins. */
export default function PartModel({
  partId,
  name,
  look,
  pins,
}: {
  partId: string;
  name: string;
  look: PartLook;
  pins: ReactNode;
}) {
  const L = PART_LAYOUT[partId];
  if (!L) return null;
  const n = L.header.length;
  const headerZ = L.d / 2 - 0.18;
  return (
    <group name={name}>
      <group position={L.home} rotation={[0, L.front ? Math.PI : 0, 0]}>
        {partId === "servo" ? (
          <ServoBody angle={look.angle ?? 90} />
        ) : (
          <>
            {/* the module's board on four short standoffs */}
            <mesh position={[0, PART_BOARD_Y + L.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[L.w, L.h, L.d]} />
              <Std color={L.color} rough={0.55} />
            </mesh>
            {[-1, 1].flatMap((sx) =>
              [-1, 1].map((sz) => (
                <mesh key={`${sx}${sz}`} position={[sx * (L.w / 2 - 0.2), PART_BOARD_Y / 2, sz * (L.d / 2 - 0.2)]}>
                  <cylinderGeometry args={[0.08, 0.08, PART_BOARD_Y, 8]} />
                  <Std color="#c8ccd0" metal={0.7} />
                </mesh>
              )),
            )}
            {/* male header: black spacer and gold pins */}
            <mesh position={[0, PART_BOARD_Y + L.h + 0.125, headerZ]}>
              <boxGeometry args={[n * PITCH, 0.25, PITCH]} />
              <Std color="#1b1d20" />
            </mesh>
            {L.header.map((_, i) => (
              <mesh key={i} position={[(i - (n - 1) / 2) * PITCH, PART_BOARD_Y + L.h + 0.3, headerZ]}>
                <boxGeometry args={[0.064, 0.6, 0.064]} />
                <Std color="#d4af37" metal={0.9} rough={0.25} />
              </mesh>
            ))}
            <group position={[0, PART_BOARD_Y + L.h, 0]}>
              <Component partId={partId} look={look} />
            </group>
          </>
        )}
      </group>
      {/* pins are in world space (their positions come from the layout) */}
      {pins}
    </group>
  );
}
