// iCodeJuniors v0.1.0 test: LTI line board on S1 (L A0, M A1, R A8).
// Board: Arduino Mega 2560 · Serial Monitor 115200 (or Serial Plotter).
// Pass: over white paper all three read low; over black tape (or lifted up in the air) they read high.
// Move the black tape left -> right under the robot: L, then M, then R go high in that order.
// Write down the white and black values: the library uses the middle as the threshold.

const uint8_t PIN_L = A0, PIN_M = A1, PIN_R = A8;

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== mega_line ==="));
}

void loop() {
  Serial.print(F("L:")); Serial.print(analogRead(PIN_L));
  Serial.print(F(" M:")); Serial.print(analogRead(PIN_M));
  Serial.print(F(" R:")); Serial.println(analogRead(PIN_R));
  delay(150);
}
