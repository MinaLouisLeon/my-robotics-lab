// What each lesson's sketch does (plan W5, v1.0): every .ino in content/sketches translated
// line by line into the simulator's Arduino API. Keep them in step with the sketches.
//
// Translation rules:
// - Each call makes a fresh behaviour, so the sketch's global variables start over on every Run.
// - C integer maths stays integer: Math.trunc where the sketch divides whole numbers.
// - float values are printed through a.f() (2 decimals, like Serial.print(float)).
// - Sketch functions that call delay() are generators, called with yield*.

import { HIGH, LOW, type Arduino, type Behaviour, type Level, type SketchStep } from "../sim/runtime";

type Factory = () => Behaviour;

/** while (true) { } — the sketch stops here for good. */
function* halt(a: Arduino): SketchStep {
  while (true) yield* a.delay(1e12);
}

/** int distanceCm() from lessons 7, 9, 10 and 11 (TRIG D7, ECHO D8). */
function* distanceCm(a: Arduino, TRIG_PIN = 7, ECHO_PIN = 8): Generator<{ wait: number }, number, void> {
  a.digitalWrite(TRIG_PIN, LOW);
  yield* a.delayMicroseconds(2);
  a.digitalWrite(TRIG_PIN, HIGH);
  yield* a.delayMicroseconds(10);
  a.digitalWrite(TRIG_PIN, LOW);
  const us = a.pulseIn(ECHO_PIN, HIGH, 30000);
  return Math.trunc(us / 58);
}

const lesson01_blink: Factory = () => {
  const LED_PIN = 13;
  return {
    *setup(a) {
      a.pinMode(LED_PIN, "OUTPUT");
    },
    *loop(a) {
      a.digitalWrite(LED_PIN, HIGH);
      yield* a.delay(500);
      a.digitalWrite(LED_PIN, LOW);
      yield* a.delay(500);
    },
  };
};

const lesson02_serial: Factory = () => {
  let count = 0;
  let total = 0;
  let half = 0.0;
  let isEven = false;
  return {
    *setup(a) {
      a.Serial.begin(9600);
      a.Serial.println("Hello from the Uno!");
    },
    *loop(a) {
      count = count + 1;
      total = total + count;
      half = count / 2.0;
      isEven = count % 2 === 0;
      a.Serial.print("count=");
      a.Serial.print(count);
      a.Serial.print(" total=");
      a.Serial.print(total);
      a.Serial.print(" half=");
      a.Serial.print(a.f(half));
      a.Serial.print(" even=");
      a.Serial.println(isEven);
      yield* a.delay(1000);
    },
  };
};

const lesson03_buttons: Factory = () => {
  const BUTTON_PIN = 2;
  const LED_PIN = 13;
  let ledOn = false;
  let lastButton: Level = LOW;
  return {
    *setup(a) {
      a.pinMode(BUTTON_PIN, "INPUT");
      a.pinMode(LED_PIN, "OUTPUT");
      a.Serial.begin(9600);
    },
    *loop(a) {
      const button = a.digitalRead(BUTTON_PIN);
      if (button === HIGH && lastButton === LOW) {
        ledOn = !ledOn;
        if (ledOn) {
          a.digitalWrite(LED_PIN, HIGH);
          a.Serial.println("LED on");
        } else {
          a.digitalWrite(LED_PIN, LOW);
          a.Serial.println("LED off");
        }
      }
      if (button !== lastButton) yield* a.delay(50);
      lastButton = button;
    },
  };
};

const lesson04_knob: Factory = () => {
  const KNOB_PIN = "A0";
  return {
    *setup(a) {
      a.Serial.begin(9600);
    },
    *loop(a) {
      const raw = a.analogRead(KNOB_PIN);
      const volts = (raw * 5.0) / 1023.0;
      const percent = a.map(raw, 0, 1023, 0, 100);
      a.Serial.print("raw=");
      a.Serial.print(raw);
      a.Serial.print(" volts=");
      a.Serial.print(a.f(volts));
      a.Serial.print(" percent=");
      a.Serial.println(percent);
      yield* a.delay(200);
    },
  };
};

function setColour(a: Arduino, red: number, green: number, blue: number, RED_PIN = 5, GREEN_PIN = 6, BLUE_PIN = 3) {
  a.analogWrite(RED_PIN, red);
  a.analogWrite(GREEN_PIN, green);
  a.analogWrite(BLUE_PIN, blue);
}

