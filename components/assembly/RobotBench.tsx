"use client";

// The assembly bench (plan W10, step A3): the robot's boards and parts on a wide mat, small parts plugged
// into the breadboards, jumper wires between them. For now it shows the whole 0.1.0 robot to look at:
// turn it, zoom, point at a pin or a part to see its name. The lessons (step A5) build it up step by step.

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Circuit, PartInstance, PinRef } from "@/lib/sim/circuit";
import { getPart, legPins } from "@/lib/sim/parts";
import "@/lib/sim/robotParts";
import { PITCH, type Placement, type Vec3, type WireRole } from "@/lib/bench/layout";
import { plugFrame, robotPinSpots, ROBOT_MAT } from "@/lib/bench/robotLayout";
import Studio from "@/components/bench/scene/Studio";
import Mat from "@/components/bench/scene/Mat";
import UnoModel from "@/components/bench/scene/UnoModel";
import PartModel from "@/components/bench/scene/PartModel";
import Pin, { type PinLook } from "@/components/bench/scene/Pin";
import Wires from "@/components/bench/scene/Wires";
import { CtrlWheelZoom } from "@/components/bench/BenchScene";
import Breadboard830Model from "./scene/Breadboard830Model";
import MegaModel from "./scene/MegaModel";
import {
  BatteryModel,
  CapacitorModel,
  EspModuleModel,
  Gy521Model,
  LineBoardModel,
  Mini560Model,
  MotorModel,
  Mx1508Model,
  PirModel,
  PushButtonModel,
  ResistorModel,
  SpeakerModel,
  SwitchModel,
  TftShieldModel,
  TransistorModel,
  Ws2812Model,
  type Legs,
} from "./scene/RobotPartModels";

import { useHands, useRobotLook, type RobotRunner } from "./robotRunner";
import { TFT_H, TFT_W } from "@/lib/assembly/devices";

type Hover = { text: string; x: number; y: number } | null;

function newTftTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(TFT_W * TFT_H * 4), TFT_W, TFT_H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** Copies the RGB565 picture into the texture (texture rows run bottom-up). */
function paint(tex: THREE.DataTexture, pixels: Uint16Array): void {
  const out = tex.image.data as Uint8Array;
  for (let y = 0; y < TFT_H; y++) {
    for (let x = 0; x < TFT_W; x++) {
      const c = pixels[y * TFT_W + x];
      const o = ((TFT_H - 1 - y) * TFT_W + x) * 4;
      out[o] = (((c >> 11) & 0x1f) * 255) / 31;
      out[o + 1] = (((c >> 5) & 0x3f) * 255) / 63;
      out[o + 2] = ((c & 0x1f) * 255) / 31;
      out[o + 3] = 255;
    }
  }
  tex.needsUpdate = true;
}

/** The TFT's picture as a texture, redrawn when the sketch draws. */
function useTftTexture(runner: RobotRunner, id: string | undefined): THREE.DataTexture | null {
  const look = useRobotLook(runner, id ?? "");
  const [tex] = useState(newTftTexture);
  // read through look.screen, so the read is redone each time the sketch draws
  const pixels = id && look.screen !== undefined ? runner.screenPixels(id) : null;
  useEffect(() => {
    if (pixels) paint(tex, pixels);
  }, [pixels, look.screen, tex]);
  useEffect(() => () => tex.dispose(), [tex]);
  return pixels ? tex : null;
}

