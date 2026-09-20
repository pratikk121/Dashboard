# Master Setup Guide: Hardware, Supabase, & Wildfire Dashboard

Welcome to the **Wildfire Operations Center (EOC)** deployment manual. This document is a complete, beginner-friendly, step-by-step guide to assembling your physical edge nodes, configuring the LoRa gateway, connecting Supabase cloud database, and linking live telemetry to the workstation dashboard.

---

## Table of Contents
1. [What to Buy (Bill of Materials)](#1-what-to-buy-bill-of-materials)
2. [Hardware Pinout & Wiring Connections](#2-hardware-pinout--wiring-connections)
3. [Flashing Firmware to the ESP32s](#3-flashing-firmware-to-the-esp32s)
4. [Setting Up & Connecting Supabase Database](#4-setting-up--connecting-supabase-database)
5. [Configuring & Running the Dashboard](#5-configuring--running-the-dashboard)
6. [Configuring & Running the Python Serial Bridge](#6-configuring--running-the-python-serial-bridge)
7. [End-to-End Testing & Fire Simulation](#7-end-to-end-testing--fire-simulation)
8. [Troubleshooting & Common Pitfalls](#8-troubleshooting--common-pitfalls)

---

## 1. What to Buy (Bill of Materials)

To build a functioning field telemetry system (1 Sensor Node + 1 Base Station Gateway), purchase the following components:

### A. Core Microcontrollers & Radio (Quantity: 2 of each)
| Item | Recommended Spec / Model | Quantity | Purpose |
| :--- | :--- | :--- | :--- |
| **ESP32 Development Board** | **ESP32 DevKit V1 (30-pin, CP2102 or CH340 USB-UART)** | 2 | 1 for Sensor Node, 1 for Base Station Gateway. |
| **LoRa Transceiver Module** | **SX1278 Ra-02 (433 MHz)** with external antenna connector or spring antenna | 2 | Long-range wireless telemetry link. *(Ensure both modules operate on 433 MHz, not 868 or 915 MHz).* |
| **433 MHz Antennas** | 433 MHz SMA rubber duck or coiled helical spring antenna | 2 | **Essential**. Transmitting without an antenna will damage the RF chip. |

### B. Field Sensors for Node (Quantity: 1 of each)
| Sensor | Recommended Spec / Model | Purpose |
| :--- | :--- | :--- |
| **Digital Temperature & Humidity** | **DHT22 / AM2302** (with 3-pin breakout board) | Ambient weather monitoring & dry-fuel condition analysis. |
| **Combustion Gas & Smoke Sensor** | **MQ-2 Gas Sensor Module** (with Analog AO pin) | Detecting smoke particulate and combustion gases. |
| **Flame Detection Sensor** | **Optical IR Photodiode Flame Sensor Module** (with AO pin) | Optical fire detection via 760 nm–1100 nm infrared flame light. |

### C. Wiring, Power & Prototyping Hardware
| Item | Specification | Purpose |
| :--- | :--- | :--- |
| **Micro-USB Cables (Data-Capable)** | Micro-USB to USB-A (2 units) | Powering boards and transferring USB Serial data to your PC. *(Must support data, not charge-only).* |
| **Dupont Jumper Wires** | 40-pin ribbon (Male-to-Female, Female-to-Female) | Making solderless connections between ESP32 and modules. |
| **Solderless Breadboards** | 400-point or 830-point breadboard (2 units) | Easy breadboard testing before outdoor enclosure mounting. |
| **5V USB Power Supply** | Standard 5V 2A USB wall adapter or battery bank | Powering the field node. |

---

## 2. Hardware Pinout & Wiring Connections

> [!CAUTION]
> **CRITICAL VOLTAGE RULES:**
> 1. **3.3V ONLY for SX1278**: Always connect SX1278 `3.3V` / `VCC` to the ESP32 **3V3 pin**. Connecting 5.0V to the SX1278 will destroy the Semtech RF chip.
> 2. **5.0V for MQ-2 Heater**: Connect MQ-2 `VCC` to the ESP32 **VIN pin** (5V from USB). The MQ-2 internal heater coil requires 5V to function.
> 3. **Antenna Mandatory**: Screw or solder the 433 MHz antenna onto both SX1278 modules **before** powering on the boards.

---

### 2.1 Sensor Node Wiring (Transmitter ESP32)

Connect your sensors and LoRa transceiver to the first ESP32 as follows:

```text
               +----------------------------------+
               |     ESP32 DEVKIT V1 (NODE)       |
               +----------------------------------+
               | 3V3       ------------> 3.3V Rail (SX1278, DHT22, Flame)
               | GND       ------------> Common Ground Rail
               | VIN (5V)  ------------> 5V Rail (MQ-2 Heater)
               |                                  |
               | GPIO 5    ------------> SX1278 NSS (CS)
               | GPIO 18   ------------> SX1278 SCK
               | GPIO 19   ------------> SX1278 MISO
               | GPIO 23   ------------> SX1278 MOSI
               | GPIO 14   ------------> SX1278 RST
               | GPIO 26   ------------> SX1278 DIO0
               |                                  |
               | GPIO 27   ------------> DHT22 DATA
               | GPIO 34   ------------> MQ-2 AOUT (Smoke ADC)
               | GPIO 35   ------------> Flame Sensor AOUT (Flame ADC)
               +----------------------------------+
```

#### Sensor Node Pin Mapping Table
| Device | Device Pin | ESP32 Pin | Power Voltage |
| :--- | :--- | :--- | :--- |
| **SX1278 Ra-02** | VCC | **3V3** | 3.3V |
| | GND | **GND** | Ground |
| | NSS | **GPIO 5** | Signal |
| | SCK | **GPIO 18** | Signal |
| | MISO | **GPIO 19** | Signal |
| | MOSI | **GPIO 23** | Signal |
| | RST | **GPIO 14** | Signal |
| | DIO0 | **GPIO 26** | Signal |
| **DHT22** | VCC | **3V3** | 3.3V |
| | GND | **GND** | Ground |
| | DATA | **GPIO 27** | Signal |
| **MQ-2 Smoke** | VCC | **VIN (5V)** | 5.0V |
| | GND | **GND** | Ground |
| | AOUT | **GPIO 34** | Analog ADC1 Channel 6 |
| **IR Flame** | VCC | **3V3** | 3.3V |
| | GND | **GND** | Ground |
| | AOUT | **GPIO 35** | Analog ADC1 Channel 7 |

---

### 2.2 Base Station Gateway Wiring (Receiver ESP32)

The gateway requires only the SX1278 LoRa module and a Micro-USB cable to your PC:

```text
               +----------------------------------+
               |    ESP32 DEVKIT V1 (GATEWAY)     |
               +----------------------------------+
               | 3V3       ------------> SX1278 VCC (3.3V ONLY)
               | GND       ------------> SX1278 GND
               | GPIO 5    ------------> SX1278 NSS (CS)
               | GPIO 18   ------------> SX1278 SCK
               | GPIO 19   ------------> SX1278 MISO
               | GPIO 23   ------------> SX1278 MOSI
               | GPIO 14   ------------> SX1278 RST
               | GPIO 26   ------------> SX1278 DIO0
               | Micro-USB ------------> Hardware PC USB Port
               +----------------------------------+
```

---

## 3. Flashing Firmware to the ESP32s

### Step 1: Install Arduino IDE & ESP32 Board Package
1. Download and install [Arduino IDE](https://www.arduino.cc/en/software) (version 2.x recommended).
2. Open **File** → **Preferences**.
3. In **Additional boards manager URLs**, add:
   ```text
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
4. Go to **Tools** → **Board** → **Boards Manager**, search for **`esp32`** by Espressif Systems, and click **Install**.

### Step 2: Install Required Libraries
In Arduino IDE, open **Tools** → **Manage Libraries...** (`Ctrl + Shift + I`) and install:
1. **`LoRa`** by Sandeep Mistry (v0.8.0 or later)
2. **`DHT sensor library`** by Adafruit
3. **`Adafruit Unified Sensor`** by Adafruit

### Step 3: Flash the Gateway ESP32
1. Open the gateway sketch: `firmware/gateway/gateway.ino`.
2. Connect your Gateway ESP32 to your PC using a Micro-USB cable.
3. In Arduino IDE:
   - Board: **`DOIT ESP32 DEVKIT V1`** (or `ESP32 Dev Module`).
   - Port: Select the newly appeared COM port (e.g., `COM3`, `COM4`).
4. Click **Upload** (Arrow icon).
5. Open **Serial Monitor** at **115200 baud**. You should see:
   ```text
   [INFO] Starting Wildfire LoRa Gateway: GW-DEMO-01
   [INFO] Architecture: SX1278 -> ESP32 -> USB Serial -> Python Bridge
   [INFO] Listening on 433.000000 MHz...
   ```

### Step 4: Flash the Sensor Node ESP32
1. Open the sensor sketch: `firmware/sensor_node/sensor_node.ino`.
2. Connect your Sensor Node ESP32 to your PC.
3. Select the board and its COM port, then click **Upload**.
4. Once flashed, power on both boards. In the Gateway's Serial Monitor, you will see real telemetry packets received over LoRa every 2 seconds:
   ```text
   GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":104820,"rssi":-68,"snr":8.5,"payload":{"node_id":"NODE-DEMO-01","temperature":24.6,"humidity":42.1,"smoke_adc":1380,"flame_raw":225,"flame_alert":false,"timestamp_ms":104800,"sequence":1}}
   ```
5. **Close the Arduino Serial Monitor** so the COM port is freed for the Python bridge.

---

## 4. Setting Up & Connecting Supabase Database

The dashboard can run completely offline with an automatic in-memory store, but connecting **Supabase PostgreSQL** provides permanent cloud storage and multi-user live streaming.

### Step 1: Create a Free Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and log in.
2. Click **New Project**.
3. Choose a project name (e.g., `wildfire-eoc`) and set a secure database password.
4. Select a region close to your location and click **Create new project**.

### Step 2: Run the SQL Schema
1. In your Supabase project dashboard, click **SQL Editor** on the left menu.
2. Click **New Query**.
3. Open the file [`lib/schema.sql`](file:///D:/Devlogic/Clients/Forest%20fire%20supprestion/lib/schema.sql) from this repository, copy the entire SQL text, paste it into the query window, and click **Run**.
4. You should see `Success. No rows returned`. This creates:
   - `gateways` table
   - `sensor_nodes` table
   - `telemetry` table (with sequence deduplication indexes)
   - `incidents` table
   - Row-Level Security (RLS) policies allowing public read access and authenticated service role ingestion.

### Step 3: Enable Realtime for Tables
For live dashboard updates without polling:
1. In Supabase, navigate to **Database** → **Replication**.
2. Click on the **Source** section (supabase_realtime).
3. Toggle ON the following tables:
   - `telemetry`
   - `incidents`
   - `sensor_nodes`
   - `gateways`

### Step 4: Get Your Supabase API Keys
1. In Supabase, go to **Project Settings** (gear icon) → **API**.
2. Note down:
   - **Project URL** (e.g., `https://xyzcompany.supabase.co`)
   - **anon / public key** (client-side key)
   - **service_role key** (secret server key - click *Reveal*)

### Step 5: Configure `.env.local`
In the root directory of this repository, edit or create `.env.local`:

```env
# 1. Supabase Privileged Server Key (Next.js server-side writes)
SUPABASE_URL="https://your-project-id.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-secret-key"

# 2. Supabase Public Client Key (Browser reads & Realtime stream)
NEXT_PUBLIC_SUPABASE_URL="https://your-project-id.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-supabase-anon-public-key"

# 3. Gateway Ingestion Secret (Choose any secure token)
GATEWAY_API_KEY="devlogic-wildfire-secret-token-2026"

# 4. Host URL
APP_URL="http://localhost:3000"
```

---

## 5. Configuring & Running the Dashboard

1. In your terminal, navigate to the project directory:
   ```powershell
   cd "D:\Devlogic\Clients\Forest fire supprestion"
   ```
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Start the Next.js development server:
   ```powershell
   npm run dev
   ```
4. Open your browser and go to:
   ```text
   http://localhost:3000
   ```
5. You will see the **Wildfire EOC (Operations Center)** workstation.

---

## 6. Configuring & Running the Python Serial Bridge

The Python bridge runs on the computer or Raspberry Pi physically connected via USB to an ESP32 Gateway. It reads LoRa packets from the USB serial port and ingests them into the system.

### Step 1: Install Dependencies
```powershell
cd "D:\Devlogic\Clients\Forest fire supprestion\bridge"
pip install -r requirements.txt
```

### Step 2: Choose Your Ingestion Mode in `bridge/.env`
Create a file named `.env` inside the `bridge/` directory:

#### Option A: Direct to Supabase (Recommended for Multi-Station Field Operations)
> [!TIP]
> When multiple field stations operate across a forest reserve, Direct-to-Supabase ingestion is ideal. Each field station writes directly into Supabase PostgreSQL (`/rest/v1/telemetry`). Database triggers evaluate fire alerts, and Supabase Realtime pushes live updates to all connected dashboards simultaneously with zero server bottlenecks.

```env
# 1. Serial Port of your ESP32 Gateway
SERIAL_PORT=COM3
SERIAL_BAUD=115200

# 2. Supabase Cloud Ingestion
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_KEY=your_supabase_anon_or_service_role_key_here

# 3. Hardware Identification
EXPECTED_GATEWAY_ID=GW-DEMO-01
```

#### Option B: Next.js API Gateway Ingestion (Local Testing)
Use this when developing locally or proxying through Next.js:

```env
# 1. Serial Port of your ESP32 Gateway
SERIAL_PORT=COM3
SERIAL_BAUD=115200

# 2. Next.js API Endpoint & Pre-Shared Secret
TELEMETRY_API_URL=http://localhost:3000/api/telemetry
GATEWAY_API_KEY=devlogic-wildfire-secret-token-2026

# 3. Hardware Identification
EXPECTED_GATEWAY_ID=GW-DEMO-01
```

### Step 3: Run the Bridge
```powershell
python bridge.py
```

**Expected Successful Output (Direct Supabase Mode):**
```text
[INFO] =================================================================
[INFO] Devlogic Systems - Wildfire LoRa Hardware Bridge Started
[INFO] Operating Mode:        SUPABASE_DIRECT
[INFO] Serial Port:           COM3 @ 115200 baud
[INFO] Target Database:       https://your-project-id.supabase.co (/rest/v1/telemetry)
[INFO] Expected Gateway ID:   GW-DEMO-01
[INFO] =================================================================
[INFO] Connected to Gateway on COM3 @ 115200 baud
[INFO] [SUPABASE] status=201 Created | node=NODE-DEMO-01 seq=1 temp=24.5C smoke=1380
[INFO] [SUPABASE] status=201 Created | node=NODE-DEMO-01 seq=2 temp=24.6C smoke=1381
```

---

## 7. End-to-End Testing & Fire Simulation

With the sensor node transmitting, gateway receiving, bridge running, and dashboard open at `http://localhost:3000`:

1. **Live Connection Check**:
   - The dashboard header displays **`Stream: Live Realtime`** (green dot).
   - In the bottom **Fleet Health Matrix**, `NODE-DEMO-01` reports **Online (Reporting)**.
2. **Sensor Verification**:
   - In the right-hand **Node Telemetry Inspector**, click node pill **`01`**.
   - Live Temperature (°C), Humidity (RH %), Smoke ADC, and Optical Flame status display real physical readings.
   - Power Architecture displays **`Continuous Bus (5V DC)`** (no artificial battery values).
3. **Fire Simulation Test**:
   - Light a cigarette lighter 15–20 cm from the IR photodiode flame sensor.
   - When `flame_raw` drops below 100 ADC, the dashboard instantly triggers a **CRITICAL FIRE ALERT**:
     - The map marker pulses red.
     - Top banner switches to `CRITICAL FIRE ALERT (1)`.
     - Active Incident triage rail displays a real-time sensor snapshot.
   - Extinguish the lighter and click **Resolve Incident** in the triage panel to return to nominal status.

---

## 8. Troubleshooting & Common Pitfalls

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| **`PermissionError: [Errno 13] could not open port 'COMx'`** | Another program is holding the serial port open (e.g. Arduino Serial Monitor, PuTTY, Cura). | Close Arduino IDE Serial Monitor or other serial terminals, then restart `bridge.py`. |
| **Gateway Serial shows `[ERROR] SX1278 LoRa initialization failed!`** | SPI wiring error or loose Dupont jumper wire. | Double-check connections to GPIO 5 (NSS), 18 (SCK), 19 (MISO), 23 (MOSI), 14 (RST), and 26 (DIO0). Ensure 3.3V power is steady. |
| **Bridge shows `[HTTP] status=401 Unauthorized`** | Token mismatch between `bridge/.env` and root `.env.local`. | Verify that `GATEWAY_API_KEY` is identical in both `bridge/.env` and `.env.local`. |
| **Bridge shows `[HTTP] status=500 Server misconfiguration`** | `GATEWAY_API_KEY` in `.env.local` is empty or left as the placeholder string. | Change `GATEWAY_API_KEY` in `.env.local` to any custom alphanumeric string. |
| **Node transmits but Gateway receives no packets** | Frequency or parameter mismatch, or missing antenna. | Verify both sketches are set to `433E6` (433.0 MHz), Spreading Factor `7`, Bandwidth `125E3`. Ensure antennas are attached. |
| **Dashboard does not update without page reload** | Supabase Realtime is not toggled on for the tables. | In Supabase, go to **Database** → **Replication** and toggle ON `telemetry`, `incidents`, `sensor_nodes`, and `gateways`. |

---

*Manual maintained by Devlogic Systems EOC Engineering Team.*
