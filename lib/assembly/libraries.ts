// The Arduino libraries the robot's sketches use, as the simulator runs them (plan W10 step A4).
// Like the course's OLED, each works at the level of its calls (not the bits on the wire), and
// each checks the wiring and power the real part needs: a gyro with SCL off D21 does not answer.
import { ref } from "../sim/circuit";
import { glyph } from "../sim/font5x7";
import { formatPrint, type Printable, type Simulation } from "../sim/runtime";
import { EspModule, Gyro, TFT_H, TFT_W, TOUCH_PLATES, TftScreen, Ws2812, type SdFile } from "./devices";

// ---------- Adafruit NeoPixel ----------

export interface NeoPixel {
  begin(): void;
  setBrightness(b: number): void;
  setPixelColor(i: number, rgbOrR: number, g?: number, b?: number): void;
  clear(): void;
  show(): void;
}

// ---------- Wire (I²C) ----------

export interface WireApi {
  begin(): void;
  setClock(hz: number): void;
  setWireTimeout(us?: number, reset?: boolean): void;
  beginTransmission(address: number): void;
  write(b: number): number;
  /** 0 = the part answered, 2 = nobody at that address (as the real one). */
  endTransmission(stop?: boolean): number;
  /** How many bytes arrived (0 when nobody answered). */
  requestFrom(address: number, n: number): number;
  available(): number;
  read(): number;
}

// ---------- MCUFRIEND_kbv + Adafruit GFX ----------

export interface Tft {
  readID(): number;
  begin(id?: number): void;
  setRotation(r: number): void;
  width(): number;
  height(): number;
  fillScreen(c: number): void;
  fillRect(x: number, y: number, w: number, h: number, c: number): void;
  drawRect(x: number, y: number, w: number, h: number, c: number): void;
  drawPixel(x: number, y: number, c: number): void;
  drawFastHLine(x: number, y: number, w: number, c: number): void;
  drawFastVLine(x: number, y: number, h: number, c: number): void;
  fillCircle(x: number, y: number, r: number, c: number): void;
  setTextColor(fg: number, bg?: number): void;
  setTextSize(n: number): void;
  setCursor(x: number, y: number): void;
  print(x: Printable, base?: number): void;
  println(x?: Printable, base?: number): void;
}

// ---------- Adafruit TouchScreen ----------

export interface TSPoint {
  x: number;
  y: number;
  /** pressure: 0 when nothing presses */
  z: number;
}
export interface TouchScreen {
  getPoint(): TSPoint;
}

// ---------- SD ----------

export const FILE_READ = 0;
export const FILE_WRITE = 1;
export const SD_CARD_TYPE_SD1 = 1;
export const SD_CARD_TYPE_SD2 = 2;
export const SD_CARD_TYPE_SDHC = 3;

export interface SdFileHandle {
  name(): string;
  size(): number;
  isDirectory(): boolean;
  print(x: Printable): void;
  /** File.read(buf, n): the bytes as text (the sketch's char buffer), "" at the end */
  read(n: number): string;
  openNextFile(): SdFileHandle | null;
  close(): void;
}
export interface Sd2Card {
  init(speed: number, cs: number | string): boolean;
  type(): number;
}
export interface SdVolume {
  init(card: Sd2Card): boolean;
  fatType(): number;
  blocksPerCluster(): number;
  clusterCount(): number;
}
export interface SdLib {
  begin(cs: number | string): boolean;
  open(path: string, mode?: number): SdFileHandle | null;
  remove(path: string): boolean;
}

// ---------- ESP32 core, esp_camera, WiFi, WebServer ----------

