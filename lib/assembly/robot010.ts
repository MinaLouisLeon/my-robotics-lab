// The iCodeJuniors 0.1.0 robot, lesson by lesson, wired as the robot project's wiring.md describes it: the parts each
// lesson adds, the holes each small part's legs go in, and the jumper wires it adds. The order is bring-up.md's:
// power first, then each part with its test. The whole robot is all the lessons together.
import type { PartInstance, PinRef } from "../sim/circuit";
import "../sim/robotParts";
import type { SketchOnBoard } from "./robotSim";

const plug = (board: string, holes: Record<string, string>) => ({ board, holes });

/** One jumper wire, and what it is for (shown in the lesson's steps). */
export type LessonWire = [PinRef, PinRef, string?];

export interface RobotLesson {
  /** 1, 2, … */
  n: number;
  /** The lesson's file name in content/assembly/<version>/ ("lesson01_power"). */
  id: string;
  title: string;
  /** Parts this lesson puts on the bench (small parts with `plug` are plugged in by the student). */
  parts: PartInstance[];
  wires: LessonWire[];
  /** What Run starts. None: lesson 1 measures with the meter instead. */
  runs: SketchOnBoard[];
  /** The board whose Serial Monitor shows first. */
  watch?: string;
  /** Lesson 1: Run shows meter readings at these points (each against GND). */
  meter?: { label: string; at: PinRef; range: [number, number] }[];
}

/**
 * bb1 (power): VBAT on the top + rail, GND on the top − rail. bb2 (signals): body 5 V on the top + rail, GND on the
 * top − rail. Small parts plug into holes.
 */
