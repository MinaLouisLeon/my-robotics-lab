// iCodeJuniors v0.1.0 test: screen link, Mega side (pair with link_screen_uno on the Uno).
// Board: Arduino Mega 2560 · Serial Monitor 115200.
// Screen link = Serial2 (TX2 D16 -> Uno D0, RX2 D17 <- Uno D1), 500000 baud. Screen reset = D40 -> Uno RESET.
//
// 1. Pulls D40 low to reset the Uno and waits for its "SCREEN BOOT" line (checks the reset wire).
// 2. Sends 1000 packets of 32 bytes and checks every echo (the Uno shows the byte count on the TFT).
// Pass: "SCREEN BOOT after ... ms", "SCREEN READY after ... ms", then "1000 packets, 0 errors, 0 timeouts".
// Type r to run again, x to test the reset only.

const uint8_t PIN_SCREEN_RESET = 40;
const uint32_t SCREEN_BAUD = 500000;
const uint8_t PACKET = 32;
const uint16_t PACKETS = 1000;

void resetScreen() {
  pinMode(PIN_SCREEN_RESET, OUTPUT);
  digitalWrite(PIN_SCREEN_RESET, LOW);
  delay(10);
  pinMode(PIN_SCREEN_RESET, INPUT);    // release: the Uno's own 10 k pull-up brings RESET back high
}

bool waitForLine(const char* want) {
  uint8_t match = 0;
  unsigned long t0 = millis();
  while (millis() - t0 < 4000) {
    if (!Serial2.available()) continue;
    char c = Serial2.read();
    match = (c == want[match]) ? match + 1 : (c == want[0] ? 1 : 0);
    if (want[match] == 0) {
      Serial.print(want); Serial.print(F(" after ")); Serial.print(millis() - t0); Serial.println(F(" ms"));
      return true;
    }
  }
  Serial.print(F("no ")); Serial.print(want); Serial.println(F(" within 4 s. Check D40 -> Uno RESET, Uno D1 -> D17, GND."));
  return false;
}

bool waitForBoot() { return waitForLine("SCREEN BOOT"); }

void echoTest() {
  uint8_t out[PACKET], in[PACKET];
  uint16_t errors = 0, timeouts = 0;
  uint8_t seed = 0;
  unsigned long t0 = millis();
  for (uint16_t p = 0; p < PACKETS; p++) {
    for (uint8_t i = 0; i < PACKET; i++) out[i] = seed++;
    while (Serial2.available()) Serial2.read();
    Serial2.write(out, PACKET);
    uint8_t got = 0;
    unsigned long tp = millis();
    while (got < PACKET && millis() - tp < 100) if (Serial2.available()) in[got++] = Serial2.read();
    if (got < PACKET) { timeouts++; continue; }
    if (memcmp(in, out, PACKET) != 0) errors++;
  }
  Serial.print(PACKETS); Serial.print(F(" packets, ")); Serial.print(errors); Serial.print(F(" errors, "));
  Serial.print(timeouts); Serial.print(F(" timeouts, ")); Serial.print(millis() - t0); Serial.println(F(" ms"));
  Serial.println(errors == 0 && timeouts == 0 ? F("PASS") : F("CHECK"));
}

void runAll() {
  resetScreen();
  if (waitForBoot() && waitForLine("SCREEN READY")) echoTest();   // READY = start screen drawn
}

void setup() {
  Serial.begin(115200);
  Serial2.begin(SCREEN_BAUD);
  pinMode(PIN_SCREEN_RESET, INPUT);
  Serial.println(F("\n=== link_screen_mega ==="));
  runAll();
  Serial.println(F("Type r to run again, x for reset only."));
}

void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c == 'r') runAll();
  if (c == 'x') { resetScreen(); waitForBoot(); }
}
