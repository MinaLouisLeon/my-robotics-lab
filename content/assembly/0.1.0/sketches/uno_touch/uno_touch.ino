// iCodeJuniors v0.1.0 test: resistive touch on the 2.4" TFT shield.
// Board: Arduino Uno · Serial Monitor 115200 · Libraries: MCUFRIEND_kbv, Adafruit GFX, Adafruit TouchScreen.
// Unplug the D0 wire (from the Mega) before uploading. Do NOT touch the screen while it starts.
//
// 1. Finds the 4 touch pins by itself (they are shared with the screen pins: 2 of A1-A3, 2 of D6-D9).
// 2. Then prints raw X / Y / pressure while you press, and draws a dot where you press.
// Pass: two pin pairs are found; pressure appears only while pressing; touching the 4 corners gives 4
// clearly different X / Y pairs. Write down the found pins and the corner values (top-left, top-right,
// bottom-left, bottom-right): the screen library uses them (step 4). The dot does not have to land under
// your finger yet (that needs the corner values).

#include <MCUFRIEND_kbv.h>
#include <TouchScreen.h>

MCUFRIEND_kbv tft;
const uint8_t ANALOG_CANDIDATES[3] = {A1, A2, A3};
const uint8_t DIGITAL_CANDIDATES[4] = {6, 7, 8, 9};
uint8_t pairA[2], pairD[2], found = 0;   // pair i = analog pin pairA[i] joined to digital pin pairD[i] by a touch plate
TouchScreen* ts = nullptr;
uint8_t XP, XM, YP, YM;

const char* aName(uint8_t p) { return p == A1 ? "A1" : p == A2 ? "A2" : p == A3 ? "A3" : "A?"; }

// A touch plate is a ~300-1000 ohm resistor between its 2 pins. With the analog pin pulled up
// (~35 kohm inside the chip) and the digital pin LOW, a joined pair reads very low (< 100).
// Every shield pin (A0-A4, D2-D9) is parked with a pull-up so the screen stays deselected
// (CS A3 and RD A0 high) and cannot drive D6-D9 during the scan.
const uint8_t SHIELD_PINS[13] = {A0, A1, A2, A3, A4, 2, 3, 4, 5, 6, 7, 8, 9};
void parkShieldPins() { for (uint8_t i = 0; i < 13; i++) pinMode(SHIELD_PINS[i], INPUT_PULLUP); }

void findTouchPins() {
  for (uint8_t a = 0; a < 3; a++) {
    for (uint8_t d = 0; d < 4; d++) {
      parkShieldPins();
      pinMode(DIGITAL_CANDIDATES[d], OUTPUT);
      digitalWrite(DIGITAL_CANDIDATES[d], LOW);
      delay(2);
      analogRead(ANALOG_CANDIDATES[a]);          // first read after a channel switch is thrown away
      int v = analogRead(ANALOG_CANDIDATES[a]);
      if (v < 300 && found < 2) {
        pairA[found] = ANALOG_CANDIDATES[a];
        pairD[found] = DIGITAL_CANDIDATES[d];
        Serial.print(F("plate ")); Serial.print(found + 1); Serial.print(F(": "));
        Serial.print(aName(pairA[found])); Serial.print(F(" <-> D")); Serial.print(pairD[found]);
        Serial.print(F("  (reading ")); Serial.print(v); Serial.println(F(")"));
        found++;
      }
    }
  }
  parkShieldPins();   // tft.begin() sets the pins up for the screen again
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== uno_touch ===  (don't touch the screen yet)"));
  findTouchPins();
  uint16_t id = tft.readID();
  tft.begin(id == 0 || id == 0xFFFF || id == 0xD3D3 ? 0x9341 : id);
  tft.setRotation(1);
  tft.fillScreen(0x0000);
  tft.setTextColor(0xFFFF);
  tft.setTextSize(2);
  tft.setCursor(10, 10);

  if (found != 2) {
    Serial.println(F("FAIL: did not find 2 touch plates. Check the shield is seated; don't touch while starting."));
    tft.print(F("Touch pins NOT found"));
    while (true) {}
  }
  // plate 1 = X (XM analog, XP digital), plate 2 = Y (YP analog, YM digital). Swapped X/Y is fine for now.
  XM = pairA[0]; XP = pairD[0]; YP = pairA[1]; YM = pairD[1];
  ts = new TouchScreen(XP, YP, XM, YM, 300);
  Serial.print(F("Use: XP=D")); Serial.print(XP); Serial.print(F(" XM=")); Serial.print(aName(XM));
  Serial.print(F(" YP=")); Serial.print(aName(YP)); Serial.print(F(" YM=D")); Serial.println(YM);
  tft.print(F("Touch the 4 corners"));
  Serial.println(F("Now press the screen (corners: TL, TR, BL, BR)..."));
}

void loop() {
  TSPoint p = ts->getPoint();
  pinMode(XM, OUTPUT); pinMode(YP, OUTPUT);   // shared with the screen: give them back after every read
  if (p.z > 100 && p.z < 1000) {
    Serial.print(F("raw x:")); Serial.print(p.x); Serial.print(F(" y:")); Serial.print(p.y);
    Serial.print(F(" pressure:")); Serial.println(p.z);
    int sx = map(p.x, 100, 920, 0, tft.width());     // rough guess until calibrated
    int sy = map(p.y, 100, 920, 0, tft.height());
    tft.fillCircle(constrain(sx, 0, tft.width() - 1), constrain(sy, 0, tft.height() - 1), 3, 0x07E0);
    delay(60);
  }
}
