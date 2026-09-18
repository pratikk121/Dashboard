export const PYTHON_BRIDGE_SCRIPT = `#!/usr/bin/env python3
"""
Wildfire IoT Local Bridge Script
--------------------------------
Reads authenticated LoRa telemetry packets from the ESP32 Base Station Gateway
over USB UART serial and dispatches HTTP POST requests to the Next.js Cloud Platform.

Dependencies:
    pip install pyserial requests
Usage:
    python bridge.py --port /dev/ttyUSB0 --baud 115200 --url http://localhost:3000/api/telemetry
"""

import sys
import time
import argparse
import logging
import serial
import requests

logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] [%(levelname)s] %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)

def parse_lora_line(raw_line: str):
    """
    Parses either:
    1) Raw CSV format from transmitter: "NODE_ID,temp,hum,smokeADC,flameDetected"
       Example: "1,28.4,45.2,1390,0"
    2) JSON format output by USB Base Station Gateway:
       Example: {"node_id": 1, "temp": 28.4, "humidity": 45.2, "smoke_adc": 1390, "flame": 0, "rssi": -74, "snr": 8.5}
    """
    cleaned = raw_line.strip()
    if not cleaned:
        return None

    # Check if receiver outputs JSON
    if cleaned.startswith('{') and cleaned.endswith('}'):
        import json
        try:
            data = json.loads(cleaned)
            return {
                "nodeId": data.get("node_id") or data.get("nodeId", 1),
                "temperature": float(data.get("temp") or data.get("temperature", 0.0)),
                "humidity": float(data.get("hum") or data.get("humidity", 0.0)),
                "smokeAdc": int(data.get("smoke") or data.get("smoke_adc", 1380)),
                "flameDetected": bool(data.get("flame") or data.get("flame_detected", False)),
                "rssi": float(data.get("rssi", -75.0)),
                "snr": float(data.get("snr", 8.0)),
                "rawPayload": cleaned,
                "gatewayId": "GW-DESK-01"
            }
        except Exception as e:
            logging.warning(f"Failed to parse JSON packet: {e}")

    # Fallback to direct raw CSV LoRa string: "NODE_ID,temp,hum,smokeADC,flameDetected"
    parts = cleaned.split(',')
    if len(parts) >= 5:
        try:
            return {
                "nodeId": int(parts[0]),
                "temperature": float(parts[1]),
                "humidity": float(parts[2]),
                "smokeAdc": int(parts[3]),
                "flameDetected": int(parts[4]) == 1,
                "rawPayload": cleaned,
                "gatewayId": "GW-DESK-01"
            }
        except ValueError as err:
            logging.warning(f"Malformed CSV string '{cleaned}': {err}")

    return None

def main():
    parser = argparse.ArgumentParser(description="Wildfire IoT Local USB Hardware Bridge")
    parser.add_argument("--port", default="/dev/ttyUSB0", help="Serial port (e.g. /dev/ttyUSB0 or COM3)")
    parser.add_argument("--baud", type=int, default=115200, help="Serial baud rate (default 115200)")
    parser.add_argument("--url", default="http://localhost:3000/api/telemetry", help="Target API Ingestion Endpoint")
    parser.add_argument("--api-key", default="replace_with_secure_gateway_token_here", help="Gateway Authentication Token")
    args = parser.parse_args()

    logging.info(f"Starting Wildfire Local Hardware Bridge on {args.port} @ {args.baud} baud")
    logging.info(f"Target Cloud Ingestion Endpoint: {args.url}")

    while True:
        try:
            with serial.Serial(args.port, args.baud, timeout=2.0) as ser:
                logging.info(f"Connected to Base Station Gateway on {args.port}")
                while True:
                    line = ser.readline().decode('utf-8', errors='replace').strip()
                    if not line:
                        continue

                    logging.info(f"UART RX << {line}")
                    payload = parse_lora_line(line)
                    if not payload:
                        continue

                    # Transmit to Next.js Cloud API
                    try:
                        headers = {
                            "Content-Type": "application/json",
                            "Authorization": f"Bearer {args.api_key}"
                        }
                        resp = requests.post(args.url, json=payload, headers=headers, timeout=5.0)
                        if resp.status_code == 200:
                            data = resp.json()
                            alerts = data.get("alertsTriggered", [])
                            if alerts:
                                logging.warning(f"*** ALERT TRIGGERED: {alerts} ***")
                            else:
                                logging.info(f"Cloud ACK: Packet #{data.get('reading', {}).get('packetSequence', 0)} ingested successfully")
                        else:
                            logging.error(f"Cloud Ingestion Failed [HTTP {resp.status_code}]: {resp.text}")
                    except requests.exceptions.RequestException as req_err:
                        logging.error(f"Network error delivering packet to cloud: {req_err}")

        except serial.SerialException as ser_err:
            logging.error(f"Serial port disconnected or unavailable: {ser_err}. Retrying in 5 seconds...")
            time.sleep(5.0)
        except KeyboardInterrupt:
            logging.info("Bridge stopped by operator.")
            sys.exit(0)

if __name__ == "__main__":
    main()
`;

