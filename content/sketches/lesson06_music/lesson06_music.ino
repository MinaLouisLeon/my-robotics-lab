// Lesson 6 · Music box
const int BUZZER_PIN = 4;         // the buzzer's SIG wire goes to D4
const int BUTTON_PIN = 2;

// note frequencies in Hz
const int NOTE_C = 262, NOTE_D = 294, NOTE_E = 330, NOTE_F = 349, NOTE_G = 392, NOTE_A = 440;

// "Twinkle, Twinkle, Little Star": two arrays, one value per note
int melody[] = { NOTE_C, NOTE_C, NOTE_G, NOTE_G, NOTE_A, NOTE_A, NOTE_G,
                 NOTE_F, NOTE_F, NOTE_E, NOTE_E, NOTE_D, NOTE_D, NOTE_C };
int beats[]  = { 1, 1, 1, 1, 1, 1, 2,
                 1, 1, 1, 1, 1, 1, 2 };
const int NOTES = sizeof(melody) / sizeof(melody[0]);   // how many notes: 14
const int BEAT_MS = 300;

// play one note for a number of beats
void playNote(int frequency, int beatCount) {
  int ms = beatCount * BEAT_MS;
  tone(BUZZER_PIN, frequency, ms * 9 / 10);   // sound for 90 %: a tiny gap between notes
  delay(ms);
}

void playMelody() {
  for (int i = 0; i < NOTES; i++) {           // i = 0, 1, 2 … 13
    playNote(melody[i], beats[i]);
  }
}

void setup() {
  pinMode(BUTTON_PIN, INPUT);
  playMelody();
}

void loop() {
  if (digitalRead(BUTTON_PIN) == HIGH) {      // press the button to play it again
    playMelody();
  }
}