function LiveScreen({ runner, tftId }: { runner: RobotRunner; tftId: string | undefined }) {
  const image = useTftTexture(runner, tftId);
  return (
    <TftShieldModel
      image={image}
      // texture rows run bottom-up: v = 1 is the panel's top row
      onTouch={(uv) => runner.touchScreen(uv && { x: Math.min(TFT_W - 1, Math.floor(uv.u * TFT_W)), y: Math.min(TFT_H - 1, Math.floor((1 - uv.v) * TFT_H)) })}
    />
  );
}
function LiveMotor({ runner, id }: { runner: RobotRunner; id: string }) {
  const look = useRobotLook(runner, id);
  return <MotorModel spin={((look.angle ?? 0) * Math.PI) / 180} />;
}
function LiveLight({ runner, id, legs }: { runner: RobotRunner; id: string; legs: Legs }) {
  return <Ws2812Model legs={legs} colour={useRobotLook(runner, id).colour ?? null} />;
}
function LiveButton({ runner, id, legs }: { runner: RobotRunner; id: string; legs: Legs }) {
  const look = useRobotLook(runner, id);
  return (
    <group
      onPointerDown={(e) => {
        e.stopPropagation();
        runner.press(id, true);
      }}
      onPointerUp={() => runner.press(id, false)}
      onPointerLeave={() => look.pressed && runner.press(id, false)}
    >
      <PushButtonModel legs={legs} pressed={!!look.pressed} />
    </group>
  );
}
function LiveSwitch({ runner }: { runner: RobotRunner }) {
  const hands = useHands(runner);
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        runner.setHands({ batteryOn: !hands.batteryOn });
      }}
    >
      <SwitchModel on={hands.batteryOn} />
    </group>
  );
}
function LiveCourse({ runner, id, partId }: { runner: RobotRunner; id: string; partId: string }) {
  const look = useRobotLook(runner, id);
  const hands = useHands(runner);
  return <PartModel partId={partId} look={partId === "servo" ? { angle: look.servo ?? 90 } : { distance: hands.distance }} actions={{}} />;
}

const TARGET: Vec3 = [ROBOT_MAT.center[0], 0, ROBOT_MAT.center[2]];
const VIEW: Vec3 = [ROBOT_MAT.center[0], 47, ROBOT_MAT.center[2] + 44];
/** Straight down from above (a hair in front, so "up" on the screen is the back of the mat). */
const VIEW_TOP: Vec3 = [ROBOT_MAT.center[0], 72, ROBOT_MAT.center[2] + 0.5];

/** Puts the camera at the 3D view or the top view each time the student switches. */
function CameraRig({ top }: { top: boolean }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const c = controls as unknown as OrbitControlsImpl | null;
    camera.position.set(...(top ? VIEW_TOP : VIEW));
    if (c) {
      c.target.set(...TARGET);
      c.update();
    } else camera.lookAt(...TARGET);
  }, [top, camera, controls]);
  return null;
}
const HOLE_HIT: Vec3 = [0.2, 0.3, 0.2];

function roleOf(circuit: Circuit, a: PinRef, b: PinRef): WireRole {
  const kinds = [...circuit.netOf(a), ...circuit.netOf(b)].map((r) => circuit.pinDef(r).kind);
  if (kinds.some((k) => k === "power5v" || k === "power3v3" || k === "vcc" || k === "supply")) return "power";
  if (kinds.some((k) => k === "gnd")) return "ground";
  return "signal";
}

/** A part with legs that is not plugged in yet lies on the mat with its legs straight down. */
function looseLegs(partId: string): Legs {
  const def = getPart(partId);
  const legs = legPins(def);
  const out: Legs = {};
  legs.forEach((leg, i) => {
    const pat = def.legs && "pattern" in def.legs ? def.legs.pattern[leg] : [i * 4, 0];
    out[leg] = [(pat[0] - 1) * PITCH, 0, pat[1] * PITCH];
  });
  return out;
}

