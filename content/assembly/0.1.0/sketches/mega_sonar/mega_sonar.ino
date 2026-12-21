// iCodeJuniors v0.1.0 test: HC-SR04 sonar on S2 (TRIG A2, ECHO A10).
// Board: Arduino Mega 2560 · Serial Monitor 115200.
// Pass: a hand at 10 cm reads 9-11 cm; a wall at 50 cm reads 47-53 cm. "no echo" = nothing within 4 m
// (or ECHO not wired).

const uint8_t PIN_TRIG = A2, PIN_ECHO = A10;

int readCm() {
  digitalWrite(PIN_TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 25000UL);   // 25 ms ≈ 4.3 m
  if (us == 0) return -1;
  return (int)(us / 58);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  Serial.println(F("\n=== mega_sonar ==="));
}

void loop() {
  int cm = readCm();
  if (cm < 0) Serial.println(F("no echo"));
  else { Serial.print(cm); Serial.println(F(" cm")); }
  delay(200);
}
