/**
 * MediAI Smart Pill Dispenser - ESP32 Firmware
 * 
 * Hardware Requirements:
 * - ESP32 Development Board
 * - SG90 Servo Motor (PWM Pin 13) - Controls lid rotation
 * - Active Buzzer (Pin 12) - Audible alarm
 * - RGB LED (Red: Pin 14, Green: Pin 27, Blue: Pin 26) - Visual cues
 * - Push Button (Pin 32) - Confirmation button
 * 
 * Libraries Required:
 * - ArduinoJson (by Benoit Blanchon)
 * - WebSocketsClient (by Markus Sattler)
 */

#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>

// WiFi Configuration
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// Server Configuration (WebSocket)
const char* ws_host = "192.168.1.100"; // Replace with your FastAPI backend IP
const int ws_port = 8000;
const char* ws_path = "/ws/device";

// GPIO Pin Definitions
#define SERVO_PIN      13
#define BUZZER_PIN     12
#define BUTTON_PIN     32
#define LED_RED_PIN    14
#define LED_GREEN_PIN  27
#define LED_BLUE_PIN   26

// Hardware Controllers
Servo compartmentServo;
WebSocketsClient webSocket;

// State Variables
bool isAlarmActive = false;
int activeCompartment = 0;
String activeMedication = "";
String activeScheduleId = "";
unsigned long lastDebounceTime = 0;
unsigned long debounceDelay = 50;
bool lastButtonState = HIGH;

void setLED(bool r, bool g, bool b) {
  digitalWrite(LED_RED_PIN, r ? HIGH : LOW);
  digitalWrite(LED_GREEN_PIN, g ? HIGH : LOW);
  digitalWrite(LED_BLUE_PIN, b ? HIGH : LOW);
}

void triggerDispense(int compartment, String medication, String scheduleId) {
  activeCompartment = compartment;
  activeMedication = medication;
  activeScheduleId = scheduleId;
  isAlarmActive = true;
  
  Serial.print("Dispensing compartment: ");
  Serial.println(compartment);
  
  // Rotate Servo to matching compartment angle (e.g. C1=45, C2=135, C3=225, C4=315)
  int angle = 0;
  if (compartment == 1) angle = 45;
  else if (compartment == 2) angle = 135;
  else if (compartment == 3) angle = 225;
  else if (compartment == 4) angle = 315;
  
  compartmentServo.write(angle);
  
  // Flash blue LED
  setLED(false, false, true);
}

void confirmPillTaken() {
  isAlarmActive = false;
  digitalWrite(BUZZER_PIN, LOW);
  
  Serial.println("Pill intake confirmed by button press.");
  
  // LED Green (Success)
  setLED(false, true, false);
  
  // Send websocket message back to server
  StaticJsonDocument<200> doc;
  doc["event"] = "pill_taken_ack";
  doc["compartment"] = activeCompartment;
  doc["medication"] = activeMedication;
  doc["schedule_id"] = activeScheduleId;
  
  String output;
  serializeJson(doc, output);
  webSocket.sendTXT(output);
  
  // Wait 3 seconds, then turn LED off and reset Servo
  delay(3000);
  setLED(false, false, false);
  compartmentServo.write(0);
  activeCompartment = 0;
}

void webSocketEvent(WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.println("[WSc] Disconnected!");
      isAlarmActive = false;
      digitalWrite(BUZZER_PIN, LOW);
      setLED(true, false, false); // Solid Red: Offline
      break;
      
    case WStype_CONNECTED:
      Serial.println("[WSc] Connected to MediAI WebSocket!");
      setLED(false, false, false); // Connection OK, LED off
      break;
      
    case WStype_TEXT:
      Serial.printf("[WSc] Received text: %s\n", payload);
      
      // Parse JSON payload
      StaticJsonDocument<515> doc;
      DeserializationError error = deserializeJson(doc, payload);
      if (error) {
        Serial.print("deserializeJson() failed: ");
        Serial.println(error.c_str());
        return;
      }
      
      const char* event = doc["event"];
      if (strcmp(event, "command_dispense") == 0) {
        int comp = doc["compartment"];
        const char* med = doc["medication"];
        const char* schId = doc["schedule_id"];
        triggerDispense(comp, String(med), String(schId));
      }
      break;
  }
}

void setup() {
  Serial.begin(115200);
  
  // GPIO pin configuration
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_RED_PIN, OUTPUT);
  pinMode(LED_GREEN_PIN, OUTPUT);
  pinMode(LED_BLUE_PIN, OUTPUT);
  
  digitalWrite(BUZZER_PIN, LOW);
  setLED(true, false, false); // Booting / connecting mode (Red)

  compartmentServo.attach(SERVO_PIN);
  compartmentServo.write(0); // Rest position

  // Connect to Wi-Fi
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi Connected!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());

  // Setup WebSocket connection
  webSocket.begin(ws_host, ws_port, ws_path);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000);
}

void loop() {
  webSocket.loop();
  
  // Handle alarm sound logic (Buzzer pulsing)
  if (isAlarmActive) {
    // Pulse buzzer every 800ms
    int pulse = (millis() / 400) % 2;
    digitalWrite(BUZZER_PIN, pulse ? HIGH : LOW);
    
    // Toggle LED flash Blue/Off
    if (pulse) {
      setLED(false, false, true);
    } else {
      setLED(false, false, false);
    }
  }

  // Poll physical button
  int reading = digitalRead(BUTTON_PIN);
  if (reading != lastButtonState) {
    lastDebounceTime = millis();
  }
  
  if ((millis() - lastDebounceTime) > debounceDelay) {
    // If state has changed
    if (reading == LOW && isAlarmActive) {
      confirmPillTaken();
    }
  }
  
  lastButtonState = reading;
  delay(10);
}
