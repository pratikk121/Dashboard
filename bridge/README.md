# Hardware PC Python USB Serial Bridge (`bridge.py`)

This directory contains the production hardware bridge service for the **Devlogic Systems Wildfire Monitoring System**.

The bridge connects to the physical **ESP32 SX1278 LoRa Gateway** over USB Serial, receives real telemetry frames, validates physical sensor bounds, and securely forwards them to the Next.js Telemetry Ingestion API via HTTPS.

---

## 1. System Architecture

```text
+---------------------+       LoRa 433 MHz        +---------------------+
| ESP32 SENSOR NODE   | ------------------------> | ESP32 GATEWAY       |
| (DHT22, MQ-2, Flame)|   SF7, BW125, CR4/5, CRC  | (SX1278 Receiver)   |
+---------------------+                           +----------+----------+
                                                             | USB Serial
                                                             | 115200 baud
                                                             v
+-----------------------------------------------------------------------+
| HARDWARE PC (Field / Command Post)                                    |
| Python Bridge (`bridge.py`)                                           |
|   - Reads `GATEWAY_PACKET:<json>` line from serial port               |
|   - Validates physical sensor boundaries                              |
|   - Authenticates via pre-shared `GATEWAY_API_KEY`                    |
|   - Retries transient network failures (5xx / timeouts)               |
+------------------------------------+----------------------------------+
                                     | HTTPS POST /api/telemetry
                                     | Bearer Token Authentication
                                     v
+-----------------------------------------------------------------------+
| SERVER / DASHBOARD PC                                                 |
| Next.js API (`/api/telemetry`)                                        |
|   - Re-verifies gateway and node authorization                        |
|   - Idempotently deduplicates by `(node_id, packet_sequence)`          |
|   - Evaluates active fire / smoke incidents                           |
|   - Persists to Supabase PostgreSQL (`telemetry`, `incidents`, etc.)   |
+-----------------------------------------------------------------------+
```

> **Note:** The Hardware PC and Dashboard/Server PC can be distinct physical machines on the same local network or connected over the public internet. The Python Bridge **never** requires direct Supabase database credentials or service-role keys.

---

## 2. Hardware PC Prerequisites

* **Operating System:** Windows, Linux, or macOS.
* **Python Runtime:** Python 3.9 or newer (Python 3.12 verified).
* **USB-to-UART Driver:** 
  * Silicon Labs CP210x or WCH CH340 driver (standard for ESP32 dev boards).
  * Check Device Manager on Windows (`COMx`) or `/dev/ttyUSB0` on Linux.
* **Permissions:** On Linux, add user to `dialout` group (`sudo usermod -a -G dialout $USER`).

---

## 3. Installation

1. Open a terminal in the `bridge/` directory:
   ```bash
   cd bridge
   ```

2. (Recommended) Create and activate a Python virtual environment:
   * **Windows (PowerShell):**
     ```powershell
     python -m venv venv
     .\venv\Scripts\Activate.ps1
     ```
   * **Linux / macOS:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

3. Install required Python packages:
   ```bash
   pip install -r requirements.txt
   ```

---

## 4. Configuration

Copy `config.example.env` to `.env`:
```bash
cp config.example.env .env
```

Edit `.env` to match your local setup:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `SERIAL_PORT` | `COM3` (or `/dev/ttyUSB0`) | Serial port where ESP32 gateway is connected |
| `SERIAL_BAUD` | `115200` | Gateway UART baud rate (fixed at 115200) |
| `TELEMETRY_API_URL` | `http://localhost:3000/api/telemetry` | Next.js API endpoint URL (or LAN IP, e.g. `http://192.168.1.100:3000/api/telemetry`) |
| `GATEWAY_API_KEY` | `replace_with_secure_gateway_token_here` | Pre-shared Bearer token matching the server's `GATEWAY_API_KEY` |
| `EXPECTED_GATEWAY_ID`| `GW-DEMO-01` | Gateway identifier expected in incoming LoRa frames |
| `HTTP_TIMEOUT` | `10.0` | Timeout in seconds for HTTP requests to the ingestion API |
| `MAX_RETRIES` | `3` | Maximum retry attempts for transient server errors (5xx/timeouts) |
| `RETRY_BACKOFF` | `2.0` | Exponential backoff multiplier between retry attempts |
| `LOG_LEVEL` | `INFO` | Logging level (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |

---

## 5. Running the Bridge

### Standard Execution
```bash
python bridge.py
```

### Command-Line Overrides
You can override `.env` values directly on the command line:
```bash
python bridge.py --port COM4 --baud 115200 --url http://192.168.1.50:3000/api/telemetry --key my-secret-key
```

---

## 6. Verifying with Unit & Protocol Tests

Run the automated test suite to verify packet framing, validation, and HTTP retry logic:
```bash
python test_bridge.py
```

Expected output:
```text
...............
----------------------------------------------------------------------
Ran 15 tests in 0.006s

OK
```

> **Important Distinction:** `test_bridge.py` verifies the software protocol and HTTP communication pipeline using simulated payloads. It does **NOT** substitute for bench-testing with real physical hardware and RF transmission.

---

## 7. Protocol Framing & Ingestion Semantics

The gateway firmware prefixes each valid line with:
```text
GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":104820,"rssi":-68,"snr":8.5,"payload":{"node_id":"NODE-DEMO-01","temperature":24.6,"humidity":42.1,"smoke_adc":1380,"flame_raw":225,"flame_alert":false,"timestamp_ms":104800,"sequence":12}}
```

The bridge extracts and validates this frame, then POSTs it to `/api/telemetry`:

* **HTTP 201 Created:** New packet accepted, telemetry persisted, alerts evaluated.
* **HTTP 200 OK (`duplicate: true`):** Packet was previously ingested (same `node_id` and `sequence`). Acknowledged idempotently without database duplication.
* **HTTP 400 Bad Request:** Malformed JSON or sensor reading outside physical bounds (-50°C to 100°C, 0% to 100% RH, 0-4095 ADC). Discarded without retry.
* **HTTP 401 Unauthorized:** API key mismatch. Discarded without retry.
* **HTTP 403 Forbidden:** Gateway or node unregistered or inactive. Discarded without retry.
* **HTTP 5xx / Network Timeout:** Transient server failure. Retried up to 3 times with exponential backoff.

---

## 8. Troubleshooting

| Symptom | Cause | Solution |
| :--- | :--- | :--- |
| `SerialException: could not open port` | Port does not exist or is open in Arduino Serial Monitor | Close Arduino IDE Serial Monitor and verify COM port in Device Manager. |
| `Unauthorized gateway (401)` | `GATEWAY_API_KEY` mismatch between bridge `.env` and server environment | Ensure `GATEWAY_API_KEY` matches in both `.env` files. |
| `Gateway ... not registered (403)` | Gateway ID has not been registered in the database | Add `GW-DEMO-01` in the Dashboard under Device Management -> Gateways. |
| `Node ... not assigned (403)` | Sensor Node is assigned to a different gateway | Reassign the node to `GW-DEMO-01` in the Dashboard. |
| `Malformed JSON in GATEWAY_PACKET frame` | UART baud rate mismatch or noisy serial cable | Verify `SERIAL_BAUD=115200` and use a shielded USB cable. |
