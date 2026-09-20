# Vercel Deployment & Cloud Architecture Guide

This guide details how to host the **Wildfire Operations Center (EOC)** on **Vercel** and connect it to your physical on-premise ESP32 LoRa Gateway and Supabase PostgreSQL.

---

## Architecture: Cloud Vercel + Local Hardware Bridge

When hosting on Vercel, the architecture splits between the cloud and your physical field station:

```text
+-------------------------------------------------------------+
|                     PHYSICAL FIELD STATION                  |
|                                                             |
|  [ESP32 Field Node] (Sensors: DHT22, MQ-2, Flame)           |
|         │                                                   |
|         │ 433 MHz LoRa Radio                                |
|         ▼                                                   |
|  [ESP32 Base Gateway] (USB UART @ 115200)                   |
|         │                                                   |
|         │ USB Cable                                         |
|         ▼                                                   |
|  [Hardware PC / Raspberry Pi]                               |
|     Runs `bridge/bridge.py`                                 |
+---------│---------------------------------------------------+
          │
          │ HTTPS POST /api/telemetry (Encrypted with Bearer Token)
          ▼
+-------------------------------------------------------------+
|                     CLOUD INFRASTRUCTURE                    |
|                                                             |
|  [Vercel Serverless Edge Platform]                          |
|     - Next.js Dashboard: https://your-project.vercel.app    |
|     - Telemetry Ingestion API: /api/telemetry               |
|     - Deduplication, Rate-Limiting & Incident Rules         |
|         │                                                   |
|         │ PostgreSQL Queries & Realtime Broadcast           |
|         ▼                                                   |
|  [Supabase Managed PostgreSQL]                              |
|     - Permanent Storage: telemetry, incidents, fleet        |
|     - Realtime Replication Channel                          |
|         │                                                   |
|         ▼                                                   |
|  [Operators Anywhere in the World]                          |
|     View live map & telemetry from any browser or phone     |
+-------------------------------------------------------------+
```

---

## 1. Why Supabase is Required for Vercel

> [!IMPORTANT]
> In local development (`localhost:3000`), the dashboard can use a temporary in-memory JavaScript cache.
> 
> However, on **Vercel**, API routes run as **stateless serverless functions (Lambdas)** that spin up and down on demand. **Connecting Supabase is mandatory on Vercel** so that incoming packets are permanently saved in PostgreSQL and instantly broadcasted to all connected operators worldwide via Supabase Realtime.

---

## 2. Step-by-Step Vercel Deployment

### Step 1: Push Latest Changes to GitHub
Make sure your GitHub repository (`pratikk121/Dashboard`) is up to date:
```powershell
git push origin main
```

