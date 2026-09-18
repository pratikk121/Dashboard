# Phase 3: Real Hardware Telemetry Pipeline Integration Guide

## Executive Summary

Phase 3 transitions the Devlogic Systems Wildfire Monitoring System from static prototypes to an end-to-end physical hardware ingestion pipeline.

The production data path connects physical field sensors to the dashboard via LoRa radio, USB serial, and HTTPS API:

```text
+------------------------+
|  ESP32 SENSOR NODE     |
|  - DHT22 (GPIO 27)     |
|  - MQ-2 (GPIO 34)      |
|  - Flame (GPIO 35)     |
|  - SX1278 (SPI)        |
+-----------+------------+
            |
            | 433.0 MHz LoRa Radio (SF7, BW 125 kHz, CR 4/5, CRC)
            v
+------------------------+
|  ESP32 GATEWAY         |
|  - SX1278 (SPI)        |
|  - USB Serial @ 115200 |
+-----------+------------+
            |
            | USB Serial (`GATEWAY_PACKET:<json>`)
            v
+------------------------+
|  PYTHON BRIDGE         |
|  - `bridge/bridge.py`  |
|  - Hardware PC         |
+-----------+------------+
            |
            | HTTPS POST /api/telemetry (Bearer Token Auth)
            v
+------------------------+
|  NEXT.JS SERVER        |
|  - Auth & Validation   |
|  - Deduplication       |
|  - Incident Triggers   |
+-----------+------------+
            |
            | PostgreSQL Insert
            v
+------------------------+
|  SUPABASE DATABASE     |
|  - `telemetry`         |
|  - `incidents`         |
|  - `sensor_nodes`      |
|  - `gateways`          |
+-----------+------------+
            |
            | Realtime Stream / React Query
            v
+------------------------+
|  OPERATIONS DASHBOARD  |
+------------------------+
```

---

## 1. Physical Hardware Pinouts & Wiring

### 1.1 ESP32 Sensor Node (Transmitter)

| Subsystem | Signal / Pin | ESP32 GPIO | Description / Notes |
| :--- | :--- | :--- | :--- |
| **SX1278 LoRa** | NSS (CS) | **GPIO 5** | SPI Chip Select |
| | MOSI | **GPIO 23** | SPI Master Out Slave In |
| | MISO | **GPIO 19** | SPI Master In Slave Out |
| | SCK | **GPIO 18** | SPI Clock |
| | RST | **GPIO 14** | Module Hardware Reset |
| | DIO0 | **GPIO 26** | Packet RX/TX Interrupt |
| | VCC / GND | 3.3V / GND | Power supply (do **not** power from 5V pin) |
| **DHT22** | DATA | **GPIO 27** | Ambient Temperature & Relative Humidity (10k pull-up recommended) |
| | VCC / GND | 3.3V / GND | Power supply |
| **MQ-2 Smoke** | AOUT | **GPIO 34** | Analog ADC1 Channel 6 (0-4095 range, 11dB attenuation) |
| | VCC / GND | 5.0V / GND | Sensor heater requires 5V supply |
| **Flame Sensor**| AOUT | **GPIO 35** | Analog ADC1 Channel 7 (Ambient: 200-240; Flame: < 100) |
| | VCC / GND | 3.3V / GND | Photodiode receiver module |

---

### 1.2 ESP32 Gateway Base Station (Receiver)

| Subsystem | Signal / Pin | ESP32 GPIO | Description / Notes |
| :--- | :--- | :--- | :--- |
| **SX1278 LoRa** | NSS (CS) | **GPIO 5** | SPI Chip Select |
| | MOSI | **GPIO 23** | SPI Master Out Slave In |
| | MISO | **GPIO 19** | SPI Master In Slave Out |
| | SCK | **GPIO 18** | SPI Clock |
| | RST | **GPIO 14** | Module Hardware Reset |
| | DIO0 | **GPIO 26** | Packet Received Interrupt |
| | VCC / GND | 3.3V / GND | Power supply |
| **USB Serial** | TX / RX | Default USB | Hardware UART0 at **115200 baud** |

---

## 2. Radio & Framing Specifications

### 2.1 Fixed LoRa Parameters

| Parameter | Value | Rationale |
| :--- | :--- | :--- |
| **Carrier Frequency** | `433.0 MHz` | SX1278 ISM band operation |
| **Spreading Factor** | `SF7` | Optimal balance between range (2–5 km) and airtime (~45 ms) |
| **Bandwidth** | `125.0 kHz` | Standard LoRa channel bandwidth |
| **Coding Rate** | `4/5` | Forward error correction overhead |
| **Sync Word** | `0x12` | Private sync word isolating field nodes from other networks |
| **Preamble Length** | `8 symbols` | Standard LoRa preamble |
| **Output Power** | `17 dBm` | PA_BOOST enabled for maximum field link budget |
| **CRC Checking** | `Enabled` | Hardware packet integrity validation |

---

### 2.2 Serial Wire Protocol Framing

The gateway firmware outputs newline-terminated ASCII lines with the strict prefix `GATEWAY_PACKET:`:

```json
GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":104820,"rssi":-68,"snr":8.5,"payload":{"node_id":"NODE-DEMO-01","temperature":24.6,"humidity":42.1,"smoke_adc":1380,"flame_raw":225,"flame_alert":false,"timestamp_ms":104800,"sequence":12}}
```

