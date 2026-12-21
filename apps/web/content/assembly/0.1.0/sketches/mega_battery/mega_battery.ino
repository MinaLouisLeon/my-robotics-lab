// iCodeJuniors v0.1.0 test: battery level (Mega A15, 10 k / 4.7 k divider).
// Board: Arduino Mega 2560 · Serial Monitor 115200.
// Pass: the printed voltage is within 0.15 V of a multimeter reading across VBAT and GND.
// If it is off, measure the Mega's 5V pin and put that value in VREF_MV.

const uint8_t PIN_BATTERY = A15;
const float VREF_MV = 5000.0;            // Mega 5V pin (measure it for better accuracy)
const float R_TOP = 10000.0, R_BOTTOM = 4700.0;

uint16_t readBatteryMv() {
  uint32_t sum = 0;
  for (uint8_t i = 0; i < 16; i++) sum += analogRead(PIN_BATTERY);
  float atPin = (sum / 16.0) * VREF_MV / 1023.0;
  return (uint16_t)(atPin * (R_TOP + R_BOTTOM) / R_BOTTOM);
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== mega_battery ==="));
  Serial.println(F("Full pack ~8.4 V, nominal 7.4 V, empty ~6.4 V."));
}

void loop() {
  uint16_t mv = readBatteryMv();
  Serial.print(F("Battery: "));
  Serial.print(mv / 1000.0, 2);
  Serial.print(F(" V  "));
  if (mv < 1000)      Serial.println(F("(no battery: switch off or divider not wired)"));
  else if (mv < 6400) Serial.println(F("(LOW: charge the pack)"));
  else if (mv > 8700) Serial.println(F("(too high: check the divider resistors)"));
  else                Serial.println(F("OK"));
  delay(1000);
}