### Step 2: Import Project in Vercel
1. Log in to [https://vercel.com](https://vercel.com).
2. Click **Add New...** → **Project**.
3. Select your repository: **`pratikk121/Dashboard`**.
4. Framework Preset: **Next.js** (detected automatically).
5. Root Directory: `./` (leave default).

### Step 3: Add Environment Variables in Vercel
Before clicking Deploy, expand **Environment Variables** in Vercel and add:

| Variable Name | Value / Description | Example |
| :--- | :--- | :--- |
| **`SUPABASE_URL`** | Your Supabase Project URL | `https://xyzcompany.supabase.co` |
| **`SUPABASE_SERVICE_ROLE_KEY`** | Secret service_role key *(Project Settings → API → service_role)* | `eyJhbGciOi...` |
| **`NEXT_PUBLIC_SUPABASE_URL`** | Same as `SUPABASE_URL` | `https://xyzcompany.supabase.co` |
| **`NEXT_PUBLIC_SUPABASE_ANON_KEY`**| Public anon key *(Project Settings → API → anon public)* | `eyJhbGciOi...` |
| **`GATEWAY_API_KEY`** | Secret ingestion token shared with Python bridge | `eoc-secret-prod-token-2026` |
| **`APP_URL`** | Your Vercel production URL | `https://your-project.vercel.app` |

*(Leave `NEXT_PUBLIC_CARTO_API_KEY` empty to use Esri World Topo and Dark Canvas basemaps).*

### Step 4: Click Deploy
1. Click **Deploy**.
2. Vercel will build your application in ~45 seconds.
3. Once finished, you will receive your production URL (e.g., `https://wildfire-eoc.vercel.app`).

---

## 3. Configuring the Field Bridge for Multi-Station Field Operations

Now that your dashboard is running on Vercel, configure the Python bridge on each field computer or Raspberry Pi connected to an ESP32 Gateway.

### Option A: Direct to Supabase (Recommended for Multi-Station Production)
In multi-station deployments, having field gateways write directly into Supabase PostgreSQL is optimal:
- **No Serverless Cold Starts**: Bypasses Vercel serverless function invocations.
- **Zero Vercel Execution Limits**: Scales to dozens of base stations simultaneously streaming packets.
- **Instant Global UI Updates**: PostgreSQL triggers evaluate fire conditions, and Supabase Realtime pushes updates to all connected Vercel dashboards worldwide.

Create or update `bridge/.env` on the field computer:

```env
# 1. Serial Port of your physical ESP32 Gateway
SERIAL_PORT=COM3          # Windows: COM3, COM4. Linux/Raspberry Pi: /dev/ttyUSB0
SERIAL_BAUD=115200

# 2. Supabase Production Project URL & API Key
# (From Supabase Dashboard -> Settings -> API)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_or_service_role_key

# 3. Expected Gateway Hardware ID (Matches gateway_id on this station)
EXPECTED_GATEWAY_ID=GW-DEMO-01
```

### Option B: Vercel API Gateway Route (`/api/telemetry`)
If you prefer routing telemetry through the Next.js API layer hosted on Vercel:

```env
# 1. Serial Port
SERIAL_PORT=COM3
SERIAL_BAUD=115200

# 2. Vercel Production Ingestion URL (Must be HTTPS!)
TELEMETRY_API_URL=https://your-project.vercel.app/api/telemetry

# 3. Must EXACTLY match GATEWAY_API_KEY set in Vercel Project Environment Variables
GATEWAY_API_KEY=eoc-secret-prod-token-2026

# 4. Gateway ID
EXPECTED_GATEWAY_ID=GW-DEMO-01
```

### Running the Bridge
```powershell
python bridge.py
```

**Expected Bridge Console Log (Direct Supabase Mode):**
```text
[INFO] =================================================================
[INFO] Devlogic Systems - Wildfire LoRa Hardware Bridge Started
[INFO] Operating Mode:        SUPABASE_DIRECT
[INFO] Serial Port:           COM3 @ 115200 baud
[INFO] Target Database:       https://your-project.supabase.co (/rest/v1/telemetry)
[INFO] Expected Gateway ID:   GW-DEMO-01
[INFO] =================================================================
[INFO] Connected to Gateway on COM3 @ 115200 baud
[INFO] [SUPABASE] status=201 Created | node=NODE-DEMO-01 seq=1 rssi=-68.0dBm
[INFO] [SUPABASE] status=201 Created | node=NODE-DEMO-01 seq=2 rssi=-67.0dBm
```

---

## 4. Running the Bridge 24/7 on a Raspberry Pi or Mini PC (Optional)

If you wish to leave the hardware gateway running 24/7 outdoors or at a ranger station without keeping your laptop on:

1. Connect the ESP32 Gateway to a **Raspberry Pi** (or any small Linux PC) via USB.
2. Clone this repo on the Raspberry Pi:
   ```bash
   git clone https://github.com/pratikk121/Dashboard.git
   cd Dashboard/bridge
   pip install -r requirements.txt
   ```
3. Set up a `systemd` service to auto-start on boot:
   ```bash
   sudo nano /etc/systemd/system/wildfire-bridge.service
   ```
   Paste the following service definition:
   ```ini
   [Unit]
   Description=Devlogic Wildfire LoRa to Vercel Gateway Bridge
   After=network.target

   [Service]
   Type=simple
   User=pi
   WorkingDirectory=/home/pi/Dashboard/bridge
   ExecStart=/usr/bin/python3 /home/pi/Dashboard/bridge/bridge.py
   Restart=always
   RestartSec=5

   [Install]
   WantedBy=multi-user.target
   ```
4. Enable and start:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable wildfire-bridge
   sudo systemctl start wildfire-bridge
   ```
5. View live logs:
   ```bash
   journalctl -u wildfire-bridge -f
   ```

---

## 5. Summary Checklist for Vercel Production

- [x] Next.js build passes cleanly (`npm run build` verified).
- [ ] Supabase project active with tables created from [`lib/schema.sql`](file:///D:/Devlogic/Clients/Forest%20fire%20supprestion/lib/schema.sql).
- [ ] Supabase Realtime replication toggled ON for `telemetry`, `incidents`, `sensor_nodes`, `gateways`.
- [ ] Vercel Environment Variables configured (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GATEWAY_API_KEY`).
- [ ] Local `bridge/.env` updated with `https://<your-app>.vercel.app/api/telemetry` and matching `GATEWAY_API_KEY`.
- [ ] ESP32 Gateway connected via USB, bridge running, verified live streaming on mobile/desktop.
