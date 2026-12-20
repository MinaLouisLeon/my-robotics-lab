# Lesson 14 · Camera 📷

## 🎯 Goal
Start the brain's **OV3660 camera**, take pictures, and see them on a phone over the module's own WiFi.

## 🧰 Parts
Nothing new: the camera is on the module. Keep USB-C in and the 4-wire cable unplugged.

## 💡 New ideas
| Idea | What it means |
|---|---|
| **Camera pins** | The camera is joined to 15 of the chip's pins inside the module. The sketch must name them right (the ESP32-S3-EYE wiring), or the camera never answers. |
| **Sensor ID** | Like the screen, the camera says its name: `0x3660` is the OV3660. |
| **JPEG** | Pictures come out already squeezed: a 640 × 480 picture is only about 15–20 KB. |
| **Access point** | The module makes its own WiFi network, `iCJ-cam-test`. A phone joins it and opens the module's web page. |

## 🧩 Step by step
<!-- sketch:esp_camera -->

## ▶ Try it
Press **Run** and open the **ESP32-S3** Serial Monitor: `Sensor PID: 0x3660`, five pictures with their sizes, then the WiFi line. Click **Ribbon in** next to *ESP32 camera* to pull the camera's ribbon out (it changes to *Ribbon out*), then **Stop** and **Run** again: the camera init fails.

**Pass (real robot):** PID 0x3660, five pictures of a few KB each, and a clear picture in the browser: join the WiFi `iCJ-cam-test` (password `icodejuniors`) with a phone or PC and open **http://192.168.4.1**. Upside down or mirrored still passes: the flip is a setting.

## 🔍 If it fails
- **It says camera init error:** the camera ribbon is loose, or the pins in the sketch don't match this module. Send us the error code.
- **No WiFi network:** wait 10 s after the upload, then look again. The network exists only while this test runs.
- **The page shows no picture:** reload it once; only one phone or PC at a time.

## 🌟 What you learned
- A camera is a sensor that answers with pictures.
- The robot can make its own WiFi: no router needed.
