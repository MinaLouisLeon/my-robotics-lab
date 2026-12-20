// iCodeJuniors v0.1.0 test: microSD card in the TFT shield's slot (SPI, CS = D10).
// Board: Arduino Uno · Serial Monitor 115200 · Library: SD.
// Unplug the D0 wire (from the Mega) before uploading. Card formatted FAT32, 2-32 GB.
// Pass: card type + "FAT32" + size are printed, the test file is written, read back and matches,
// the root folder is listed, then the test file is deleted.

#include <SPI.h>
#include <SD.h>

const uint8_t PIN_SD_CS = 10;
Sd2Card card;
SdVolume volume;

void listRoot() {
  File root = SD.open("/");
  Serial.println(F("Root folder:"));
  while (true) {
    File f = root.openNextFile();
    if (!f) break;
    Serial.print(F("  ")); Serial.print(f.name());
    if (f.isDirectory()) Serial.println(F("/"));
    else { Serial.print(F("  ")); Serial.print(f.size()); Serial.println(F(" bytes")); }
    f.close();
  }
  root.close();
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== uno_sd ==="));
  pinMode(PIN_SD_CS, OUTPUT);

  if (!card.init(SPI_HALF_SPEED, PIN_SD_CS)) {
    Serial.println(F("FAIL: no card (is it pushed in fully? 2-32 GB?)"));
    return;
  }
  Serial.print(F("Card type: "));
  switch (card.type()) {
    case SD_CARD_TYPE_SD1: Serial.println(F("SD1")); break;
    case SD_CARD_TYPE_SD2: Serial.println(F("SD2")); break;
    case SD_CARD_TYPE_SDHC: Serial.println(F("SDHC")); break;
    default: Serial.println(F("unknown"));
  }
  if (!volume.init(card)) { Serial.println(F("FAIL: no FAT16/FAT32 partition. Format the card as FAT32.")); return; }
  Serial.print(F("Format: FAT")); Serial.println(volume.fatType());
  if (volume.fatType() != 32) Serial.println(F("CHECK: v1 expects FAT32"));
  uint32_t mb = (uint32_t)volume.blocksPerCluster() * volume.clusterCount() / 2048;
  Serial.print(F("Size: ")); Serial.print(mb); Serial.println(F(" MB"));

  if (!SD.begin(PIN_SD_CS)) { Serial.println(F("FAIL: SD.begin")); return; }
  const char* name = "ICJTEST.TXT";
  SD.remove(name);
  File f = SD.open(name, FILE_WRITE);
  if (!f) { Serial.println(F("FAIL: cannot write (card locked?)")); return; }
  f.print(F("iCodeJuniors SD test 0123456789"));
  f.close();

  f = SD.open(name);
  char buf[40] = {0};
  uint8_t n = f ? f.read(buf, sizeof(buf) - 1) : 0;
  if (f) f.close();
  bool ok = n == 31 && strcmp(buf, "iCodeJuniors SD test 0123456789") == 0;
  Serial.println(ok ? F("Write + read back: OK") : F("FAIL: read back does not match"));

  listRoot();
  SD.remove(name);
  Serial.println(ok ? F("PASS") : F("CHECK the messages above"));
}

void loop() {}