/** The model for one part, in its own frame. `legs` for parts with legs, `shield` for the Uno with its screen on. */
function Model({ id, partId, legs, shield, runner, tftId }: { id: string; partId: string; legs: Legs; shield: boolean; runner: RobotRunner; tftId?: string }) {
  switch (partId) {
    case "mega":
      return <MegaModel />;
    case "uno-screen":
      return (
        <>
          <UnoModel />
          {shield && <LiveScreen runner={runner} tftId={tftId} />}
        </>
      );
    case "breadboard830":
      return <Breadboard830Model />;
    case "esp32":
      return <EspModuleModel />;
    case "battery":
      return <BatteryModel />;
    case "switch":
      return <LiveSwitch runner={runner} />;
    case "motor":
      return <LiveMotor runner={runner} id={id} />;
    case "speaker":
      return <SpeakerModel />;
    case "line":
      return <LineBoardModel />;
    case "pir":
      return <PirModel />;
    case "servo":
    case "hcsr04":
      return <LiveCourse runner={runner} id={id} partId={partId} />;
    case "mini560":
      return <Mini560Model legs={legs} />;
    case "mx1508":
      return <Mx1508Model legs={legs} />;
    case "cap470":
    case "cap100n":
      return <CapacitorModel partId={partId} legs={legs} />;
    case "2n2222":
      return <TransistorModel legs={legs} />;
    case "pushbutton":
      return <LiveButton runner={runner} id={id} legs={legs} />;
    case "ws2812":
      return <LiveLight runner={runner} id={id} legs={legs} />;
    case "gyro":
      return <Gy521Model legs={legs} />;
    default:
      return partId.startsWith("r") ? <ResistorModel partId={partId} legs={legs} /> : null;
  }
}

