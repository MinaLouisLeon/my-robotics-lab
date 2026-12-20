// Lesson 8 · Move a servo
#include <Servo.h>                // the Servo library comes with the Arduino software

const int SERVO_PIN = 10;         // the servo's orange signal wire goes to D10
const int KNOB_PIN = A0;

Servo arm;                        // an object: everything about our servo lives in "arm"

void setup() {
  arm.attach(SERVO_PIN);          // arm, your signal is on D10
  Serial.begin(9600);

  arm.write(0);                   // wave hello: 0° → 180° → 90°
  delay(500);
  arm.write(180);
  delay(500);
  arm.write(90);
  delay(500);
}

void loop() {
  int raw = analogRead(KNOB_PIN);
  int angle = map(raw, 0, 1023, 0, 180);   // knob 0 … 1023 → angle 0 … 180°
  arm.write(angle);
  Serial.println(angle);
  delay(15);                      // give the servo time to get there
}
