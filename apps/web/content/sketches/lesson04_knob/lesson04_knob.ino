// Lesson 4 · Turn the knob
const int KNOB_PIN = A0;          // the potentiometer's OUT wire goes to A0

void setup() {
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(KNOB_PIN);              // 0 … 1023
  float volts = raw * 5.0 / 1023.0;            // 0.00 … 5.00 V
  int percent = map(raw, 0, 1023, 0, 100);     // 0 … 100 %

  Serial.print("raw=");
  Serial.print(raw);
  Serial.print(" volts=");
  Serial.print(volts);
  Serial.print(" percent=");
  Serial.println(percent);

  delay(200);
}