export interface EspChip {
  getChipModel(): string;
  getChipRevision(): number;
  getChipCores(): number;
  getCpuFreqMHz(): number;
  getFlashChipSize(): number;
  getFlashChipSpeed(): number;
  getPsramSize(): number;
  getFreePsram(): number;
  getFreeHeap(): number;
  getEfuseMac(): bigint;
  getSdkVersion(): string;
}
/** camera_config_t: the pins the sketch says the camera is on (-1 = not used). */
export interface CameraConfig {
  pin_d: number[];
  pin_xclk: number;
  pin_pclk: number;
  pin_vsync: number;
  pin_href: number;
  pin_sccb_sda: number;
  pin_sccb_scl: number;
  pin_pwdn: number;
  pin_reset: number;
  xclk_freq_hz: number;
}
export interface CameraFrame {
  width: number;
  height: number;
  len: number;
}
export const ESP_OK = 0;
/** ESP_ERR_CAMERA_NOT_DETECTED */
export const ESP_ERR_CAMERA_NOT_DETECTED = 0x20001;
/** The OV3660 as Espressif's ESP32-S3-EYE wires it (wiring.md 4.10a): D0–D7, XCLK, PCLK, VSYNC, HREF, SIOD, SIOC. */
const EYE_PINS = { d: [11, 9, 8, 10, 12, 18, 17, 16], xclk: 15, pclk: 13, vsync: 6, href: 7, sda: 4, scl: 5 };

export interface EspLib {
  ESP: EspChip;
  psramFound(): boolean;
  esp_camera_init(c: CameraConfig): number;
  /** esp_camera_sensor_get()->id.PID */
  sensorPid(): number;
  esp_camera_fb_get(): CameraFrame | null;
  WiFi: { softAP(ssid: string, password: string): boolean; softAPIP(): string };
  server: { on(path: string, handler: () => void): void; begin(): void; handleClient(): void };
}

/** The libraries one board's sketch can use. */
export interface Libraries {
  Wire: WireApi;
  /** Adafruit_NeoPixel led(n, pin, NEO_GRB + NEO_KHZ800) */
  neoPixel(n: number, pin: number): NeoPixel;
  /** MCUFRIEND_kbv tft */
  tft(): Tft;
  /** new TouchScreen(XP, YP, XM, YM, ohms) */
  touchScreen(xp: number | string, yp: number | string, xm: number | string, ym: number | string, ohms: number): TouchScreen;
  /** Sd2Card card; SdVolume volume; and the SD object */
  sdCard(): Sd2Card;
  sdVolume(): SdVolume;
  SD: SdLib;
  /** The ESP32-S3 module's own libraries (ESP, esp_camera, WiFi, WebServer). */
  esp: EspLib;
}

