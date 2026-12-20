// Lesson 7 · Measure distance
const int TRIG_PIN = 7;           // HC-SR04 TRIG → D7
const int ECHO_PIN = 8;           // HC-SR04 ECHO → D8
const int RED_PIN = 5, GREEN_PIN = 6, BLUE_PIN = 3;

void setColour(int red, int green, int blue) {
  analogWrite(RED_PIN, red);
  analogWrite(GREEN_PIN, green);
  analogWrite(BLUE_PIN, blue);
}

// distance in cm; 0 means "no echo" (nothing in range)
int distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);   // a 10 µs pulse starts one measurement
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);   // echo time in µs; give up after 30 ms
  return us / 58;                 // sound goes there and back: about 58 µs per cm
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int cm = distanceCm();
  Serial.print(cm);
  Serial.println(" cm");

  if (cm == 0 || cm > 50) {
    setColour(0, 255, 0);         // nothing close: green
  } else if (cm > 20) {
    setColour(255, 120, 0);       // getting close: orange
  } else {
    setColour(255, 0, 0);         // too close: red
  }
  delay(100);
}
