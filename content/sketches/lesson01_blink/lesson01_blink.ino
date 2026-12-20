// Lesson 1 · Blink
const int LED_PIN = 13;          // the LED module's SIG wire goes to D13

// setup() runs once, when the Uno starts
void setup() {
  pinMode(LED_PIN, OUTPUT);      // D13 is an output: the Uno drives it
}

// loop() runs again and again, forever
void loop() {
  digitalWrite(LED_PIN, HIGH);   // 5 V on D13: the LED lights up
  delay(500);                    // wait 500 milliseconds
  digitalWrite(LED_PIN, LOW);    // 0 V on D13: the LED goes dark
  delay(500);
}