export function makeLibraries(sim: Simulation, board: string): Libraries {
  const core = sim.core(board);
  const parts = sim.circuit.partList;
  const i2c = core.profile.i2c;

  // ---- Wire ----
  let txAddr = -1;
  let txBuf: number[] = [];
  let rxBuf: number[] = [];
  const pointer = new Map<number, number>(); // register pointer of each part on the bus
  const at = (address: number): Gyro | null => {
    if (!i2c) return null;
    for (const p of parts) {
      if (p.partId !== "gyro" || !sim.hasDevice(p.id)) continue;
      const ctx = sim.ctxOf(p.id);
      const wired = sim.reaches(ref(board, i2c.sda), ref(p.id, "SDA")) && sim.reaches(ref(board, i2c.scl), ref(p.id, "SCL"));
      const g = sim.device<Gyro>(p.id);
      if (wired && ctx.supply() >= 3 && g.address(ctx) === address) return g;
    }
    return null;
  };
  const Wire: WireApi = {
    begin: () => {},
    setClock: () => {},
    setWireTimeout: () => {},
    beginTransmission: (address) => {
      txAddr = address;
      txBuf = [];
    },
    write: (b) => {
      txBuf.push(b & 0xff);
      return 1;
    },
    endTransmission: () => {
      const g = at(txAddr);
      if (!g) return 2;
      if (txBuf.length) {
        const [reg, ...data] = txBuf;
        pointer.set(txAddr, reg);
        data.forEach((v, i) => g.writeReg(reg + i, v));
      }
      return 0;
    },
    requestFrom: (address, n) => {
      const g = at(address);
      rxBuf = [];
      if (!g) return 0;
      const reg = pointer.get(address) ?? 0;
      for (let i = 0; i < n; i++) rxBuf.push(g.readReg(reg + i));
      return n;
    },
    available: () => rxBuf.length,
    read: () => rxBuf.shift() ?? -1,
  };

  // ---- NeoPixel ----
  const neoPixel = (n: number, pin: number): NeoPixel => {
    const pixels = Array.from({ length: n }, () => [0, 0, 0]);
    let bright = 255;
    return {
      begin: () => {}, // nothing to set up: show() drives the pin
      setBrightness: (b) => {
        bright = Math.max(0, Math.min(255, Math.round(b)));
      },
      setPixelColor: (i, rOrRgb, g, b) => {
        if (i < 0 || i >= n) return;
        pixels[i] = g === undefined ? [(rOrRgb >> 16) & 0xff, (rOrRgb >> 8) & 0xff, rOrRgb & 0xff] : [rOrRgb & 0xff, g & 0xff, (b ?? 0) & 0xff];
      },
      clear: () => {
        for (const p of pixels) p.fill(0);
      },
      show: () => {
        const name = core.profile.pinName(pin);
        const scale = (v: number) => Math.round((v * (bright + 1)) / 256);
        for (const p of parts) {
          if (p.partId !== "ws2812" || !sim.hasDevice(p.id)) continue;
          // the first light on the data line takes the first colour (only one on this robot)
          if (!sim.reaches(ref(board, name), ref(p.id, "DIN")) || sim.ctxOf(p.id).supply() < 3.5) continue;
          const [r, g, b] = pixels[0] ?? [0, 0, 0];
          sim.device<Ws2812>(p.id).receive(scale(r), scale(g), scale(b));
        }
      },
    };
  };

  // ---- TFT ----
  let tftLib: Tft | null = null;
  const tft = (): Tft => {
    if (tftLib) return tftLib;
    const shield = parts.find((p) => p.partId === "tft" && p.on === board);
    const screen = shield && sim.hasDevice(shield.id) ? sim.device<TftScreen>(shield.id) : null;
    let rot = 0;
    let cx = 0;
    let cy = 0;
    let size = 1;
    let fg = 0xffff;
    let bg: number | null = null;
    const w = () => (rot % 2 ? TFT_W : TFT_H);
    const h = () => (rot % 2 ? TFT_H : TFT_W);
    /** Sketch coordinates → the panel buffer (kept in landscape, rotation 1). */
    const put = (x: number, y: number, c: number) => {
      if (!screen?.on) return;
      x = Math.trunc(x);
      y = Math.trunc(y);
      if (x < 0 || y < 0 || x >= w() || y >= h()) return;
      let px = x;
      let py = y;
      if (rot === 0) [px, py] = [y, TFT_H - 1 - x];
      else if (rot === 2) [px, py] = [TFT_W - 1 - y, x];
      else if (rot === 3) [px, py] = [TFT_W - 1 - x, TFT_H - 1 - y];
      screen.pixels[py * TFT_W + px] = c & 0xffff;
    };
    const rect = (x: number, y: number, ww: number, hh: number, c: number) => {
      for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) put(x + i, y + j, c);
      screen?.changed();
    };
    const char = (ch: string) => {
      if (ch === "\n") {
        cx = 0;
        cy += 8 * size;
        return;
      }
      if (ch === "\r") return;
      if (cx + 6 * size > w()) {
        cx = 0;
        cy += 8 * size;
      }
      const cols = glyph(ch);
      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 8; r++) {
          const lit = c < 5 && (cols[c] >> r) & 1;
          if (lit || bg !== null) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) put(cx + c * size + i, cy + r * size + j, lit ? fg : bg!);
        }
      }
      cx += 6 * size;
    };
    const print = (x: Printable, base?: number) => {
      for (const ch of formatPrint(x, base)) char(ch);
      screen?.changed();
    };
    tftLib = {
      readID: () => (screen ? 0x9341 : 0),
      begin: () => {
        if (!screen) return;
        screen.on = true;
        screen.changed();
      },
      setRotation: (r) => {
        rot = ((r % 4) + 4) % 4;
      },
      width: w,
      height: h,
      fillScreen: (c) => rect(0, 0, w(), h(), c),
      fillRect: rect,
      drawRect: (x, y, ww, hh, c) => {
        rect(x, y, ww, 1, c);
        rect(x, y + hh - 1, ww, 1, c);
        rect(x, y, 1, hh, c);
        rect(x + ww - 1, y, 1, hh, c);
      },
      drawPixel: (x, y, c) => {
        put(x, y, c);
        screen?.changed();
      },
      drawFastHLine: (x, y, ww, c) => rect(x, y, ww, 1, c),
      drawFastVLine: (x, y, hh, c) => rect(x, y, 1, hh, c),
      fillCircle: (x0, y0, r, c) => {
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) put(x0 + x, y0 + y, c);
        screen?.changed();
      },
      setTextColor: (f, b) => {
        fg = f;
        bg = b ?? null;
      },
      setTextSize: (n) => {
        size = Math.max(1, Math.trunc(n));
      },
      setCursor: (x, y) => {
        cx = Math.trunc(x);
        cy = Math.trunc(y);
      },
      print,
      println: (x = "", base) => {
        print(x, base);
        char("\n");
      },
    };
    return tftLib;
  };

  // ---- the shield's touch and microSD ----
  const shieldScreen = (): TftScreen | null => {
    const shield = parts.find((p) => p.partId === "tft" && p.on === board);
    return shield && sim.hasDevice(shield.id) ? sim.device<TftScreen>(shield.id) : null;
  };
  const name = (pin: number | string) => core.profile.pinName(pin);

  const touchScreen = (xp: number | string, yp: number | string, xm: number | string, ym: number | string): TouchScreen => {
    const same = (pins: (number | string)[], plate: readonly string[]) => {
      const got = pins.map(name).sort().join();
      return got === [...plate].sort().join();
    };
    return {
      getPoint: () => {
        const screen = shieldScreen();
        const t = screen?.touch;
        if (!screen || !t) return { x: 0, y: 0, z: 0 };
        // the plates must be the ones on the pins given (either way round: X and Y swapped is fine)
        const straight = same([xp, xm], TOUCH_PLATES.x) && same([yp, ym], TOUCH_PLATES.y);
        const swapped = same([xp, xm], TOUCH_PLATES.y) && same([yp, ym], TOUCH_PLATES.x);
        if (!straight && !swapped) return { x: 0, y: 0, z: 0 };
        const rawX = Math.round(100 + (820 * t.x) / (TFT_W - 1));
        const rawY = Math.round(100 + (820 * t.y) / (TFT_H - 1));
        return { x: straight ? rawX : rawY, y: straight ? rawY : rawX, z: 350 };
      },
    };
  };

  // SPI's CS on this shield is D10: any other pin finds no card
  let cardOk = false;
  const cardReady = (cs: number | string) => {
    const screen = shieldScreen();
    return !!screen && screen.card.inserted && name(cs) === "D10";
  };
  const sdCard = (): Sd2Card => ({
    init: (_speed, cs) => (cardOk = cardReady(cs)),
    type: () => {
      const c = shieldScreen()?.card;
      if (!cardOk || !c) return 0;
      return c.mb > 2048 ? SD_CARD_TYPE_SDHC : SD_CARD_TYPE_SD2;
    },
  });
  const sdVolume = (): SdVolume => {
    const c = () => shieldScreen()?.card;
    const bpc = () => ((c()?.fat ?? 0) === 32 ? 64 : 32);
    return {
      init: () => cardOk && (c()?.fat ?? 0) !== 0,
      fatType: () => c()?.fat ?? 0,
      blocksPerCluster: bpc,
      clusterCount: () => Math.trunc(((c()?.mb ?? 0) * 2048) / bpc()),
    };
  };

  let sdBegun = false;
  const files = () => shieldScreen()?.card.files ?? [];
  const norm = (path: string) => path.replace(/^\/+/, "").toUpperCase();
  const handle = (f: SdFile, write: boolean): SdFileHandle => {
    let pos = 0;
    let next = 0;
    return {
      name: () => f.name,
      size: () => f.data.length,
      isDirectory: () => !!f.dir,
      print: (x) => {
        if (!write) return;
        for (const ch of formatPrint(x)) f.data.push(ch.charCodeAt(0) & 0xff);
      },
      read: (n) => {
        const out = f.data.slice(pos, pos + n);
        pos += out.length;
        return String.fromCharCode(...out);
      },
      openNextFile: () => {
        if (!f.dir) return null;
        const list = files();
        return next < list.length ? handle(list[next++], false) : null;
      },
      close: () => {},
    };
  };
  const SD: SdLib = {
    begin: (cs) => (sdBegun = cardReady(cs) && (shieldScreen()?.card.fat ?? 0) !== 0),
    remove: (path) => {
      const list = files();
      const i = list.findIndex((f) => f.name === norm(path));
      if (!sdBegun || i < 0) return false;
      list.splice(i, 1);
      return true;
    },
    open: (path, mode = FILE_READ) => {
      const card = shieldScreen()?.card;
      if (!sdBegun || !card) return null;
      const n = norm(path);
      if (n === "") return handle({ name: "/", data: [], dir: true }, false);
      let f = card.files.find((x) => x.name === n);
      if (mode === FILE_WRITE) {
        if (card.locked) return null;
        if (!f) card.files.push((f = { name: n, data: [] }));
        return handle(f, true);
      }
      return f ? handle(f, false) : null;
    },
  };

  // ---- ESP32-S3 module ----
  const moduleOf = (): EspModule | null => (sim.hasDevice(board) && sim.device(board) instanceof EspModule ? sim.device<EspModule>(board) : null);
  let cameraOn = false;
  const esp: EspLib = {
    ESP: {
      getChipModel: () => "ESP32-S3",
      getChipRevision: () => 0,
      getChipCores: () => 2,
      getCpuFreqMHz: () => 240,
      getFlashChipSize: () => 8 * 1048576,
      getFlashChipSpeed: () => 80_000_000,
      getPsramSize: () => 8 * 1048576,
      getFreePsram: () => 8 * 1048576 - (cameraOn ? 2 * 614_400 : 0) - 2_048,
      getFreeHeap: () => 371_284 - (cameraOn ? 28_000 : 0),
      getEfuseMac: () => BigInt("0xc3b2a1188534"), // 34:85:18:A1:B2:C3 (Espressif's own range), lowest byte first
      getSdkVersion: () => "v5.1.4",
    },
    psramFound: () => true,
    esp_camera_init: (c) => {
      const m = moduleOf();
      const pinsRight =
        c.pin_d.join() === EYE_PINS.d.join() &&
        c.pin_xclk === EYE_PINS.xclk &&
        c.pin_pclk === EYE_PINS.pclk &&
        c.pin_vsync === EYE_PINS.vsync &&
        c.pin_href === EYE_PINS.href &&
        c.pin_sccb_sda === EYE_PINS.sda &&
        c.pin_sccb_scl === EYE_PINS.scl;
      // the sensor answers on SCCB only when its pins are right and the ribbon is in
      cameraOn = !!m && m.camera && pinsRight;
      return cameraOn ? ESP_OK : ESP_ERR_CAMERA_NOT_DETECTED;
    },
    sensorPid: () => (cameraOn ? 0x3660 : 0),
    esp_camera_fb_get: () => {
      const m = moduleOf();
      if (!cameraOn || !m?.camera) return null;
      m.shots++;
      // a VGA JPEG at quality 12: about 15–20 KB, a little different each time
      return { width: 640, height: 480, len: 15_000 + ((m.shots * 2_719) % 5_000) };
    },
    WiFi: { softAP: () => true, softAPIP: () => "192.168.4.1" },
    server: { on: () => {}, begin: () => {}, handleClient: () => {} },
  };

  return { Wire, neoPixel, tft, touchScreen, sdCard, sdVolume, SD, esp };
}
