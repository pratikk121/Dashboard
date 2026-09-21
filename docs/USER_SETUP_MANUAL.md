---
title: "Master Setup Guide: Hardware, Supabase, & Wildfire Dashboard"
author: "Devlogic Systems EOC Engineering Team"
date: "2026"
geometry: margin=1in
output: pdf_document
---

# Master Setup Guide: Hardware, Supabase, & Wildfire Dashboard

Welcome to the **Wildfire Operations Center (EOC)** deployment manual. This document is a complete, beginner-friendly, step-by-step guide to assembling your physical edge nodes, configuring the LoRa gateway, connecting Supabase cloud database, and linking live telemetry to the workstation dashboard.

---

## Table of Contents
1. [What to Buy (Bill of Materials)](#1-what-to-buy-bill-of-materials)
2. [Power Architecture & Solar Subsystem](#2-power-architecture--solar-subsystem)
3. [Hardware Pinout & Wiring Connections](#3-hardware-pinout--wiring-connections)
4. [Flashing Firmware to the ESP32s](#4-flashing-firmware-to-the-esp32s)
5. [Setting Up & Connecting Supabase Database](#5-setting-up--connecting-supabase-database)
6. [Configuring & Running the Dashboard](#6-configuring--running-the-dashboard)
7. [Configuring & Running the Python Serial Bridge](#7-configuring--running-the-python-serial-bridge)
8. [End-to-End Testing & Fire Simulation](#8-end-to-end-testing--fire-simulation)
9. [Troubleshooting & Common Pitfalls](#9-troubleshooting--common-pitfalls)

\newpage

---

## 1. What to Buy (Bill of Materials)

To build a complete field telemetry system (1 Solar-Powered Sensor Node + 1 Base Station Gateway), purchase the following components:

### A. Core Microcontrollers & Radio (Quantity: 2 of each)
| Item | Recommended Spec / Model | Quantity | Purpose |
| :--- | :--- | :--- | :--- |
| **ESP32 Development Board** | **ESP32 DevKit V1 (30-pin, CP2102 or CH340 USB-UART)** | 2 | 1 for Sensor Node, 1 for Base Station Gateway. |
| **LoRa Transceiver Module** | **SX1278 Ra-02 (433 MHz)** with external SMA or helical spring antenna | 2 | Long-range wireless telemetry link *(Ensure both modules operate on 433 MHz, not 868 or 915 MHz)*. |
| **433 MHz Antennas** | 433 MHz SMA rubber duck or coiled helical spring antenna | 2 | **Essential**. Transmitting without an antenna will damage the RF power amplifier. |

### B. Field Sensors for Node (Quantity: 1 of each)
| Sensor | Recommended Spec / Model | Purpose |
| :--- | :--- | :--- |
| **Digital Temperature & Humidity** | **DHT22 / AM2302** (with 3-pin breakout board) | Ambient weather monitoring & dry-fuel condition analysis. |
| **Combustion Gas & Smoke Sensor** | **MQ-2 Gas Sensor Module** (with Analog AO pin) | Detecting smoke particulate and combustion gases. |
| **Flame Detection Sensor** | **Optical IR Photodiode Flame Sensor Module** (with AO pin) | Optical fire detection via 760 nm–1100 nm infrared flame light. |

### C. Solar Power & Battery Subsystem (Sensor Node)
| Component | Recommended Spec / Model | Quantity | Purpose |
| :--- | :--- | :--- | :--- |
| **Solar Panel** | **5V–6V Monocrystalline Panel (5W to 10W, $V_{oc} \le 6.5V$)** | 1 | Recharging battery. *(5W–10W recommended due to continuous MQ-2 heater current)*. |
| **Li-ion Battery** | **18650 3.7V Li-ion Cell (2600mAh – 3400mAh, Protected or Unprotected)** | 1 (or 2 in parallel) | Energy storage bank. |
| **Battery Charger & Protection** | **TP4056 Module with Dual Protection (HW-373 V1.2.1, USB-C)** | 1 | Safe CC/CV charging with over-charge, over-discharge (DW01A), and over-current protection. |
| **DC-DC Step-Up Boost** | **MT3608 Boost Converter Module (2A)** | 1 | Boosting variable battery voltage (3.0V–4.2V) up to a regulated 5.0V system bus. |

### D. Wiring, Power & Prototyping Hardware
| Item | Specification | Purpose |
| :--- | :--- | :--- |
| **Micro-USB Cables (Data-Capable)** | Micro-USB to USB-A (2 units) | Powering boards and transferring USB Serial data to your PC *(Must support data, not charge-only)*. |
| **Dupont Jumper Wires** | 40-pin ribbon (Male-to-Female, Male-to-Male, Female-to-Female) | Solderless connections between ESP32, power modules, and sensors. |
| **Solderless Breadboards** | 400-point or 830-point breadboard (2 units) | Easy breadboard prototyping before outdoor enclosure deployment. |

\newpage

---

## 2. Power Architecture & Solar Subsystem

The Sensor Node runs off-grid using a solar-buffered 3.7V Li-ion battery. The power topology is structured as follows:

```text
  +---------------------------------+
  | Solar Panel (5V-6V, 5W-10W)     |
  +----------------+----------------+
                   | (+) / (-)
                   v
  +---------------------------------------------------------------+
  | TP4056 HW-373 V1.2.1 (Type-C + Dual Protection Circuit)       |
  | IN+ / IN-   <-- Solar Panel input (or direct USB-C charger)   |
  | B+  / B-    <-- 18650 3.7V Li-ion Battery Cell                |
  | OUT+ / OUT- --> Protected variable output (3.0V - 4.2V)       |
  +-------------------------------+-------------------------------+
                                  | OUT+ / OUT-
                                  v
  +---------------------------------------------------------------+
  | MT3608 DC-DC Step-Up Boost Converter Module                   |
  | VIN+ / VIN-  <-- Connected to TP4056 OUT+ / OUT-              |
  | [ Trimpot ]  <-- PRE-CALIBRATE TO 5.0V BEFORE CONNECTING LOAD |
  | VOUT+ / VOUT- -> Regulated 5.0V DC System Power Rail          |
  +-------------------------------+-------------------------------+
                                  |
         +------------------------+------------------------+
         | 5.0V Rail                                       | 5.0V Rail
         v                                                 v
+---------------------------------+             +----------------------+
| ESP32 DevKit V1 (VIN Pin)       |             | MQ-2 Gas Sensor VCC  |
| Internal LDO converts to 3.3V   |             | (Heater requires 5V) |
| 3V3 Pin powers:                 |             +----------------------+
|  - SX1278 LoRa (3.3V ONLY!)     |
|  - DHT22 Temp/Humidity (3.3V)   |
|  - Flame Sensor (3.3V)          |
+---------------------------------+
```

> [!CAUTION]
> **CRITICAL POWER & CALIBRATION RULES:**
> 1. **MT3608 Trimpot Pre-Calibration**: Do NOT connect the ESP32 or sensors to the MT3608 until you have calibrated it! Connect the battery to `VIN+/VIN-`, place a multimeter on `VOUT+/VOUT-`, and turn the brass screw **counter-clockwise 10 to 20 full rotations** until the meter reads exactly **5.0V**.
> 2. **Never Bridge `B-` and `OUT-`**: The TP4056 protection chip (DW01A) switches the low side between `B-` and `OUT-`. Bridging these pins bypasses battery over-discharge protection.
> 3. **MQ-2 Power Budget**: The MQ-2 heater draws ~160mA continuously at 5V (~0.85W). A single 2600mAh 18650 cell will last ~6–8 hours without sunlight. For continuous 24/7 operation, use a **5W–10W solar panel** or two 18650 cells in parallel.
> 4. **SX1278 is 3.3V Only**: Never connect SX1278 `VCC` to the 5V rail. Always power it from the ESP32 **3V3 pin**.

\newpage

---

## 3. Hardware Pinout & Wiring Connections

### 3.1 Sensor Node Wiring (Transmitter ESP32)

Connect your sensors, power bus, and LoRa transceiver to the first ESP32 as follows:

```text
               +----------------------------------+
               |     ESP32 DEVKIT V1 (NODE)       |
               +----------------------------------+
               | VIN (5V)  <------------ Regulated 5.0V from MT3608 VOUT+
               | GND       <------------ Ground from MT3608 VOUT-
               | 3V3       ------------> 3.3V Rail (SX1278, DHT22, Flame)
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
| Device | Device Pin | ESP32 Pin | Power Voltage | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **SX1278 Ra-02** | VCC | **3V3** | 3.3V Rail | **Do NOT connect to 5V** |
| | GND | **GND** | Ground Rail | Common Ground |
| | NSS | **GPIO 5** | Signal | SPI Chip Select |
| | SCK | **GPIO 18** | Signal | SPI Clock |
| | MISO | **GPIO 19** | Signal | SPI Master In Slave Out |
| | MOSI | **GPIO 23** | Signal | SPI Master Out Slave In |
| | RST | **GPIO 14** | Signal | LoRa Hardware Reset |
| | DIO0 | **GPIO 26** | Signal | Packet Interrupt (IRQ) |
| **DHT22** | VCC | **3V3** | 3.3V Rail | Temperature & Humidity |
| | GND | **GND** | Ground Rail | Ground |
| | DATA | **GPIO 27** | Signal | Digital 1-Wire IO |
| **MQ-2 Smoke** | VCC | **VIN (5V)** | 5.0V Rail | **Internal heater requires 5V** |
| | GND | **GND** | Ground Rail | Ground |
| | AOUT | **GPIO 34** | Analog In | ADC1 Channel 6 (Input Only) |
| **IR Flame** | VCC | **3V3** | 3.3V Rail | Optical Flame Sensor |
| | GND | **GND** | Ground Rail | Ground |
| | AOUT | **GPIO 35** | Analog In | ADC1 Channel 7 (Input Only) |

---

### 3.2 Base Station Gateway Wiring (Receiver ESP32)

The gateway requires only the SX1278 LoRa module and a Micro-USB data cable connected to your PC:

```text
               +----------------------------------+
               |    ESP32 DEVKIT V1 (GATEWAY)     |
               +----------------------------------+
               | 3V3       ------------> SX1278 VCC (3.3V ONLY!)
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

\newpage

---

## 4. Flashing Firmware to the ESP32s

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
2. Connect your Gateway ESP32 to your PC using a Micro-USB data cable.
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

\newpage

---

## 5. Setting Up & Connecting Supabase Database

The dashboard can run completely offline with an automatic in-memory store, but connecting **Supabase PostgreSQL** provides permanent cloud storage and multi-user live streaming.

### Step 1: Create a Free Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and log in.
2. Click **New Project**.
3. Choose a project name (e.g., `wildfire-eoc`) and set a secure database password.
4. Select a region close to your location and click **Create new project**.

### Step 2: Run the SQL Schema
1. In your Supabase project dashboard, click **SQL Editor** on the left menu.
2. Click **New Query**.
3. Open the file `lib/schema.sql` from this repository, copy the entire SQL text, paste it into the query window, and click **Run**.
4. You should see `Success. No rows returned`. This creates:
   - `gateways` table
   - `sensor_nodes` table
   - `telemetry` table (with sequence deduplication indexes)
   - `incidents` table
   - Row-Level Security (RLS) policies allowing public read access and authenticated service role ingestion.

### Step 3: Enable Realtime for Tables
For live dashboard updates without polling:
1. In Supabase, navigate to **Database** → **Replication**.
2. Click on the **Source** section (`supabase_realtime`).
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

\newpage

---

## 6. Configuring & Running the Dashboard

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
4. Open your browser and navigate to:
   ```text
   http://localhost:3000
   ```
5. You will see the **Wildfire EOC (Operations Center)** workstation.

---

## 7. Configuring & Running the Python Serial Bridge

The Python bridge runs on the computer or Raspberry Pi physically connected via USB to the ESP32 Gateway. It reads LoRa packets from the USB serial port and ingests them into the system.

### Step 1: Install Dependencies
```powershell
cd "D:\Devlogic\Clients\Forest fire supprestion\bridge"
pip install -r requirements.txt
```

### Step 2: Choose Your Ingestion Mode in `bridge/.env`
Create a file named `.env` inside the `bridge/` directory:

#### Option A: Direct to Supabase (Recommended for Field Operations)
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

\newpage

---

## 8. End-to-End Testing & Fire Simulation

With the sensor node transmitting, gateway receiving, bridge running, and dashboard open at `http://localhost:3000`:

1. **Live Connection Check**:
   - The dashboard header displays **`Stream: Live Realtime`** (green indicator).
   - In the bottom **Fleet Health Matrix**, `NODE-DEMO-01` reports **Online (Reporting)**.
2. **Sensor Verification**:
   - In the right-hand **Node Telemetry Inspector**, click node pill **`01`**.
   - Live Temperature (°C), Humidity (RH %), Smoke ADC, and Optical Flame status display real physical readings.
   - Power Architecture displays **`Continuous Bus (5V DC)`**.
3. **Fire Simulation Test**:
   - Light a cigarette lighter 15–20 cm from the IR photodiode flame sensor.
   - When `flame_raw` drops below 100 ADC, the dashboard instantly triggers a **CRITICAL FIRE ALERT**:
     - The map marker pulses red.
     - Top banner switches to `CRITICAL FIRE ALERT (1)`.
     - Active Incident triage rail displays a real-time sensor snapshot.
   - Extinguish the lighter and click **Resolve Incident** in the triage panel to return to nominal status.

---

## 9. Troubleshooting & Common Pitfalls

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| **MT3608 output stays at 3.7V** | Trimpot factory set to highest resistance. | Turn the brass trimpot screw **counter-clockwise 10 to 20 full rotations** with a multimeter attached until voltage reaches 5.0V. |
| **`PermissionError: [Errno 13] could not open port 'COMx'`** | Another program is holding the serial port open (e.g. Arduino Serial Monitor, PuTTY). | Close Arduino IDE Serial Monitor or other serial terminals, then restart `bridge.py`. |
| **Gateway Serial shows `[ERROR] SX1278 LoRa initialization failed!`** | SPI wiring error or loose Dupont jumper wire. | Double-check connections to GPIO 5 (NSS), 18 (SCK), 19 (MISO), 23 (MOSI), 14 (RST), and 26 (DIO0). Ensure 3.3V power is steady. |
| **Bridge shows `[HTTP] status=401 Unauthorized`** | Token mismatch between `bridge/.env` and root `.env.local`. | Verify that `GATEWAY_API_KEY` is identical in both `bridge/.env` and `.env.local`. |
| **Bridge shows `[HTTP] status=500 Server misconfiguration`** | `GATEWAY_API_KEY` in `.env.local` is empty or left as the placeholder string. | Change `GATEWAY_API_KEY` in `.env.local` to any custom alphanumeric string. |
| **Node transmits but Gateway receives no packets** | Frequency or parameter mismatch, or missing antenna. | Verify both sketches are set to `433E6` (433.0 MHz), Spreading Factor `7`, Bandwidth `125E3`. Ensure antennas are attached. |
| **Dashboard does not update without page reload** | Supabase Realtime is not toggled on for the tables. | In Supabase, go to **Database** → **Replication** and toggle ON `telemetry`, `incidents`, `sensor_nodes`, and `gateways`. |

---

*Manual maintained by Devlogic Systems EOC Engineering Team.*
