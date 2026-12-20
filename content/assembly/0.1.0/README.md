# Assembly 0.1.0 · Breadboard robot

Build the iCodeJuniors robot on breadboards, on the ELEGOO chassis. It has three boards: an **Arduino Mega 2560** (the body: motors, sensors, buttons, light, sound), an **Arduino Uno with a 2.4" TFT shield** (the screen) and an **ELEGOO ESP32-S3 camera module** (the brain: WiFi, camera, programs). Each lesson adds parts and wires to the same robot, then runs a test sketch to prove they work.

## Lessons

| # | Lesson | Test sketch |
|---|---|---|
| 1 | Power: battery, switch, both 5 V converters | none: measure with a meter |
| 2 | Battery level | `mega_battery` |
| 3 | Buttons, light, speaker | `mega_buttons_led_speaker` |
| 4 | Servo | `mega_servo` |
| 5 | Sonar | `mega_sonar` |
| 6 | Line board | `mega_line` |
| 7 | Motion sensor (PIR) | `mega_pir` |
| 8 | Gyro | `mega_gyro` |
| 9 | Motors (wheels lifted) | `mega_motors` |
| 10 | Screen | `uno_tft` |
| 11 | Touch | `uno_touch` |
| 12 | SD card | `uno_sd` |
| 13 | Brain check | `esp_identity` |
| 14 | Camera | `esp_camera` |
| 15 | Brain ↔ body link | `link_brain_esp` + `link_brain_mega` |
| 16 | Body ↔ screen link | `link_screen_uno` + `link_screen_mega` |
| 17 | Final firmware: the robot is complete | `BodyFirmware`, `ScreenFirmware`, brain firmware |

The lessons open on the bench once they are built (assembly build steps 2–5).