const lesson05_colours: Factory = () => {
  const KNOB_PIN = "A0";
  return {
    *setup(a) {
      a.pinMode(5, "OUTPUT");
      a.pinMode(6, "OUTPUT");
      a.pinMode(3, "OUTPUT");
      setColour(a, 255, 0, 0);
      yield* a.delay(500);
      setColour(a, 0, 255, 0);
      yield* a.delay(500);
      setColour(a, 0, 0, 255);
      yield* a.delay(500);
      setColour(a, 255, 255, 255);
      yield* a.delay(500);
    },
    *loop(a) {
      const raw = a.analogRead(KNOB_PIN);
      const amount = a.map(raw, 0, 1023, 0, 255);
      setColour(a, amount, 0, 255 - amount);
    },
  };
};

const NOTE_C = 262, NOTE_D = 294, NOTE_E = 330, NOTE_F = 349, NOTE_G = 392, NOTE_A = 440; // prettier-ignore

const lesson06_music: Factory = () => {
  const BUZZER_PIN = 4;
  const BUTTON_PIN = 2;
  const melody = [NOTE_C, NOTE_C, NOTE_G, NOTE_G, NOTE_A, NOTE_A, NOTE_G, NOTE_F, NOTE_F, NOTE_E, NOTE_E, NOTE_D, NOTE_D, NOTE_C];
  const beats = [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2];
  const NOTES = melody.length;
  const BEAT_MS = 300;
  function* playNote(a: Arduino, frequency: number, beatCount: number): SketchStep {
    const ms = beatCount * BEAT_MS;
    a.tone(BUZZER_PIN, frequency, Math.trunc((ms * 9) / 10));
    yield* a.delay(ms);
  }
  function* playMelody(a: Arduino): SketchStep {
    for (let i = 0; i < NOTES; i++) yield* playNote(a, melody[i], beats[i]);
  }
  return {
    *setup(a) {
      a.pinMode(BUTTON_PIN, "INPUT");
      yield* playMelody(a);
    },
    *loop(a) {
      if (a.digitalRead(BUTTON_PIN) === HIGH) yield* playMelody(a);
    },
  };
};

const lesson07_distance: Factory = () => ({
  *setup(a) {
    a.pinMode(7, "OUTPUT");
    a.pinMode(8, "INPUT");
    a.pinMode(5, "OUTPUT");
    a.pinMode(6, "OUTPUT");
    a.pinMode(3, "OUTPUT");
    a.Serial.begin(9600);
  },
  *loop(a) {
    const cm = yield* distanceCm(a);
    a.Serial.print(cm);
    a.Serial.println(" cm");
    if (cm === 0 || cm > 50) setColour(a, 0, 255, 0);
    else if (cm > 20) setColour(a, 255, 120, 0);
    else setColour(a, 255, 0, 0);
    yield* a.delay(100);
  },
});

const lesson08_servo: Factory = () => {
  const SERVO_PIN = 10;
  const KNOB_PIN = "A0";
  return {
    *setup(a) {
      a.Serial.begin(9600);
      a.servoWrite(SERVO_PIN, 0);
      yield* a.delay(500);
      a.servoWrite(SERVO_PIN, 180);
      yield* a.delay(500);
      a.servoWrite(SERVO_PIN, 90);
      yield* a.delay(500);
    },
    *loop(a) {
      const raw = a.analogRead(KNOB_PIN);
      const angle = a.map(raw, 0, 1023, 0, 180);
      a.servoWrite(SERVO_PIN, angle);
      a.Serial.println(angle);
      yield* a.delay(15);
    },
  };
};

const lesson09_millis: Factory = () => {
  const LED_PIN = 13;
  const BUZZER_PIN = 4;
  let lastBlink = 0;
  let lastBeep = 0;
  let ledOn = false;
  return {
    *setup(a) {
      a.pinMode(LED_PIN, "OUTPUT");
      a.pinMode(7, "OUTPUT");
      a.pinMode(8, "INPUT");
    },
    *loop(a) {
      const now = a.millis();
      if (now - lastBlink >= 500) {
        lastBlink = now;
        ledOn = !ledOn;
        a.digitalWrite(LED_PIN, ledOn);
      }
      const cm = yield* distanceCm(a);
      if (cm > 0 && cm < 60) {
        const gap = cm * 10;
        if (now - lastBeep >= gap) {
          lastBeep = now;
          a.tone(BUZZER_PIN, 1000, 40);
        }
      }
    },
  };
};

