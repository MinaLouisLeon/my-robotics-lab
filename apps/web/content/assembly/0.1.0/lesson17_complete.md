# Lesson 17 · Final firmware: the robot is complete 🎉

## 🎯 Goal
Put the robot's real programs on its three boards, prepare the screen's card, and switch it on for the first time as one robot.

## 🧰 Parts
Nothing new: every part is on the bench. Look at it: this is the whole 0.1.0 robot.

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Firmware** | The program a board keeps for good. The test sketches proved each part; the firmware makes them work together. |
| **Three programs** | `BodyFirmware` on the Mega (motors, sensors), `ScreenFirmware` on the Uno (the screen), and the **brain firmware** on the ESP32-S3 (WiFi, programs, camera). |
| **Updates by itself** | After the first time, the brain updates the screen's firmware on its own when the versions differ (that is what the D40 reset wire is for). |

## 🧩 Step by step
1. **Body:** Arduino IDE, *File → Examples → iCodeJuniors → BodyFirmware*, board **Arduino Mega 2560**, upload.
2. **Screen:** upload `ScreenFirmware` to the Uno by its own USB (unplug the D0 wire first, then plug it back).
3. **Brain:** upload `firmware/iCodeJuniorsBrain` to the ESP32-S3, with the board settings of lesson 13 (and the libraries WebSockets 2.7.2 and ArduinoJson 7.4.3, see its README). The first start formats the program store: a few seconds.
4. **Card:** FAT32 card in the PC → app → **SD card** tab → **Prepare SD card** (or `python tools/prepare_card.py E:`), then put it in the screen.
5. **Install the app** on the PC (iCodeJuniorsV1 0.1.0).

## ▶ Try it
The bench doesn't run the final firmware: this lesson happens on the real robot.

Turn the power switch on. **Pass:** the screen shows the start, then the top bar (name, WiFi, body, battery %) and the eyes. If the screen's firmware is older, it shows "Updating the screen" for about 30 s first. Then go on with the robot checks in `end-to-end.md` §3: WiFi, the app, programs, motors and sensors.

## 🔍 If it fails
- **No screen:** run lesson 16 again (`link_screen_*`).
- **The app says the body is not connected:** run lesson 15 again (`link_brain_*`), and check the Mega runs `BodyFirmware`.
- **The screen is stuck on "Updating the screen":** upload `ScreenFirmware` by USB once.

## 🌟 What you learned
- Test each part alone first, then put them together.
- Three boards, three programs, one robot.
