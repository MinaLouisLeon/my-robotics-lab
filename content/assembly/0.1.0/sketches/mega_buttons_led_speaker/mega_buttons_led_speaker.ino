// iCodeJuniors v0.1.0 test: buttons ◀ ● ▶ (D33 D35 D37), WS2812 status light (D39), speaker (D41).
// Board: Arduino Mega 2560 · Serial Monitor 115200. Library: Adafruit NeoPixel.
// At start: the light shows red, green, blue, white (0.5 s each) and the speaker plays 3 rising notes.
// Then: ◀ = red + low beep, ● = green + middle beep, ▶ = blue + high beep.
// Pass: every colour is right (if red and green are swapped, the LED is RGB not GRB: tell us),
// every press is printed once (no repeats while holding), every beep is heard.

#include <Adafruit_NeoPixel.h>

const uint8_t PIN_BTN[3] = {33, 35, 37};
const char* BTN_NAME[3] = {"LEFT", "OK", "RIGHT"};
const uint32_t BTN_COLOR[3] = {0xFF0000, 0x00FF00, 0x0000FF};
const uint16_t BTN_TONE[3] = {440, 660, 880};
const uint8_t PIN_LED = 39, PIN_SPEAKER = 41;

Adafruit_NeoPixel led(1, PIN_LED, NEO_GRB + NEO_KHZ800);
bool lastState[3] = {false, false, false};
unsigned long lastChange[3] = {0, 0, 0};

void show(uint32_t rgb) { led.setPixelColor(0, rgb); led.show(); }

void setup() {
  Serial.begin(115200);
  Serial.println(F("\n=== mega_buttons_led_speaker ==="));
  for (uint8_t i = 0; i < 3; i++) pinMode(PIN_BTN[i], INPUT_PULLUP);
  led.begin();
  led.setBrightness(60);

  const uint32_t seq[4] = {0xFF0000, 0x00FF00, 0x0000FF, 0xFFFFFF};
  const char* seqName[4] = {"red", "green", "blue", "white"};
  for (uint8_t i = 0; i < 4; i++) { Serial.print(F("LED ")); Serial.println(seqName[i]); show(seq[i]); delay(500); }
  show(0);
  Serial.println(F("Speaker: 3 notes"));
  tone(PIN_SPEAKER, 523, 150); delay(200);
  tone(PIN_SPEAKER, 659, 150); delay(200);
  tone(PIN_SPEAKER, 784, 250); delay(300);
  Serial.println(F("Press the buttons..."));
}

void loop() {
  for (uint8_t i = 0; i < 3; i++) {
    bool pressed = digitalRead(PIN_BTN[i]) == LOW;
    if (pressed != lastState[i] && millis() - lastChange[i] > 30) {   // 30 ms debounce
      lastState[i] = pressed;
      lastChange[i] = millis();
      if (pressed) {
        Serial.print(F("pressed ")); Serial.println(BTN_NAME[i]);
        show(BTN_COLOR[i]);
        tone(PIN_SPEAKER, BTN_TONE[i], 120);
      } else {
        show(0);
      }
    }
  }
}
