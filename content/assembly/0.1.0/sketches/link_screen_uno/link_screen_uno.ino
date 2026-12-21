// iCodeJuniors v0.1.0 test: screen link, Uno side (pair with link_screen_mega on the Mega).
// Board: Arduino Uno · Libraries: MCUFRIEND_kbv, Adafruit GFX.
// Unplug the D0 wire before uploading, plug it back after.
// The Uno's D0/D1 are the link (500000 baud) so this sketch reports on the TFT, not the Serial Monitor.
//
// On every start it sends "SCREEN BOOT" (the Mega uses it to check the D40 reset wire) and,
// once its start screen is drawn, "SCREEN READY";
// then echoes every byte back and shows the counts on the screen.
// This is a raw wiring test, not the screen protocol (that is step 3).

#include <MCUFRIEND_kbv.h>

MCUFRIEND_kbv tft;
uint32_t bytes = 0, lastShown = 0xFFFFFFFF;
uint16_t boots = 0;
unsigned long lastDraw = 0;

void setup() {
  Serial.begin(500000);
  Serial.print(F("SCREEN BOOT\n"));
  uint16_t id = tft.readID();
  tft.begin(id == 0 || id == 0xFFFF || id == 0xD3D3 ? 0x9341 : id);
  tft.setRotation(1);
  tft.fillScreen(0x0000);
  tft.setTextColor(0xFFFF, 0x0000);
  tft.setTextSize(2);
  tft.setCursor(10, 10);
  tft.print(F("link_screen_uno"));
  tft.setCursor(10, 40);
  tft.print(F("500000 baud, echo"));
  tft.setCursor(10, 70);
  tft.print(F("started at ")); tft.print(millis()); tft.print(F(" ms"));
  Serial.print(F("SCREEN READY\n"));      // start screen drawn: the Mega may send now
}

void loop() {
  while (Serial.available()) { Serial.write(Serial.read()); bytes++; }
  // Draw only when the link is quiet: the Mega waits for each echo, so nothing is lost while drawing.
  if (bytes != lastShown && millis() - lastDraw > 300 && !Serial.available()) {
    lastDraw = millis();
    lastShown = bytes;
    tft.setCursor(10, 110);
    tft.print(F("bytes echoed: ")); tft.print(bytes); tft.print(F("   "));
  }
}
