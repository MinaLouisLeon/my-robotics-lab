// Lesson 10 · A tiny screen
#include <Wire.h>                 // I²C: the two-wire bus on A4 (SDA) and A5 (SCL)
#include <Adafruit_GFX.h>         // drawing: text, lines, rectangles
#include <Adafruit_SSD1306.h>     // the screen's own chip

const int TRIG_PIN = 7, ECHO_PIN = 8;
Adafruit_SSD1306 screen(128, 64, &Wire, -1);   // 128 × 64 pixels, on I²C, no reset pin

// distance in cm; 0 means "no echo" (nothing in range)
int distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);
  return us / 58;
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  Serial.begin(9600);

  if (!screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {   // 0x3C: the screen's I²C address
    Serial.println(F("Screen not found: check SDA -> A4 and SCL -> A5"));
    while (true) { }                                  // stop here
  }
  screen.setTextColor(SSD1306_WHITE);
}

void loop() {
  int cm = distanceCm();

  screen.clearDisplay();          // clear the picture in the Uno's memory
  screen.setTextSize(1);
  screen.setCursor(0, 0);
  screen.print(F("Distance"));

  screen.setTextSize(3);          // 3 × bigger letters
  screen.setCursor(0, 20);
  screen.print(cm);
  screen.print(F(" cm"));

  int bar = map(constrain(cm, 0, 100), 0, 100, 0, 128);
  screen.fillRect(0, 56, bar, 8, SSD1306_WHITE);   // a bar along the bottom: longer = further

  screen.display();               // send the finished picture to the screen
  delay(100);
}