export const RECEIVER_GATEWAY_INO = `/*
 * ==============================================================================
 * DEVLOGIC SYSTEMS - WILDFIRE DETECTION BASE STATION GATEWAY FIRMWARE
 * Physical LoRa Receiver (ESP32 DevKit V1 + SX1278 Ra-02 433 MHz)
 * ==============================================================================
 * 
 * Pins:
 *   SCK  -> GPIO 18
 *   MISO -> GPIO 19
 *   MOSI -> GPIO 23
 *   NSS  -> GPIO 5
 *   RST  -> GPIO 14
 *   DIO0 -> GPIO 26
 * 
 * Ingests 433 MHz LoRa packets from edge nodes and forwards to USB Serial (115200 baud)
 * with framing prefix: GATEWAY_PACKET:<json>
 */

#include <SPI.h>
#include <LoRa.h>

#define GATEWAY_ID "GW-DEMO-01"

#define LORA_SCK 18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS 5
#define LORA_RST 14
#define LORA_DIO0 26

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 3000);

  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  if (!LoRa.begin(433E6)) {
    Serial.println(F("[ERROR] SX1278 init failed!"));
    while (1);
  }

  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();

  Serial.println(F("[INFO] GATEWAY_READY: GW-DEMO-01 (433MHz, SF7, BW 125kHz, CRC on)"));
}

void loop() {
  int packetSize = LoRa.parsePacket();
  if (packetSize > 0) {
    unsigned long gatewayReceivedMs = millis();
    int rssi = LoRa.packetRssi();
    float snr = LoRa.packetSnr();

    String rawPayload = "";
    while (LoRa.available()) {
      rawPayload += (char)LoRa.read();
    }
    rawPayload.trim();

    if (rawPayload.startsWith("{") && rawPayload.endsWith("}")) {
      Serial.print(F("GATEWAY_PACKET:{\\"gateway_id\\":\\""));
      Serial.print(GATEWAY_ID);
      Serial.print(F("\\",\\"gateway_received_ms\\":"));
      Serial.print(gatewayReceivedMs);
      Serial.print(F(",\\"rssi\\":"));
      Serial.print(rssi);
      Serial.print(F(",\\"snr\\":"));
      Serial.print(snr, 1);
      Serial.print(F(",\\"payload\\":"));
      Serial.print(rawPayload);
      Serial.println(F("}"));
    }
  }
}
`;

export const TRANSMITTER_NODE_INO = `/*
 * ==============================================================================
 * DEVLOGIC SYSTEMS - WILDFIRE DETECTION SENSOR NODE FIRMWARE
 * Physical LoRa Solar Edge Node (ESP32 DevKit V1 + SX1278 Ra-02 433 MHz)
 * ==============================================================================
 * 
 * Sensor Pins:
 *   DHT22 DATA      -> GPIO 27
 *   MQ-2 AO         -> GPIO 34 (ADC1_CH6)
 *   Flame Sensor AO -> GPIO 35 (ADC1_CH7)
 * 
 * LoRa Pins:
 *   NSS  -> GPIO 5
 *   MOSI -> GPIO 23
 *   MISO -> GPIO 19
 *   SCK  -> GPIO 18
 *   RST  -> GPIO 14
 *   DIO0 -> GPIO 26
 */

#include <SPI.h>
#include <LoRa.h>
#include <DHT.h>

#define NODE_ID "NODE-DEMO-01"
#define SAMPLE_INTERVAL_MS 2000
#define FLAME_THRESHOLD_ADC 100

#define DHTPIN 27
#define DHTTYPE DHT22
#define MQ2_ANALOG_PIN 34
#define FLAME_ANALOG_PIN 35

#define LORA_SCK 18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS 5
#define LORA_RST 14
#define LORA_DIO0 26

DHT dht(DHTPIN, DHTTYPE);
unsigned long lastTransmissionMs = 0;
uint32_t packetSequence = 0;

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(MQ2_ANALOG_PIN, INPUT);
  pinMode(FLAME_ANALOG_PIN, INPUT);
  analogSetPinAttenuation(MQ2_ANALOG_PIN, ADC_11db);
  analogSetPinAttenuation(FLAME_ANALOG_PIN, ADC_11db);

  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
  LoRa.begin(433E6);
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();
  LoRa.setTxPower(17, PA_OUTPUT_PA_BOOST_PIN);
}

void loop() {
  unsigned long currentMs = millis();
  if (currentMs - lastTransmissionMs >= SAMPLE_INTERVAL_MS) {
    lastTransmissionMs = currentMs;
    packetSequence++;

    float temperature = dht.readTemperature();
    float humidity = dht.readHumidity();
    int smokeAdc = analogRead(MQ2_ANALOG_PIN);
    int flameRaw = analogRead(FLAME_ANALOG_PIN);
    bool flameAlert = (flameRaw < FLAME_THRESHOLD_ADC);

    if (isnan(temperature)) temperature = 24.0;
    if (isnan(humidity)) humidity = 45.0;

    String payloadJson = "{\\"node_id\\":\\"" + String(NODE_ID) + "\\"," +
                         "\\"temperature\\":" + String(temperature, 1) + "," +
                         "\\"humidity\\":" + String(humidity, 1) + "," +
                         "\\"smoke_adc\\":" + String(smokeAdc) + "," +
                         "\\"flame_raw\\":" + String(flameRaw) + "," +
                         "\\"flame_alert\\":" + String(flameAlert ? "true" : "false") + "," +
                         "\\"timestamp_ms\\":" + String(currentMs) + "," +
                         "\\"sequence\\":" + String(packetSequence) + "}";

    LoRa.beginPacket();
    LoRa.print(payloadJson);
    LoRa.endPacket();

    Serial.println(payloadJson);
  }
}
`;
