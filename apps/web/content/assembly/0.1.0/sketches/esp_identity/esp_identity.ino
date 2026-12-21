// iCodeJuniors v0.1.0 test: ELEGOO ESP32-S3 module identity (chip, flash, PSRAM).
// Board: ESP32S3 Dev Module · USB CDC On Boot: Enabled · Flash Size: 8MB · Partition: 8M with spiffs
//        · PSRAM: OPI PSRAM. Serial Monitor 115200.
// Unplug the 4-wire cable first; power and data come from USB-C.
// Pass: chip = ESP32-S3, flash = 8 MB, PSRAM found (about 8 MB). Write the values in wiring.md 4.10a.
// If the board keeps rebooting or PSRAM is not found: set PSRAM to "QSPI PSRAM", upload again and tell us.

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 3000) {}
  delay(200);
  Serial.println("\n=== esp_identity ===");
  Serial.printf("Chip:      %s rev %d, %d cores, %lu MHz\n", ESP.getChipModel(), ESP.getChipRevision(),
                ESP.getChipCores(), (unsigned long)ESP.getCpuFreqMHz());
  Serial.printf("Flash:     %lu bytes (%.1f MB) at %lu Hz\n", (unsigned long)ESP.getFlashChipSize(),
                ESP.getFlashChipSize() / 1048576.0, (unsigned long)ESP.getFlashChipSpeed());
  if (psramFound()) {
    Serial.printf("PSRAM:     found, %lu bytes (%.1f MB), free %lu\n", (unsigned long)ESP.getPsramSize(),
                  ESP.getPsramSize() / 1048576.0, (unsigned long)ESP.getFreePsram());
  } else {
    Serial.println("PSRAM:     NOT found  (try PSRAM: QSPI PSRAM)");
  }
  Serial.printf("Heap:      %lu bytes free\n", (unsigned long)ESP.getFreeHeap());
  uint64_t mac = ESP.getEfuseMac();
  Serial.printf("MAC:       %02X:%02X:%02X:%02X:%02X:%02X\n", (uint8_t)mac, (uint8_t)(mac >> 8),
                (uint8_t)(mac >> 16), (uint8_t)(mac >> 24), (uint8_t)(mac >> 32), (uint8_t)(mac >> 40));
  Serial.printf("SDK:       %s\n", ESP.getSdkVersion());

  bool ok = String(ESP.getChipModel()).indexOf("S3") >= 0 && ESP.getFlashChipSize() >= 8UL * 1048576 && psramFound();
  Serial.println(ok ? "PASS" : "CHECK the values above");
}

void loop() {
  delay(5000);
  Serial.printf("alive, %lu s\n", (unsigned long)(millis() / 1000));
}
