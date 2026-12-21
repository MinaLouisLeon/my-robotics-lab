// iCodeJuniors v0.1.0 test: GY-521 (MPU-6050) on I2C (SDA D20, SCL D21), address 0x68.
// Board: Arduino Mega 2560 · Serial Monitor 115200. No extra library (plain Wire).
// Keep the robot still for 2 s at start (gyro zero), then turn it by hand.
// Pass: WHO_AM_I is printed (0x68 genuine; clones may say 0x70 / 0x72 / 0x98: fine if data moves),
// accel Z ~ +1.00 g lying flat, yaw ~ +90 after a 90° turn to the right.

#include <Wire.h>

const uint8_t MPU = 0x68;
float gyroZeroZ = 0, yaw = 0;
unsigned long lastUs;

void writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU); Wire.write(reg); Wire.write(val); Wire.endTransmission();
}

bool readRegs(uint8_t reg, uint8_t* buf, uint8_t n) {
  Wire.beginTransmission(MPU); Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU, n) != n) return false;
  for (uint8_t i = 0; i < n; i++) buf[i] = Wire.read();
  return true;
}

int16_t be16(const uint8_t* p) { return (int16_t)((p[0] << 8) | p[1]); }

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setWireTimeout(3000, true);
  Serial.println(F("\n=== mega_gyro ==="));

  uint8_t who = 0;
  if (!readRegs(0x75, &who, 1)) {
    Serial.println(F("FAIL: no answer at 0x68. Check VCC/GND, SDA D20, SCL D21, AD0 -> GND."));
    while (true) {}
  }
  Serial.print(F("WHO_AM_I = 0x")); Serial.println(who, HEX);

  writeReg(0x6B, 0x01);   // wake up, clock = gyro X
  writeReg(0x1A, 0x03);   // low-pass ~44 Hz
  writeReg(0x1B, 0x00);   // gyro ±250 °/s  (131 LSB per °/s)
  writeReg(0x1C, 0x00);   // accel ±2 g     (16384 LSB per g)
  delay(100);

  Serial.println(F("Keep still: measuring gyro zero..."));
  long sum = 0; uint8_t b[2];
  for (int i = 0; i < 200; i++) { readRegs(0x47, b, 2); sum += be16(b); delay(5); }
  gyroZeroZ = sum / 200.0;
  Serial.print(F("gyro Z zero = ")); Serial.println(gyroZeroZ);
  lastUs = micros();
}

void loop() {
  uint8_t b[14];
  if (!readRegs(0x3B, b, 14)) { Serial.println(F("read error")); delay(500); return; }
  float ax = be16(b) / 16384.0, ay = be16(b + 2) / 16384.0, az = be16(b + 4) / 16384.0;
  float tempC = be16(b + 6) / 340.0 + 36.53;
  float gz = (be16(b + 12) - gyroZeroZ) / 131.0;

  unsigned long now = micros();
  yaw -= gz * (now - lastUs) / 1e6;    // turning right = positive yaw (Z axis points up)
  lastUs = now;

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint >= 250) {
    lastPrint = millis();
    Serial.print(F("accel g  x:")); Serial.print(ax, 2);
    Serial.print(F(" y:")); Serial.print(ay, 2);
    Serial.print(F(" z:")); Serial.print(az, 2);
    Serial.print(F("   yaw:")); Serial.print(yaw, 1);
    Serial.print(F("   temp:")); Serial.print(tempC, 1); Serial.println(F(" C"));
  }
  delay(5);
}
