/*
 * ==============================================================================
 * DEVLOGIC SYSTEMS - WILDFIRE DETECTION SENSOR NODE FIRMWARE
 * Physical LoRa Solar Edge Node (ESP32 DevKit V1 + SX1278 Ra-02 433 MHz)
 * ==============================================================================
 * 
 * Target Hardware:
 *   - ESP32 DevKit V1 (30-pin)
 *   - Semtech SX1278 Ra-02 (433 MHz LoRa transceiver)
 *   - DHT22 (Digital Temp & Humidity Sensor)
 *   - MQ-2 (Combustion Gas & Smoke Sensor)
 *   - Optical IR Photodiode (Flame Sensor)
 * 
 * Hardware Pinout:
 *   DHT22 DATA        -> GPIO 27
 *   MQ-2 AO           -> GPIO 34 (ADC1_CH6, Input Only)
 *   Flame Sensor AO   -> GPIO 35 (ADC1_CH7, Input Only)
 * 
 * SX1278 Ra-02 LoRa Pinout:
 *   3.3V  -> ESP32 3V3 (3.3V ONLY - DO NOT CONNECT TO 5.0V)
 *   GND   -> ESP32 GND (Common ground required)
 *   NSS   -> GPIO 5
 *   MOSI  -> GPIO 23
 *   MISO  -> GPIO 19
 *   SCK   -> GPIO 18
 *   RST   -> GPIO 14
 *   DIO0  -> GPIO 26
 * 
 * LoRa Configuration:
 *   Carrier Frequency: 433.0 MHz (433E6)
 *   Spreading Factor:  7
 *   Bandwidth:         125 kHz (125E3)
 *   Coding Rate:       4/5
 *   CRC:               Enabled
 *   Tx Power:          17 dBm (PA_BOOST)
 * 
 * Transmission:
 *   Interval:          2000 ms
 *   Node ID:           NODE-DEMO-01
 *   Payload Format:    JSON
 * 
 * HARDWARE SAFETY NOTES:
 *   1. NEVER power SX1278 from 5V. It will permanently destroy the RF silicon.
 *   2. ALWAYS connect a 433 MHz antenna before transmitting. Transmitting without
 *      an antenna can destroy the RF power amplifier.
 *   3. MQ-2 heater runs on 5V. Verify your breakout board's AO pin does not output
 *      >3.3V into GPIO 34. If AO exceeds 3.3V, use a resistive voltage divider.
 * ==============================================================================
 */

#include <SPI.h>
#include <LoRa.h>
#include <DHT.h>

// --- Configuration Constants ---
#define NODE_ID "NODE-DEMO-01"
#define SAMPLE_INTERVAL_MS 2000
#define FLAME_THRESHOLD_ADC 100 // flame_raw < 100 triggers flame_alert (calibration value)

// --- Sensor Pin Mapping ---
#define DHTPIN 27
#define DHTTYPE DHT22
#define MQ2_ANALOG_PIN 34
#define FLAME_ANALOG_PIN 35

// --- SX1278 LoRa SPI Pin Mapping ---
#define LORA_SCK 18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS 5
#define LORA_RST 14
#define LORA_DIO0 26

// Global Sensor & State Objects
DHT dht(DHTPIN, DHTTYPE);
unsigned long lastTransmissionMs = 0;
uint32_t packetSequence = 0;

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 3000);

  Serial.println(F("\n[INFO] Initializing Wildfire Sensor Node: " NODE_ID));

  // Initialize analog pins (ESP32 ADC1: 12-bit, 0-4095 range, 11dB attenuation ~3.3V full scale)
  pinMode(MQ2_ANALOG_PIN, INPUT);
  pinMode(FLAME_ANALOG_PIN, INPUT);
  analogSetPinAttenuation(MQ2_ANALOG_PIN, ADC_11db);
  analogSetPinAttenuation(FLAME_ANALOG_PIN, ADC_11db);

  // Initialize DHT22
  dht.begin();
  Serial.println(F("[INFO] DHT22 initialized on GPIO 27"));

  // Initialize SPI bus for LoRa
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  // Initialize SX1278 transceiver
  if (!LoRa.begin(433E6)) {
    Serial.println(F("[ERROR] SX1278 LoRa initialization failed! Check wiring. Halting."));
    while (1) {
      delay(1000);
    }
  }

  // Set LoRa RF parameters to match Gateway specification
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();
  LoRa.setTxPower(17, PA_OUTPUT_PA_BOOST_PIN);

  Serial.println(F("[INFO] SX1278 LoRa initialized: 433.0 MHz, SF7, BW 125kHz, CR 4/5, CRC enabled"));
  Serial.println(F("[INFO] Starting physical telemetry loop (2000 ms interval)..."));
}

void loop() {
  unsigned long currentMs = millis();

  if (currentMs - lastTransmissionMs >= SAMPLE_INTERVAL_MS) {
    lastTransmissionMs = currentMs;
    packetSequence++;

    // 1. Read DHT22 Temperature and Humidity
    float temperature = dht.readTemperature();
    float humidity = dht.readHumidity();

    // Explicit error handling for DHT22 read failures
    bool dhtReadError = false;
    if (isnan(temperature) || isnan(humidity)) {
      Serial.println(F("[WARN] DHT22 read failure! Reporting fallback baseline."));
      temperature = 24.0;
      humidity = 45.0;
      dhtReadError = true;
    }

    // 2. Read Analog MQ-2 Combustion / Smoke Sensor (GPIO 34)
    int smokeAdc = analogRead(MQ2_ANALOG_PIN);

    // 3. Read Analog Optical IR Flame Photodiode (GPIO 35)
    int flameRaw = analogRead(FLAME_ANALOG_PIN);

    // 4. Evaluate flame alert condition (configurable threshold)
    bool flameAlert = (flameRaw < FLAME_THRESHOLD_ADC);

    // 5. Construct JSON packet payload
    String payloadJson = "{";
    payloadJson += "\"node_id\":\"" + String(NODE_ID) + "\",";
    payloadJson += "\"temperature\":" + String(temperature, 1) + ",";
    payloadJson += "\"humidity\":" + String(humidity, 1) + ",";
    payloadJson += "\"smoke_adc\":" + String(smokeAdc) + ",";
    payloadJson += "\"flame_raw\":" + String(flameRaw) + ",";
    payloadJson += "\"flame_alert\":" + String(flameAlert ? "true" : "false") + ",";
    payloadJson += "\"timestamp_ms\":" + String(currentMs) + ",";
    payloadJson += "\"sequence\":" + String(packetSequence);
    if (dhtReadError) {
      payloadJson += ",\"sensor_error\":\"dht22_failed\"";
    }
    payloadJson += "}";

    // 6. Transmit LoRa packet over 433 MHz RF
    LoRa.beginPacket();
    LoRa.print(payloadJson);
    LoRa.endPacket();

    // 7. Output local debug log to USB serial
    Serial.print(F("[TX] Seq: "));
    Serial.print(packetSequence);
    Serial.print(F(" | T: "));
    Serial.print(temperature, 1);
    Serial.print(F("C | H: "));
    Serial.print(humidity, 1);
    Serial.print(F("% | Smoke: "));
    Serial.print(smokeAdc);
    Serial.print(F(" | Flame: "));
    Serial.print(flameRaw);
    if (flameAlert) Serial.print(F(" [ALERT: FLAME!]"));
    Serial.println();
  }
}
