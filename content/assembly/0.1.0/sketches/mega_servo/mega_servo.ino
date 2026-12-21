// iCodeJuniors v0.1.0 test: SG90 servo on D31 (sonar holder).
// Board: Arduino Mega 2560 · Serial Monitor 115200, line ending "Newline".
// Sweeps 0 -> 180 -> 0 once, then centres at 90. Type an angle (0-180) to move there.
// Pass: smooth sweep, no buzzing at rest, 90 = sonar looks straight ahead
// (if not, loosen the horn screw and re-fit the horn at 90).

#include <Servo.h>

const uint8_t PIN_SERVO1 = 31;
Servo servo;

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== mega_servo ==="));
  servo.attach(PIN_SERVO1);
  for (int a = 0; a <= 180; a += 5) { servo.write(a); delay(30); }
  for (int a = 180; a >= 0; a -= 5) { servo.write(a); delay(30); }
  servo.write(90);
  Serial.println(F("At 90. Type an angle 0-180:"));
}

void loop() {
  if (Serial.available()) {
    int a = Serial.parseInt();
    if (a >= 0 && a <= 180) { servo.write(a); Serial.print(F("-> ")); Serial.println(a); }
    while (Serial.available()) Serial.read();
  }
}
