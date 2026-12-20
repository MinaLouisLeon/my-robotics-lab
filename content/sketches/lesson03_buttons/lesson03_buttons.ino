// Lesson 3 · Buttons and decisions
const int BUTTON_PIN = 2;        // the button module's OUT wire goes to D2
const int LED_PIN = 13;

bool ledOn = false;              // what the LED is doing now
int lastButton = LOW;            // what the button was doing last time

void setup() {
  pinMode(BUTTON_PIN, INPUT);    // the module gives HIGH when pressed, LOW when not
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int button = digitalRead(BUTTON_PIN);

  // only when the button has JUST been pressed: now HIGH, last time LOW
  if (button == HIGH && lastButton == LOW) {
    ledOn = !ledOn;              // ! flips true <-> false
    if (ledOn) {
      digitalWrite(LED_PIN, HIGH);
      Serial.println("LED on");
    } else {
      digitalWrite(LED_PIN, LOW);
      Serial.println("LED off");
    }
  }

  if (button != lastButton) {
    delay(50);                   // pressed or released: let the contacts stop bouncing
  }
  lastButton = button;
}
