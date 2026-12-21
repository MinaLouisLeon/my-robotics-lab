// iCodeJuniors v0.1.0 test: OV3660 camera on the ELEGOO ESP32-S3 module.
// Board settings: as esp_identity (ESP32S3 Dev Module, CDC on boot, 8MB, 8M with spiffs, OPI PSRAM).
// Serial Monitor 115200. Unplug the 4-wire cable first; USB-C powers the module.
//
// 1. Starts the camera with the ESP32-S3-EYE pins (wiring.md 4.10a) and prints the sensor ID.
// 2. Takes 5 pictures and prints their sizes.
// 3. Opens a test WiFi network "iCJ-cam-test" (password "icodejuniors"). Join it with a phone or PC and
//    open http://192.168.4.1 : the page shows a new picture every second.
// Pass: sensor PID 0x3660, 5 pictures of a few KB each, a clear picture in the browser
// (upside-down or mirrored still counts as PASS: the flip is a setting, step 4).
// (This WiFi network is only for this test; the real robot WiFi comes in step 4.)

#include "esp_camera.h"
#include <WiFi.h>
#include <WebServer.h>

// ELEGOO ESP32-S3 module = ESP32-S3-EYE camera wiring
#define PWDN_GPIO_NUM  -1
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM  15
#define SIOD_GPIO_NUM  4
#define SIOC_GPIO_NUM  5
#define Y2_GPIO_NUM 11
#define Y3_GPIO_NUM 9
#define Y4_GPIO_NUM 8
#define Y5_GPIO_NUM 10
#define Y6_GPIO_NUM 12
#define Y7_GPIO_NUM 18
#define Y8_GPIO_NUM 17
#define Y9_GPIO_NUM 16
#define VSYNC_GPIO_NUM 6
#define HREF_GPIO_NUM  7
#define PCLK_GPIO_NUM  13

WebServer server(80);
bool cameraOk = false;

bool startCamera() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0;
  c.ledc_timer = LEDC_TIMER_0;
  c.pin_d0 = Y2_GPIO_NUM; c.pin_d1 = Y3_GPIO_NUM; c.pin_d2 = Y4_GPIO_NUM; c.pin_d3 = Y5_GPIO_NUM;
  c.pin_d4 = Y6_GPIO_NUM; c.pin_d5 = Y7_GPIO_NUM; c.pin_d6 = Y8_GPIO_NUM; c.pin_d7 = Y9_GPIO_NUM;
  c.pin_xclk = XCLK_GPIO_NUM; c.pin_pclk = PCLK_GPIO_NUM;
  c.pin_vsync = VSYNC_GPIO_NUM; c.pin_href = HREF_GPIO_NUM;
  c.pin_sccb_sda = SIOD_GPIO_NUM; c.pin_sccb_scl = SIOC_GPIO_NUM;
  c.pin_pwdn = PWDN_GPIO_NUM; c.pin_reset = RESET_GPIO_NUM;
  c.xclk_freq_hz = 20000000;
  c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size = FRAMESIZE_VGA;
  c.jpeg_quality = 12;
  c.fb_count = psramFound() ? 2 : 1;
  c.fb_location = psramFound() ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  c.grab_mode = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&c);
  if (err != ESP_OK) {
    Serial.printf("FAIL: camera init error 0x%x (pins or camera cable)\n", err);
    return false;
  }
  sensor_t* s = esp_camera_sensor_get();
  Serial.printf("Sensor PID: 0x%04X  %s\n", s->id.PID, s->id.PID == 0x3660 ? "(OV3660, as expected)" : "(CHECK: not OV3660)");
  if (s->id.PID == 0x3660) { s->set_brightness(s, 1); s->set_saturation(s, -2); }
  return true;
}

void handleRoot() {
  server.send(200, "text/html",
    "<!doctype html><html><body style='margin:0;background:#111;color:#eee;font-family:sans-serif;text-align:center'>"
    "<h3>iCodeJuniors camera test</h3><img id=i style='max-width:100%'>"
    "<script>function n(){document.getElementById('i').src='/jpg?'+Date.now()}"
    "document.getElementById('i').onload=()=>setTimeout(n,1000);n()</script></body></html>");
}

void handleJpg() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { server.send(500, "text/plain", "capture failed"); return; }
  server.sendHeader("Cache-Control", "no-store");
  server.setContentLength(fb->len);
  server.send(200, "image/jpeg", "");
  server.client().write(fb->buf, fb->len);
  esp_camera_fb_return(fb);
}

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 3000) {}
  delay(200);
  Serial.println("\n=== esp_camera ===");
  Serial.printf("PSRAM: %s\n", psramFound() ? "found" : "NOT found (camera limited to 1 small buffer)");

  cameraOk = startCamera();
  if (cameraOk) {
    for (int i = 1; i <= 5; i++) {
      camera_fb_t* fb = esp_camera_fb_get();
      if (fb) { Serial.printf("picture %d: %ux%u, %u bytes\n", i, fb->width, fb->height, fb->len); esp_camera_fb_return(fb); }
      else Serial.printf("picture %d: FAILED\n", i);
      delay(200);
    }
  }

  WiFi.softAP("iCJ-cam-test", "icodejuniors");
  Serial.printf("WiFi \"iCJ-cam-test\" ready: open http://%s\n", WiFi.softAPIP().toString().c_str());
  server.on("/", handleRoot);
  server.on("/jpg", handleJpg);
  server.begin();
}

void loop() {
  server.handleClient();
  delay(2);
}
