// Lesson 5 · Dimmer and colours
const int RED_PIN = 5;            // R → D5 (a ~ PWM pin)
const int GREEN_PIN = 6;          // G → D6 (a ~ PWM pin)
const int BLUE_PIN = 3;           // B → D3 (a ~ PWM pin)
const int KNOB_PIN = A0;

// our first own function: set all three colours at once (0 = off … 255 = full)
void setColour(int red, int green, int blue) {
  analogWrite(RED_PIN, red);
  analogWrite(GREEN_PIN, green);
  analogWrite(BLUE_PIN, blue);
}

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);

  setColour(255, 0, 0);           // red
  delay(500);
  setColour(0, 255, 0);           // green
  delay(500);
  setColour(0, 0, 255);           // blue
  delay(500);
  setColour(255, 255, 255);       // all three together: white
  delay(500);
}

void loop() {
  int raw = analogRead(KNOB_PIN);                // 0 … 1023
  int amount = map(raw, 0, 1023, 0, 255);        // 0 … 255
  setColour(amount, 0, 255 - amount);            // knob left: blue, knob right: red
}
