// iCodeJuniors v0.1.0 test: 4 TT motors on 2 × MX1508.
// Board: Arduino Mega 2560 · Serial Monitor 115200, line ending "Newline".
// LIFT THE WHEELS OFF THE TABLE before switching the battery on.
//
// Commands:  1..4 = pick motor   f = forward 1 s   b = backward 1 s
//            a = all motors: forward, backward, spin left, spin right   s = stop
// Pass: each motor turns the right way (forward = robot would move forward). If one turns the
// wrong way, swap that motor's two wires on its MX1508 output.

const uint8_t PWM_PIN[4] = {4, 6, 8, 12};     // M1 front-left, M2 rear-left, M3 front-right, M4 rear-right
const uint8_t DIR_PIN[4] = {22, 24, 26, 28};
const char* NAME[4] = {"M1 front-left", "M2 rear-left", "M3 front-right", "M4 rear-right"};
const uint8_t PIN_BATTERY = A15;
const uint16_t MOTOR_MAX_MV = 6000;           // TT motors are 3-6 V motors
const uint8_t TEST_POWER = 70;                // % of the 6 V limit

uint8_t selected = 0;
uint8_t maxPwm = 0;

uint16_t batteryMv() {
  uint32_t sum = 0;
  for (uint8_t i = 0; i < 16; i++) sum += analogRead(PIN_BATTERY);
  return (uint16_t)((sum / 16.0) * 5000.0 / 1023.0 * 14700.0 / 4700.0);
}

// speed -100..100 (%). MX1508: forward = DIR low + PWM; reverse = DIR high + inverted PWM.
void motor(uint8_t m, int8_t speed) {
  uint8_t pwm = (uint8_t)((uint32_t)abs(speed) * maxPwm / 100);
  if (speed >= 0) { digitalWrite(DIR_PIN[m], LOW);  analogWrite(PWM_PIN[m], pwm); }
  else            { digitalWrite(DIR_PIN[m], HIGH); analogWrite(PWM_PIN[m], 255 - pwm); }
}

void stopAll() {
  for (uint8_t m = 0; m < 4; m++) { digitalWrite(DIR_PIN[m], LOW); analogWrite(PWM_PIN[m], 0); }
}

bool updateLimit() {
  uint16_t mv = batteryMv();
  Serial.print(F("Battery ")); Serial.print(mv / 1000.0, 2); Serial.print(F(" V -> "));
  if (mv < 5000) { Serial.println(F("too low or switched off. Motors stay off.")); maxPwm = 0; return false; }
  maxPwm = (uint8_t)min(255UL, 255UL * MOTOR_MAX_MV / mv);
  Serial.print(F("max PWM ")); Serial.println(maxPwm);
  return true;
}

void runFor(uint16_t ms) { delay(ms); stopAll(); delay(300); }

void setup() {
  Serial.begin(115200);
  for (uint8_t m = 0; m < 4; m++) { pinMode(DIR_PIN[m], OUTPUT); pinMode(PWM_PIN[m], OUTPUT); }
  stopAll();
  Serial.println(F("\n=== mega_motors ==="));
  Serial.println(F("Lift the wheels! Commands: 1-4 pick motor, f fwd, b back, a all, s stop"));
  updateLimit();
}

void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c >= '1' && c <= '4') { selected = c - '1'; Serial.print(F("Selected ")); Serial.println(NAME[selected]); return; }
  if (c == 's') { stopAll(); Serial.println(F("Stop")); return; }
  if (c != 'f' && c != 'b' && c != 'a') return;
  if (!updateLimit()) return;

  if (c == 'f' || c == 'b') {
    Serial.print(NAME[selected]); Serial.println(c == 'f' ? F(" forward") : F(" backward"));
    motor(selected, c == 'f' ? TEST_POWER : -TEST_POWER);
    runFor(1000);
  } else {
    Serial.println(F("All forward"));  for (uint8_t m = 0; m < 4; m++) motor(m,  TEST_POWER); runFor(1000);
    Serial.println(F("All backward")); for (uint8_t m = 0; m < 4; m++) motor(m, -TEST_POWER); runFor(1000);
    Serial.println(F("Spin left"));    motor(0, -TEST_POWER); motor(1, -TEST_POWER); motor(2, TEST_POWER); motor(3, TEST_POWER); runFor(1000);
    Serial.println(F("Spin right"));   motor(0, TEST_POWER); motor(1, TEST_POWER); motor(2, -TEST_POWER); motor(3, -TEST_POWER); runFor(1000);
  }
  Serial.println(F("Done"));
}
