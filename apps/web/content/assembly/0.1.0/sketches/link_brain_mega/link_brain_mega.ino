// iCodeJuniors v0.1.0 test: brain link, Mega side (pair with link_brain_esp on the ESP module).
// Board: Arduino Mega 2560 · Serial Monitor 115200. Brain link = Serial3 (TX3 D14, RX3 D15), 250000 baud.
// Battery on (the module runs from the brain 5 V), module's USB-C unplugged, 4-wire cable plugged.
//
// 1. Asks "?ID" and prints the module's answer (chip, flash, PSRAM).
// 2. Sends 1000 packets of 32 bytes (all byte values 0-255) and checks every echo.
// Pass: an "ID ESP32-S3 ..." line, then "1000 packets, 0 errors, 0 timeouts".
// No answer at all: swap check of pins 1/2 (module RX/TX), GND joined, divider on D14 (1 k in series, 2 k to GND).
// A few errors: the 3.3 V from the module is near the Mega's HIGH limit: tell us the error count.
// Type r to run the test again.

const uint32_t LINK_BAUD = 250000;
const uint8_t PACKET = 32;
const uint16_t PACKETS = 1000;

void askId() {
  while (Serial3.available()) Serial3.read();
  Serial3.print("?ID\n");
  Serial.println(F("Asked ?ID, answer:"));
  unsigned long t0 = millis();
  bool any = false;
  while (millis() - t0 < 500) {
    if (Serial3.available()) { Serial.write(Serial3.read()); any = true; }
  }
  if (!any) Serial.println(F("  (nothing: the module does not answer)"));
}

void echoTest() {
  uint8_t out[PACKET], in[PACKET];
  uint16_t errors = 0, timeouts = 0;
  uint8_t seed = 0;
  unsigned long t0 = millis();
  for (uint16_t p = 0; p < PACKETS; p++) {
    for (uint8_t i = 0; i < PACKET; i++) out[i] = seed++;     // walks through every byte value
    while (Serial3.available()) Serial3.read();
    Serial3.write(out, PACKET);
    uint8_t got = 0;
    unsigned long tp = millis();
    while (got < PACKET && millis() - tp < 50) if (Serial3.available()) in[got++] = Serial3.read();
    if (got < PACKET) { timeouts++; continue; }
    if (memcmp(in, out, PACKET) != 0) errors++;
  }
  unsigned long ms = millis() - t0;
  Serial.print(PACKETS); Serial.print(F(" packets, ")); Serial.print(errors); Serial.print(F(" errors, "));
  Serial.print(timeouts); Serial.print(F(" timeouts, ")); Serial.print(ms); Serial.println(F(" ms"));
  Serial.println(errors == 0 && timeouts == 0 ? F("PASS") : F("CHECK"));
}

void setup() {
  Serial.begin(115200);
  Serial3.begin(LINK_BAUD);
  Serial.println(F("\n=== link_brain_mega ==="));
  delay(1500);                     // give the module time to boot after the battery is switched on
  askId();
  echoTest();
  Serial.println(F("Type r to run again."));
}

void loop() {
  if (Serial.available() && Serial.read() == 'r') { askId(); echoTest(); }
}
