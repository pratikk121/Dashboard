/*
 * ==============================================================================
 * DEVLOGIC SYSTEMS - WILDFIRE DETECTION BASE STATION GATEWAY FIRMWARE
 * Physical LoRa Receiver (ESP32 DevKit V1 + SX1278 Ra-02 433 MHz)
 * ==============================================================================
 * 
 * Target Hardware:
 *   - ESP32 DevKit V1 (30-pin)
 *   - Semtech SX1278 Ra-02 (433 MHz LoRa transceiver)
 *   - USB Serial UART connected to Hardware PC running Python Bridge
 * 
 * Gateway SX1278 LoRa Pinout:
 *   3.3V  -> ESP32 3V3 (3.3V ONLY - NEVER CONNECT TO 5.0V)
 *   GND   -> ESP32 GND (Common ground required)
 *   NSS   -> GPIO 5
 *   MOSI  -> GPIO 23
 *   MISO  -> GPIO 19
 *   SCK   -> GPIO 18
 *   RST   -> GPIO 14
 *   DIO0  -> GPIO 26
 * 
 * LoRa RF Configuration (Matches Sensor Node):
 *   Carrier Frequency: 433.0 MHz (433E6)
 *   Spreading Factor:  7
 *   Bandwidth:         125 kHz (125E3)
 *   Coding Rate:       4/5
 *   CRC:               Enabled
 * 
 * Serial Framing Specification:
 *   Baud Rate:         115200 baud
 *   Packet Prefix:     GATEWAY_PACKET:<json>
 *   Example Output:
 *     GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":123456,"rssi":-71,"snr":8.5,"payload":{"node_id":"NODE-DEMO-01","temperature":31.4,"humidity":48.2,"smoke_adc":1834,"flame_raw":723,"flame_alert":false,"timestamp_ms":123450,"sequence":42}}
 * 
 * IMPORTANT:
 *   All operational debug messages use [INFO], [DEBUG], or [WARN] prefixes.
 *   ONLY valid telemetry packets forwarded to the Python bridge use the
 *   GATEWAY_PACKET: prefix.
 * ==============================================================================
 */

#include <SPI.h>
#include <LoRa.h>

#define GATEWAY_ID "GW-DEMO-01"

// SX1278 LoRa SPI Pin Mapping
#define LORA_SCK 18
#define LORA_MISO 19
#define LORA_MOSI 23
#define LORA_SS 5
#define LORA_RST 14
#define LORA_DIO0 26

uint32_t packetsReceived = 0;

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 3000);

  Serial.println(F("\n[INFO] Starting Wildfire LoRa Gateway: " GATEWAY_ID));
  Serial.println(F("[INFO] Architecture: SX1278 -> ESP32 -> USB Serial -> Python Bridge"));

  // Initialize SPI bus
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  // Initialize SX1278 transceiver at 433 MHz
  if (!LoRa.begin(433E6)) {
    Serial.println(F("[ERROR] SX1278 LoRa initialization failed! Check hardware wiring. Halting."));
    while (1) {
      delay(1000);
    }
  }

  // Set LoRa RF parameters to match edge sensor nodes
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();

  Serial.println(F("[INFO] SX1278 RX Gateway Ready: 433.0 MHz, SF7, BW 125kHz, CR 4/5, CRC enabled"));
  Serial.println(F("[INFO] Awaiting LoRa RF packets from edge nodes..."));
}

void loop() {
  int packetSize = LoRa.parsePacket();
  if (packetSize > 0) {
    unsigned long gatewayReceivedMs = millis();
    int rssi = LoRa.packetRssi();
    float snr = LoRa.packetSnr();

    // Read incoming packet payload
    String rawPayload = "";
    while (LoRa.available()) {
      rawPayload += (char)LoRa.read();
    }
    rawPayload.trim();

    packetsReceived++;

    // Validate payload framing (must be non-empty JSON object)
    if (rawPayload.startsWith("{") && rawPayload.endsWith("}")) {
      // Emit packet over USB Serial with the exact protocol framing
      // Python bridge filters lines by "GATEWAY_PACKET:"
      Serial.print(F("GATEWAY_PACKET:{\"gateway_id\":\""));
      Serial.print(GATEWAY_ID);
      Serial.print(F("\",\"gateway_received_ms\":"));
      Serial.print(gatewayReceivedMs);
      Serial.print(F(",\"rssi\":"));
      Serial.print(rssi);
      Serial.print(F(",\"snr\":"));
      Serial.print(snr, 1);
      Serial.print(F(",\"payload\":"));
      Serial.print(rawPayload);
      Serial.println(F("}"));
    } else {
      // Malformed or non-JSON packet received
      Serial.print(F("[WARN] Non-JSON RF packet received: "));
      Serial.println(rawPayload);
    }
  }
}