/** One part: placed on the mat, or (plugged in) sitting over its holes. */
function Placed({ part, circuit, placementOf, onHover, runner }: { part: PartInstance; circuit: Circuit; placementOf: (id: string) => Placement; onHover: (h: Hover) => void; runner: RobotRunner }) {
  if (part.on) return null; // a shield is drawn with its board
  const name = circuit.nameOf(part.id);
  const hover = {
    onPointerOver: (e: { stopPropagation: () => void; nativeEvent: PointerEvent }) => {
      e.stopPropagation();
      onHover({ text: name, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
    },
    onPointerOut: () => onHover(null),
  };
  if (part.plug) {
    const frame = plugFrame(part, placementOf(part.plug.board));
    if (!frame) return null;
    return (
      <group position={frame.center} rotation={[0, frame.theta, 0]} {...hover}>
        <Model id={part.id} partId={part.partId} legs={frame.legs} shield={false} runner={runner} />
      </group>
    );
  }
  const at = placementOf(part.id);
  return (
    <group position={[at.x, 0, at.z]} rotation={[0, (at.rot * Math.PI) / 2, 0]} {...hover}>
      <Model id={part.id} partId={part.partId} legs={looseLegs(part.partId)} shield={!!circuit.shieldOn(part.id)} runner={runner} tftId={circuit.shieldOn(part.id)?.id} />
    </group>
  );
}

/** A lesson's small part waiting to be plugged in: it hovers over its holes; a click drops it in. */
function Floating({ part, placementOf, runner, onPlug, onHover }: { part: PartInstance; placementOf: (id: string) => Placement; runner: RobotRunner; onPlug: (id: string) => void; onHover: (h: Hover) => void }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.position.y = 1.6 + Math.sin(clock.elapsedTime * 2.4) * 0.25;
  });
  const frame = part.plug ? plugFrame(part, placementOf(part.plug.board)) : null;
  if (!frame) return null;
  return (
    <group position={frame.center} rotation={[0, frame.theta, 0]}>
      <group
        ref={g}
        onClick={(e) => {
          e.stopPropagation();
          onPlug(part.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover({ text: `Click to plug in: ${getPart(part.partId).name}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover(null);
        }}
      >
        <Model id={part.id} partId={part.partId} legs={frame.legs} shield={false} runner={runner} />
      </group>
    </group>
  );
}

/** The lesson's hands on the bench: pins take clicks, floating parts plug in, wires can be picked. */
export interface BenchLesson {
  floating: PartInstance[];
  pending: PinRef | null;
  hint: PinRef[];
  selectedWire: string | null;
  onPin: (r: PinRef) => void;
  onPlug: (id: string) => void;
  onWire: (id: string | null) => void;
}

export default function RobotBench({
  circuit,
  home,
  runner,
  lesson,
  topView = false,
  wheelZoom = false,
  onPlainWheel = () => {},
}: {
  circuit: Circuit;
  home: Record<string, Placement>;
  runner: RobotRunner;
  lesson?: BenchLesson;
  /** Looking straight down (the toolbar's Top view). */
  topView?: boolean;
  /** The plain mouse wheel zooms (full screen); otherwise only Ctrl + wheel does, and onPlainWheel says so. */
  wheelZoom?: boolean;
  onPlainWheel?: () => void;
}) {
  const [hover, setHover] = useState<Hover>(null);
  const placementOf = useMemo(() => (id: string) => home[id] ?? { x: 0, z: 0, rot: 0 }, [home]);
  const spots = useMemo(() => robotPinSpots(circuit, placementOf), [circuit, placementOf]);
  const spotOf = useMemo(() => new Map(spots.map((s) => [s.ref, s.pos])), [spots]);
  const wired = useMemo(() => new Set(circuit.wires.flatMap((w) => [w.a, w.b])), [circuit]);
  const views = useMemo(() => {
    let signal = 0;
    return circuit.wires.map((w) => {
      const role = roleOf(circuit, w.a, w.b);
      return { ...w, role, index: role === "signal" ? signal++ : 0 };
    });
  }, [circuit]);
  const lookup = useMemo(
    () => ({
      partOf: (i: string) => circuit.partList.find((p) => p.id === i)?.partId,
      placementOf,
      position: (r: PinRef) => spotOf.get(r) ?? null,
    }),
    [circuit, placementOf, spotOf],
  );
  // breadboard holes are many: only the wired ones get a pointer target here
  const isHole = useMemo(() => {
    const boards = new Set(circuit.partList.filter((p) => p.partId.startsWith("breadboard")).map((p) => p.id));
    return (r: PinRef) => boards.has(r.slice(0, r.indexOf(":")));
  }, [circuit]);
  // looking only: just the wired holes take the pointer; in a lesson every hole does (it may be wired)
  const shown = useMemo(() => (lesson ? spots : spots.filter((s) => !isHole(s.ref) || wired.has(s.ref))), [spots, isHole, wired, lesson]);
  const hinted = useMemo(() => new Set(lesson?.hint ?? []), [lesson?.hint]);
  const lookOf = (r: PinRef): PinLook => (lesson?.pending === r ? "pending" : hinted.has(r) ? "hint" : wired.has(r) ? "wired" : "idle");

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.98 }}
        camera={{ position: VIEW, fov: 38, near: 0.1, far: 400 }}
      >
        <color attach="background" args={["#ece8df"]} />
        <Studio />
        <Mat
          onMiss={() => {
            setHover(null);
            lesson?.onWire(null);
          }}
          area={ROBOT_MAT}
        />
        {circuit.partList.map((p) => (
          <Placed key={p.id} part={p} circuit={circuit} placementOf={placementOf} onHover={setHover} runner={runner} />
        ))}
        {lesson?.floating.map((p) => (
          <Floating key={p.id} part={p} placementOf={placementOf} runner={runner} onPlug={lesson.onPlug} onHover={setHover} />
        ))}
        {shown.map((s) => (
          <Pin
            key={s.ref}
            pos={s.pos}
            hit={isHole(s.ref) ? HOLE_HIT : undefined}
            look={lookOf(s.ref)}
            onClick={() => lesson?.onPin(s.ref)}
            onHover={(h) => setHover(h ? { text: circuit.describe(s.ref), ...h } : null)}
          />
        ))}
        <Wires wires={views} lookup={lookup} selected={lesson?.selectedWire ?? null} onSelect={(id) => lesson?.onWire(id)} onHover={() => {}} />
        <OrbitControls
          makeDefault
          target={TARGET}
          enableDamping
          minDistance={8}
          maxDistance={90}
          zoomSpeed={2}
          maxPolarAngle={Math.PI / 2.15}
          enableRotate={!topView}
          mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
        />
        <CtrlWheelZoom always={wheelZoom} onPlainWheel={onPlainWheel} />
        <CameraRig top={topView} />
      </Canvas>
      {hover && (
        <div className="bench-tip pointer-events-none fixed z-50" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          {hover.text}
        </div>
      )}
    </div>
  );
}
