// iCodeJuniors v0.1.0 test: HC-SR501 PIR on S3 (OUT A4).
// Board: Arduino Mega 2560 · Serial Monitor 115200.
// Wait about 1 minute after power-on (the PIR settles), keep still, then wave a hand.
// Pass: "MOTION" when you move, "quiet" a few seconds after you stop.
// The PIR output is 3.3 V; the sketch also prints the analog value: a HIGH should read > 600.

const uint8_t PIN_PIR = A4;
bool last = false;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_PIR, INPUT);
  Serial.println(F("\n=== mega_pir ===  (settling time ~1 min after power-on)"));
}

void loop() {
  bool now = digitalRead(PIN_PIR);
  if (now != last) {
    last = now;
    Serial.print(now ? F("MOTION") : F("quiet"));
    Serial.print(F("   (analog ")); Serial.print(analogRead(PIN_PIR)); Serial.println(F(")"));
  }
  delay(50);
}
