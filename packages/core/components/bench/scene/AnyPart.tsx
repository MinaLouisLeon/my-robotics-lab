"use client";

// Any part the bench knows, drawn in its own frame and showing what the running sketch makes it do (plan W11, B3).
// The course's modules and boards and the robot's parts all come through here.

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { getPart, legPins } from "../../../lib/sim/parts";
import { PITCH } from "../../../lib/bench/layout";
import { TFT_H, TFT_W } from "../../../lib/assembly/devices";
import { useLiveLook, type BenchLive } from "../live";
import UnoModel from "./UnoModel";
import BreadboardModel from "./BreadboardModel";
import PartModel, { type PartActions } from "./PartModel";
import Breadboard830Model from "./Breadboard830Model";
import MegaModel from "./MegaModel";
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
} from "./RobotPartModels";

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

function LiveScreen({ live, tftId }: { live: BenchLive; tftId: string }) {
  const look = useLiveLook(live, tftId);
  const [tex] = useState(newTftTexture);
  // read through look.screenVersion, so the read is redone each time the sketch draws
  const pixels = look.screenVersion !== undefined ? (live.screenPixels?.(tftId) ?? null) : null;
  useEffect(() => {
    if (pixels) paint(tex, pixels);
  }, [pixels, look.screenVersion, tex]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <TftShieldModel
      image={pixels ? tex : null}
      // texture rows run bottom-up: v = 1 is the panel's top row
      onTouch={
        live.touch &&
        ((uv) => live.touch!(uv && { x: Math.min(TFT_W - 1, Math.floor(uv.u * TFT_W)), y: Math.min(TFT_H - 1, Math.floor((1 - uv.v) * TFT_H)) }))
      }
    />
  );
}

function LiveUno({ live, id, tftId }: { live: BenchLive; id: string; tftId?: string }) {
  const look = useLiveLook(live, id);
  return (
    <>
      <UnoModel lit={look.lit} tx={look.tx} />
      {tftId && <LiveScreen live={live} tftId={tftId} />}
    </>
  );
}

function LiveModule({ live, id, partId }: { live: BenchLive; id: string; partId: string }) {
  const look = useLiveLook(live, id);
  const actions = useMemo<PartActions>(
    () => ({
      press: live.press && ((down) => live.press!(id, down)),
      turn: live.turn && ((p) => live.turn!(id, p)),
      knob: live.knob && (() => live.knob!(id)),
    }),
    [live, id],
  );
  return <PartModel partId={partId} look={look} actions={actions} />;
}

function LiveMotor({ live, id }: { live: BenchLive; id: string }) {
  const look = useLiveLook(live, id);
  return <MotorModel spin={((look.wheel ?? 0) * Math.PI) / 180} />;
}

function LiveLight({ live, id, legs }: { live: BenchLive; id: string; legs: Legs }) {
  return <Ws2812Model legs={legs} colour={useLiveLook(live, id).colour ?? null} />;
}

function LiveButton({ live, id, legs }: { live: BenchLive; id: string; legs: Legs }) {
  const look = useLiveLook(live, id);
  return (
    <group
      onPointerDown={(e) => {
        e.stopPropagation(); // a press, not a drag of the part
        live.press?.(id, true);
      }}
      onPointerUp={() => live.press?.(id, false)}
      onPointerLeave={() => look.pressed && live.press?.(id, false)}
    >
      <PushButtonModel legs={legs} pressed={!!look.pressed} />
    </group>
  );
}

function LiveSwitch({ live, id }: { live: BenchLive; id: string }) {
  const look = useLiveLook(live, id);
  return (
    <group
      onClick={(e) => {
        if (!live.toggle || e.delta > 4) return; // a drag of the part is not a flip
        e.stopPropagation();
        live.toggle(id);
      }}
    >
      <SwitchModel on={look.on ?? true} />
    </group>
  );
}

/** A part with legs that is not plugged in yet lies on the mat with its legs straight down. */
export function looseLegs(partId: string): Legs {
  const def = getPart(partId);
  const out: Legs = {};
  legPins(def).forEach((leg, i) => {
    const pat = def.legs && "pattern" in def.legs ? def.legs.pattern[leg] : [i * 4, 0];
    out[leg] = [(pat[0] - 1) * PITCH, 0, pat[1] * PITCH];
  });
  return out;
}

/**
 * One part in its own frame. `legs`: where its legs end (plugged in, or loose). `tftId`: the screen shield on this
 * board, drawn with it.
 */
export default function AnyPart({ id, partId, legs, live, tftId }: { id: string; partId: string; legs?: Legs; live: BenchLive; tftId?: string }) {
  const l = legs ?? looseLegs(partId);
  switch (partId) {
    case "uno":
    case "uno-screen":
      return <LiveUno live={live} id={id} tftId={tftId} />;
    case "breadboard":
      return <BreadboardModel />;
    case "mega":
      return <MegaModel />;
    case "breadboard830":
      return <Breadboard830Model />;
    case "esp32":
      return <EspModuleModel />;
    case "battery":
      return <BatteryModel />;
    case "switch":
      return <LiveSwitch live={live} id={id} />;
    case "motor":
      return <LiveMotor live={live} id={id} />;
    case "speaker":
      return <SpeakerModel />;
    case "line":
      return <LineBoardModel />;
    case "pir":
      return <PirModel />;
    case "mini560":
      return <Mini560Model />;
    case "mx1508":
      return <Mx1508Model legs={l} />;
    case "cap470":
    case "cap100n":
      return <CapacitorModel partId={partId} legs={l} />;
    case "2n2222":
      return <TransistorModel legs={l} />;
    case "pushbutton":
      return <LiveButton live={live} id={id} legs={l} />;
    case "ws2812":
      return <LiveLight live={live} id={id} legs={l} />;
    case "gyro":
      return <Gy521Model legs={l} />;
    default:
      if (/^r\d/.test(partId)) return <ResistorModel partId={partId} legs={l} />;
      // the course's modules (servo, sonar, LEDs, buzzer, button, knob, OLED)
      return <LiveModule live={live} id={id} partId={partId} />;
  }
}
