// Lesson 2 · Talk to the computer
int count = 0;          // whole numbers (-32768 … 32767 on the Uno)
long total = 0;         // big whole numbers
float half = 0.0;       // numbers with a decimal point
bool isEven = false;    // true or false

void setup() {
  Serial.begin(9600);   // open the Serial Monitor at 9600 baud
  Serial.println("Hello from the Uno!");
}

void loop() {
  count = count + 1;
  total = total + count;
  half = count / 2.0;             // 2.0 keeps the decimals; count / 2 would drop them
  isEven = (count % 2 == 0);      // % is the remainder after dividing

  Serial.print("count=");
  Serial.print(count);
  Serial.print(" total=");
  Serial.print(total);
  Serial.print(" half=");
  Serial.print(half);
  Serial.print(" even=");
  Serial.println(isEven);         // println = print, then start a new line

  delay(1000);
}
