// iCodeJuniors v0.1.0 test: 2.4" TFT shield on the Uno, controller ID + colours.
// Board: Arduino Uno · Serial Monitor 115200 · Libraries: MCUFRIEND_kbv, Adafruit GFX.
// Unplug the D0 wire (from the Mega) before uploading.
// Pass: the ID is printed and shown on screen (write it in wiring.md check C6), the screen fills
// red, green, blue, white, black in that order, then shows the test card with the text upright
// in landscape (320 × 240).
// If the colours are wrong (blue looks red): tell us the ID, the driver needs a different setting.
// If the screen stays white: the ID is 0x0000 / 0xFFFF / 0xD3D3: the shield is not seated well.

#include <MCUFRIEND_kbv.h>

MCUFRIEND_kbv tft;

#define BLACK 0x0000
#define RED   0xF800
#define GREEN 0x07E0
#define BLUE  0x001F
#define WHITE 0xFFFF
#define YELLOW 0xFFE0

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== uno_tft ==="));
  uint16_t id = tft.readID();
  Serial.print(F("TFT ID = 0x")); Serial.println(id, HEX);
  if (id == 0x0000 || id == 0xFFFF || id == 0xD3D3) {
    Serial.println(F("Bad ID: check the shield is pressed fully onto the Uno. Trying 0x9341 anyway."));
    id = 0x9341;
  }
  tft.begin(id);
  tft.setRotation(1);   // landscape
  Serial.print(F("Size: ")); Serial.print(tft.width()); Serial.print(F(" x ")); Serial.println(tft.height());

  const uint16_t fills[5] = {RED, GREEN, BLUE, WHITE, BLACK};
  const char* names[5] = {"red", "green", "blue", "white", "black"};
  for (uint8_t i = 0; i < 5; i++) {
    Serial.print(F("fill ")); Serial.println(names[i]);
    tft.fillScreen(fills[i]);
    delay(600);
  }

  // test card
  tft.drawRect(0, 0, tft.width(), tft.height(), WHITE);
  tft.fillRect(10, 10, 60, 40, RED);
  tft.fillRect(80, 10, 60, 40, GREEN);
  tft.fillRect(150, 10, 60, 40, BLUE);
  tft.setTextColor(WHITE);
  tft.setTextSize(3);
  tft.setCursor(10, 70);
  tft.print(F("iCodeJuniors"));
  tft.setTextSize(2);
  tft.setCursor(10, 110);
  tft.print(F("TFT ID 0x")); tft.print(id, HEX);
  tft.setCursor(10, 140);
  tft.print(tft.width()); tft.print(F(" x ")); tft.print(tft.height());
  tft.setTextColor(YELLOW);
  tft.setCursor(10, 200);
  tft.print(F("eyes go here  ( o   o )"));
  Serial.println(F("Done: check the test card."));
}

void loop() {}
