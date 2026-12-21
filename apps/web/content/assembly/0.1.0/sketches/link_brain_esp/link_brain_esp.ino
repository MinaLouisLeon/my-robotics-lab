// iCodeJuniors v0.1.0 test: brain link, ESP32-S3 side (pair with link_brain_mega on the Mega).
// Board settings: as esp_identity. Upload by USB-C, then UNPLUG USB-C and plug the 4-wire cable:
// the module now runs from the brain 5 V and talks only over the cable.
//
// Link UART: RX = GPIO3 (from Mega TX3 through the 1 k / 2 k divider), TX = GPIO40 (to Mega RX3), 250000 baud.
// Echoes every byte back. When the line "?ID" arrives it also answers with one "ID ..." line.
// This is a raw wiring test, not the robot's link protocol (that is step 3).

const int LINK_RX = 3, LINK_TX = 40;
const uint32_t LINK_BAUD = 250000;

char line[16];
uint8_t lineLen = 0;

void setup() {
  Serial.begin(115200);                                   // USB, only if you watch with USB-C in
  Serial1.setRxBufferSize(1024);
  Serial1.begin(LINK_BAUD, SERIAL_8N1, LINK_RX, LINK_TX);
  Serial.println("\n=== link_brain_esp: echoing on GPIO3/GPIO40 at 250000 ===");
}

void loop() {
  while (Serial1.available()) {
    uint8_t b = Serial1.read();
    Serial1.write(b);
    if (b == '\n') {
      line[lineLen] = 0;
      if (strcmp(line, "?ID") == 0) {
        Serial1.printf("ID %s rev%d flash=%luMB psram=%luMB\n", ESP.getChipModel(), ESP.getChipRevision(),
                       (unsigned long)(ESP.getFlashChipSize() >> 20), (unsigned long)(ESP.getPsramSize() >> 20));
      }
      lineLen = 0;
    } else if (lineLen < sizeof(line) - 1) {
      line[lineLen++] = (char)b;
    } else {
      lineLen = 0;
    }
  }
}