export const ROBOT_010_LESSONS: RobotLesson[] = [
  {
    n: 1,
    id: "lesson01_power",
    title: "Power: battery, switch, both 5 V converters",
    parts: [
      { id: "mega", partId: "mega" },
      { id: "uno", partId: "uno-screen" },
      { id: "battery", partId: "battery" },
      { id: "switch", partId: "switch" },
      { id: "bb1", partId: "breadboard830" },
      { id: "bb2", partId: "breadboard830" },
      { id: "cap470", partId: "cap470", plug: plug("bb1", { "+": "TP13", "-": "TN13" }) },
      { id: "mini560-brain", partId: "mini560" },
      { id: "mini560-body", partId: "mini560" },
    ],
    wires: [
      ["battery:+", "switch:1", "battery + goes through the switch"],
      ["switch:2", "bb1:TP1", "the switched battery: the VBAT rail"],
      ["battery:-", "bb1:TN1", "battery − : the GND rail"],
      ["bb1:TP7", "mini560-brain:IN+", "VBAT into MINI560 #1 (brain) IN+: a wire soldered to the pad"],
      ["bb1:TN7", "mini560-brain:IN-", "GND into MINI560 #1 IN−"],
      ["mini560-brain:OUT+", "bb1:I37", "brain 5 V out to column 37"],
      ["mini560-brain:OUT-", "bb1:TN10", "MINI560 #1 OUT− to GND"],
      ["bb1:TP8", "mini560-body:IN+", "VBAT into MINI560 #2 (body) IN+"],
      ["bb1:TN8", "mini560-body:IN-", "GND into MINI560 #2 IN−"],
      ["mini560-body:OUT+", "bb2:TP1", "body 5 V out to breadboard 2's + rail"],
      ["mini560-body:OUT-", "bb2:TN1", "body GND to breadboard 2's − rail"],
      ["bb1:TN11", "bb2:TN14", "one more GND between the boards"],
      ["mega:VIN", "bb1:TP5", "the Mega runs from the battery (VIN: check + and −!)"],
      ["mega:GND1", "bb1:TN5", "Mega GND"],
      ["uno:VIN", "bb1:TP6", "the Uno runs from the battery too"],
      ["uno:GND1", "bb1:TN6", "Uno GND"],
    ],
    runs: [],
    meter: [
      { label: "VBAT (battery after the switch)", at: "bb1:TP1", range: [7.0, 8.4] },
      { label: "MINI560 #1 OUT+ (brain 5 V)", at: "bb1:J37", range: [4.9, 5.2] },
      { label: "MINI560 #2 OUT+ (body 5 V, breadboard 2 + rail)", at: "bb2:TP1", range: [4.9, 5.2] },
    ],
  },
  {
    n: 2,
    id: "lesson02_battery",
    title: "Battery level",
    parts: [
      { id: "r10k", partId: "r10k", plug: plug("bb1", { "1": "TP45", "2": "A55" }) },
      { id: "r4k7", partId: "r4k7", plug: plug("bb1", { "1": "C55", "2": "TN47" }) },
    ],
    wires: [["mega:A15", "bb1:B55", "the middle of the divider: 8.4 V becomes 2.7 V"]],
    runs: [{ board: "mega", sketch: "mega_battery" }],
    watch: "mega",
  },
  {
    n: 3,
    id: "lesson03_buttons",
    title: "Buttons, light, speaker",
    parts: [
      { id: "pushbutton-1", partId: "pushbutton", plug: plug("bb2", { "1a": "E20", "1b": "F20", "2a": "E22", "2b": "F22" }) },
      { id: "pushbutton-2", partId: "pushbutton", plug: plug("bb2", { "1a": "E25", "1b": "F25", "2a": "E27", "2b": "F27" }) },
      { id: "pushbutton-3", partId: "pushbutton", plug: plug("bb2", { "1a": "E30", "1b": "F30", "2a": "E32", "2b": "F32" }) },
      { id: "r330", partId: "r330", plug: plug("bb2", { "1": "C38", "2": "C40" }) },
      { id: "ws2812", partId: "ws2812", plug: plug("bb2", { DIN: "A40", VDD: "A41", GND: "A42", DOUT: "A43" }) },
      { id: "cap100n", partId: "cap100n", plug: plug("bb2", { "1": "C41", "2": "C42" }) },
      { id: "2n2222", partId: "2n2222", plug: plug("bb2", { E: "A50", B: "A51", C: "A52" }) },
      { id: "r1k", partId: "r1k", plug: plug("bb2", { "1": "C48", "2": "C51" }) },
      { id: "r100", partId: "r100", plug: plug("bb2", { "1": "C55", "2": "TP45" }) },
      { id: "speaker", partId: "speaker" },
    ],
    wires: [
      ["mega:D33", "bb2:D20", "button ◀: one side to D33"],
      ["bb2:TN9", "bb2:D22", "button ◀: the other side to GND"],
      ["mega:D35", "bb2:D25", "button ●: D35"],
      ["bb2:TN10", "bb2:D27", "button ●: GND"],
      ["mega:D37", "bb2:D30", "button ▶: D37"],
      ["bb2:TN11", "bb2:D32", "button ▶: GND"],
      ["mega:D39", "bb2:A38", "the light's data: D39 → 330 Ω → DIN"],
      ["bb2:TP12", "bb2:D41", "the light's VDD: body 5 V"],
      ["bb2:TN12", "bb2:D42", "the light's GND"],
      ["mega:D41", "bb2:A48", "the speaker's signal: D41 → 1 kΩ → base"],
      ["bb2:TN13", "bb2:B50", "the transistor's emitter to GND"],
      ["bb2:B52", "speaker:-", "collector → speaker −"],
      ["speaker:+", "bb2:E55", "speaker + → 100 Ω → body 5 V"],
    ],
    runs: [{ board: "mega", sketch: "mega_buttons_led_speaker" }],
    watch: "mega",
  },
  {
    n: 4,
    id: "lesson04_servo",
    title: "Servo",
    parts: [
      { id: "servo", partId: "servo" },
      { id: "cap470-servo", partId: "cap470", plug: plug("bb2", { "+": "TP17", "-": "TN17" }) },
    ],
    wires: [
      ["servo:VCC", "bb2:TP3", "red: body 5 V"],
      ["servo:GND", "bb2:TN3", "brown: GND"],
      ["servo:SIG", "mega:D31", "orange: the angle, from D31"],
    ],
    runs: [{ board: "mega", sketch: "mega_servo" }],
    watch: "mega",
  },
  {
    n: 5,
    id: "lesson05_sonar",
    title: "Sonar",
    parts: [{ id: "hcsr04", partId: "hcsr04" }],
    wires: [
      ["hcsr04:VCC", "bb2:TP4", "body 5 V"],
      ["hcsr04:GND", "bb2:TN4", "GND"],
      ["hcsr04:TRIG", "mega:A2", "the Mega starts the click"],
      ["hcsr04:ECHO", "mega:A10", "HIGH until the echo comes back"],
    ],
    runs: [{ board: "mega", sketch: "mega_sonar" }],
    watch: "mega",
  },
  {
    n: 6,
    id: "lesson06_line",
    title: "Line board",
    parts: [{ id: "line", partId: "line" }],
    wires: [
      ["line:VCC", "bb2:TP5", "body 5 V"],
      ["line:GND", "bb2:TN5", "GND"],
      ["line:L", "mega:A0", "left sensor"],
      ["line:M", "mega:A1", "middle sensor"],
      ["line:R", "mega:A8", "right sensor"],
    ],
    runs: [{ board: "mega", sketch: "mega_line" }],
    watch: "mega",
  },
  {
    n: 7,
    id: "lesson07_pir",
    title: "Motion sensor (PIR)",
    parts: [{ id: "pir", partId: "pir" }],
    wires: [
      ["pir:VCC", "bb2:TP6", "body 5 V"],
      ["pir:GND", "bb2:TN6", "GND"],
      ["pir:OUT", "mega:A4", "3.3 V on movement"],
    ],
    runs: [{ board: "mega", sketch: "mega_pir" }],
    watch: "mega",
  },
  {
    n: 8,
    id: "lesson08_gyro",
    title: "Gyro",
    parts: [{ id: "gyro", partId: "gyro", plug: plug("bb2", { VCC: "J12", GND: "J11", SCL: "J10", SDA: "J9", XDA: "J8", XCL: "J7", AD0: "J6", INT: "J5" }) }],
    wires: [
      ["bb2:TP7", "bb2:F12", "the gyro's VCC: body 5 V"],
      ["bb2:TN7", "bb2:F11", "the gyro's GND"],
      ["mega:D21", "bb2:F10", "SCL: the I²C clock"],
      ["mega:D20", "bb2:F9", "SDA: the I²C data"],
      ["bb2:TN8", "bb2:F6", "AD0 to GND: address 0x68"],
    ],
    runs: [{ board: "mega", sketch: "mega_gyro" }],
    watch: "mega",
  },
  {
    n: 9,
    id: "lesson09_motors",
    title: "Motors (wheels lifted)",
    parts: [
      { id: "mx1508", partId: "mx1508", plug: plug("bb1", { MA1: "C15", MA2: "C16", MB1: "C17", MB2: "C18", IN1: "G15", IN2: "G16", IN3: "G17", IN4: "G18" }) },
      { id: "mx1508-2", partId: "mx1508", plug: plug("bb1", { MA1: "C25", MA2: "C26", MB1: "C27", MB2: "C28", IN1: "G25", IN2: "G26", IN3: "G27", IN4: "G28" }) },
      ...["fl", "rl", "fr", "rr"].map((w) => ({ id: `motor-${w}`, partId: "motor" })),
    ],
    wires: [
      ["bb1:TP3", "mx1508:+", "driver #1 + : VBAT, a wire soldered to the + pad"],
      ["bb1:TN3", "mx1508:-", "driver #1 − : GND"],
      ["bb1:TP4", "mx1508-2:+", "driver #2 + : VBAT"],
      ["bb1:TN4", "mx1508-2:-", "driver #2 − : GND"],
      ["mega:D4", "bb1:J15", "M1 speed → #1 IN1"],
      ["mega:D22", "bb1:J16", "M1 direction → #1 IN2"],
      ["mega:D6", "bb1:J17", "M2 speed → #1 IN3"],
      ["mega:D24", "bb1:J18", "M2 direction → #1 IN4"],
      ["bb1:A15", "motor-fl:1", "front-left motor"],
      ["bb1:A16", "motor-fl:2", "front-left motor"],
      ["bb1:A17", "motor-rl:1", "rear-left motor"],
      ["bb1:A18", "motor-rl:2", "rear-left motor"],
      ["mega:D8", "bb1:J25", "M3 speed → #2 IN1"],
      ["mega:D26", "bb1:J26", "M3 direction → #2 IN2"],
      ["mega:D12", "bb1:J27", "M4 speed → #2 IN3"],
      ["mega:D28", "bb1:J28", "M4 direction → #2 IN4"],
      ["bb1:A25", "motor-fr:1", "front-right motor"],
      ["bb1:A26", "motor-fr:2", "front-right motor"],
      ["bb1:A27", "motor-rr:1", "rear-right motor"],
      ["bb1:A28", "motor-rr:2", "rear-right motor"],
    ],
    runs: [{ board: "mega", sketch: "mega_motors" }],
    watch: "mega",
  },
  { n: 10, id: "lesson10_screen", title: "Screen", parts: [{ id: "tft", partId: "tft", on: "uno" }], wires: [], runs: [{ board: "uno", sketch: "uno_tft" }], watch: "uno" },
  { n: 11, id: "lesson11_touch", title: "Touch", parts: [], wires: [], runs: [{ board: "uno", sketch: "uno_touch" }], watch: "uno" },
  { n: 12, id: "lesson12_sd", title: "SD card", parts: [], wires: [], runs: [{ board: "uno", sketch: "uno_sd" }], watch: "uno" },
  { n: 13, id: "lesson13_brain", title: "Brain check", parts: [{ id: "esp32", partId: "esp32" }], wires: [], runs: [{ board: "esp32", sketch: "esp_identity" }], watch: "esp32" },
  { n: 14, id: "lesson14_camera", title: "Camera", parts: [], wires: [], runs: [{ board: "esp32", sketch: "esp_camera" }], watch: "esp32" },
  {
    n: 15,
    id: "lesson15_brain_link",
    title: "Brain ↔ body link",
    parts: [
      { id: "r1k-brain", partId: "r1k", plug: plug("bb2", { "1": "C58", "2": "C61" }) },
      { id: "r2k", partId: "r2k", plug: plug("bb2", { "1": "A61", "2": "TN50" }) },
    ],
    wires: [
      ["bb1:J37", "esp32:5V", "cable pin 4: brain 5 V (MINI560 #1 OUT+)"],
      ["esp32:GND", "bb1:TN9", "cable pin 3: GND"],
      ["mega:D14", "bb2:A58", "TX3 into the divider's 1 kΩ"],
      ["esp32:RX", "bb2:D61", "cable pin 1: 3.3 V from the divider's middle"],
      ["esp32:TX", "mega:D15", "cable pin 2: straight to RX3 (3.3 V is HIGH for the Mega)"],
    ],
    runs: [
      { board: "esp32", sketch: "link_brain_esp" },
      { board: "mega", sketch: "link_brain_mega", startAfter: 1500 },
    ],
    watch: "mega",
  },
  {
    n: 16,
    id: "lesson16_screen_link",
    title: "Body ↔ screen link",
    parts: [],
    wires: [
      ["mega:D16", "uno:D0", "TX2 → the Uno's RX, under the shield"],
      ["mega:D17", "uno:D1", "the Uno's TX → RX2"],
      ["mega:D40", "uno:RESET", "the Mega can restart the screen"],
    ],
    runs: [
      { board: "uno", sketch: "link_screen_uno" },
      { board: "mega", sketch: "link_screen_mega", startAfter: 1500 },
    ],
    watch: "mega",
  },
  { n: 17, id: "lesson17_complete", title: "Final firmware: the robot is complete", parts: [], wires: [], runs: [] },
];

/** The robot as it stands after lesson `n` (all of it for n = 17). */
export function robotAfter(lessons: readonly RobotLesson[], n: number): { parts: PartInstance[]; wires: [PinRef, PinRef][] } {
  const upTo = lessons.filter((l) => l.n <= n);
  return {
    parts: upTo.flatMap((l) => l.parts),
    wires: upTo.flatMap((l) => l.wires.map(([a, b]) => [a, b] as [PinRef, PinRef])),
  };
}

/** The whole 0.1.0 robot as wiring.md describes it. */
export const ROBOT_010_PARTS: PartInstance[] = robotAfter(ROBOT_010_LESSONS, Infinity).parts;
export const ROBOT_010_WIRES: [PinRef, PinRef][] = robotAfter(ROBOT_010_LESSONS, Infinity).wires;