#### Sensor Node Telemetry Schema (`payload`):
* `node_id` (string): Unique sensor node identifier (`NODE-DEMO-01`, `NODE-DEMO-02`).
* `temperature` (float, °C): Calibrated ambient temperature.
* `humidity` (float, %): Relative humidity.
* `smoke_adc` (int, 0–4095): 12-bit ADC reading from MQ-2 sensor.
* `flame_raw` (int, 0–4095): 12-bit raw photodiode ADC reading.
* `flame_alert` (bool): `true` if `flame_raw < 100`, otherwise `false`.
* `timestamp_ms` (int): Node uptime in milliseconds (`millis()`).
* `sequence` (int): Monotonically increasing packet counter starting from 1.

---

## 3. Python Bridge Architecture & Resilience

The Python bridge (`bridge/bridge.py`) runs on the Hardware PC and handles:

1. **Auto-Detection & Reconnect:** Automatically discovers the gateway COM port and reconnects if the USB cable is disconnected or power-cycled.
2. **Physical Boundary Validation:** Rejects out-of-range sensor readings before network transmission:
   * Temperature: $-50^\circ\text{C}$ to $+100^\circ\text{C}$
   * Humidity: $0\%$ to $100\%$
   * Smoke ADC: $0$ to $4095$
   * Flame ADC: $0$ to $4095$
3. **Authentication:** Passes `Authorization: Bearer <GATEWAY_API_KEY>` to the Next.js API.
4. **Transient Failure Retry:** Retries network timeouts and HTTP 5xx responses up to 3 times with exponential backoff (2.0s, 4.0s, 8.0s).
5. **Credential Security:** Masks API tokens in log outputs and requires no database credentials on the field hardware PC.

---

## 4. Ingestion Invariants & Idempotency

The Next.js ingestion endpoint (`/api/telemetry`) enforces strict validation rules:

1. **API Key Authentication:**
   * Validates `Authorization: Bearer <GATEWAY_API_KEY>`.
   * Unauthenticated or mismatched tokens return `HTTP 401 Unauthorized`.
2. **Registration Verification:**
   * Gateway must be registered in `gateways` and have status $\neq$ `INACTIVE`. If not, returns `HTTP 403 Forbidden`.
   * Node must be registered in `sensor_nodes` and have status $\neq$ `INACTIVE`. If not, returns `HTTP 403 Forbidden`.
   * Node must belong to the reporting gateway (`node.gateway_id === gatewayId`). If not, returns `HTTP 403 Forbidden`.
3. **Idempotent Deduplication:**
   * Checks for existing records matching `(node_id, packet_sequence)`.
   * If found, returns `HTTP 200 OK` (`duplicate: true`) without inserting duplicate telemetry records into the database.
   * New packets return `HTTP 201 Created`.
4. **Automatic Incident Evaluation:**
   * Optical flame detection (`flame_raw < 100` or `flame_alert === true`) triggers immediate `CRITICAL` alert `FLAME_DETECTED`.
   * Dense smoke detection (`smoke_adc > 2000`) triggers `CRITICAL` alert `SMOKE_SPIKE`.
   * Existing active incidents for the node are updated with the latest telemetry snapshot rather than duplicating alert records.

---

## 5. Physical Acceptance Testing vs. Protocol Testing

> [!IMPORTANT]
> **Clear Testing Classification:**
> * **Automated Protocol & Unit Tests (`bridge/test_bridge.py`):** Verify software parsing, framing, validation logic, and HTTP retry handling in isolation. They test *software correctness*, NOT *physical hardware*.
> * **Physical Acceptance Tests:** Require physical ESP32 boards, SX1278 RF modules, active sensors, and real-world stimuli (lighter flame / smoke particulate).

### Physical Hardware Acceptance Checklist

Follow this procedure for bench-testing the physical system:

1. **Firmware Upload:**
   * Flash `firmware/sensor_node/sensor_node.ino` to the Sensor Node ESP32 using Arduino IDE or PlatformIO.
   * Flash `firmware/gateway/gateway.ino` to the Gateway ESP32.
2. **Gateway Verification:**
   * Plug Gateway ESP32 into the Hardware PC USB port.
   * Open Serial Monitor at 115200 baud. Confirm message:
     ```text
     [GW] Devlogic SX1278 Gateway initialized.
     [GW] Listening on 433.000000 MHz...
     ```
3. **Sensor Node Verification:**
   * Power Sensor Node via 3.3V / USB.
   * Watch Gateway Serial output. Confirm periodic reception every 2 seconds:
     ```text
     GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01", ...}
     ```
4. **Bridge Execution:**
   * Close Arduino Serial Monitor.
   * In `bridge/`, execute `python bridge.py`.
   * Observe log output confirming successful HTTP 201 ingestion:
     ```text
     [INFO] [HTTP] status=201 Created | node=NODE-DEMO-01 seq=1
     ```
5. **Dashboard Verification:**
   * Open Dashboard at `http://localhost:3000`.
   * Confirm Gateway status is `ONLINE`.
   * Confirm Node `NODE-DEMO-01` displays live sensor telemetry.
6. **Flame Sensor Test:**
   * Ignite a lighter 10–30 cm from the flame photodiode.
   * Confirm `flame_raw` drops below 100 and `flame_alert` becomes `true`.
   * Verify audio/visual incident alert appears immediately on the Dashboard: `OPTICAL FLAME CONFIRMED`.
7. **Smoke Sensor Test:**
   * Introduce smoke to the MQ-2 sensor.
   * Confirm `smoke_adc` exceeds threshold and triggers incident alert.