const lesson10_oled: Factory = () => ({
  *setup(a) {
    a.pinMode(7, "OUTPUT");
    a.pinMode(8, "INPUT");
    a.Serial.begin(9600);
    if (!a.screen.begin()) {
      a.Serial.println("Screen failed to start: not enough memory");
      yield* halt(a);
    }
    a.screen.setTextColor();
  },
  *loop(a) {
    const s = a.screen;
    const cm = yield* distanceCm(a);
    s.clearDisplay();
    s.setTextSize(1);
    s.setCursor(0, 0);
    s.print("Distance");
    s.setTextSize(3);
    s.setCursor(0, 20);
    s.print(cm);
    s.print(" cm");
    const bar = a.map(a.constrain(cm, 0, 100), 0, 100, 0, 128);
    s.fillRect(0, 56, bar, 8, 1);
    s.display();
    yield* a.delay(100);
  },
});

const lesson11_radar: Factory = () => {
  const BUTTON_PIN = 2, BUZZER_PIN = 4, SERVO_PIN = 10; // prettier-ignore
  const ALARM_CM = 30;
  type Mode = "SLEEP" | "SCAN" | "ALARM";
  let mode: Mode = "SLEEP";
  let angle = 90;
  let step = 3;
  let lastMove = 0;
  let lastBeep = 0;
  let clearSince = 0;
  let lastButton: Level = LOW;

  function* buttonPressed(a: Arduino): Generator<{ wait: number }, boolean, void> {
    const button = a.digitalRead(BUTTON_PIN);
    const pressed = button === HIGH && lastButton === LOW;
    if (button !== lastButton) yield* a.delay(50);
    lastButton = button;
    return pressed;
  }
  function show(a: Arduino, title: string, cm: number) {
    const s = a.screen;
    s.clearDisplay();
    s.setTextSize(2);
    s.setCursor(0, 0);
    s.print(title);
    if (cm > 0) {
      s.setTextSize(1);
      s.setCursor(0, 30);
      s.print("angle    ");
      s.print(angle);
      s.setCursor(0, 45);
      s.print("distance ");
      s.print(cm);
      s.print(" cm");
    }
    s.display();
  }

  return {
    *setup(a) {
      a.pinMode(BUTTON_PIN, "INPUT");
      a.pinMode(7, "OUTPUT");
      a.pinMode(8, "INPUT");
      a.servoWrite(SERVO_PIN, angle);
      a.Serial.begin(9600);
      if (!a.screen.begin()) {
        a.Serial.println("Screen failed to start: not enough memory");
        yield* halt(a);
      }
      a.screen.setTextColor();
      show(a, "SLEEP", 0);
    },
    *loop(a) {
      const now = a.millis();
      if (yield* buttonPressed(a)) {
        if (mode === "SLEEP") {
          mode = "SCAN";
          show(a, "SCAN", 0);
        } else {
          mode = "SLEEP";
          show(a, "SLEEP", 0);
        }
      }
      switch (mode) {
        case "SLEEP":
          break;
        case "SCAN":
          if (now - lastMove >= 30) {
            lastMove = now;
            angle = angle + step;
            if (angle >= 180 || angle <= 0) {
              angle = a.constrain(angle, 0, 180);
              step = -step;
            }
            a.servoWrite(SERVO_PIN, angle);
            const cm = yield* distanceCm(a);
            if (cm > 0 && cm < ALARM_CM) {
              mode = "ALARM";
              clearSince = now;
              show(a, "ALARM!", cm);
            }
          }
          break;
        case "ALARM": {
          const cm = yield* distanceCm(a);
          if (cm > 0 && cm < ALARM_CM) clearSince = now;
          if (now - lastBeep >= 200) {
            lastBeep = now;
            a.tone(BUZZER_PIN, 1500, 80);
            show(a, "ALARM!", cm);
          }
          if (now - clearSince > 2000) {
            mode = "SCAN";
            show(a, "SCAN", 0);
          }
          break;
        }
      }
    },
  };
};

const BEHAVIOURS: Record<string, Factory> = {
  lesson01_blink,
  lesson02_serial,
  lesson03_buttons,
  lesson04_knob,
  lesson05_colours,
  lesson06_music,
  lesson07_distance,
  lesson08_servo,
  lesson09_millis,
  lesson10_oled,
  lesson11_radar,
};

/** A fresh behaviour for a lesson's sketch (its variables start over), or undefined if it has none. */
export function behaviourFor(lesson: string): Behaviour | undefined {
  return BEHAVIOURS[lesson]?.();
}
