# Wildfire Operations Center (EOC) & LoRa Sensor Fleet

An IoT wildfire monitoring and incident response workstation. Connects field-deployed ESP32 sensor nodes over 433 MHz LoRa radio, ingests telemetry through a local USB serial bridge into a Next.js server & Supabase PostgreSQL cloud database, and renders a GIS situational dashboard.

---

## 🚀 Quick Start Guide

For complete, step-by-step instructions on hardware parts to buy, pin wiring, firmware flashing, Supabase database configuration, and running the dashboard, see the **[Master User Setup Manual](docs/USER_SETUP_MANUAL.md)**.

---

## System Architecture

```text
[ESP32 Field Node]
  ├── DHT22 Temp & Humidity (GPIO 27)
  ├── MQ-2 Smoke ADC (GPIO 34)
  ├── IR Flame Photodiode (GPIO 35)
  └── SX1278 LoRa Module (SPI)
        │
        │ 433.0 MHz LoRa Radio (SF7, BW 125 kHz, CR 4/5)
        ▼
[ESP32 Base Station Gateway]
  └── SX1278 LoRa Module (SPI)
        │
        │ USB Serial @ 115200 baud (`GATEWAY_PACKET:<json>`)
        ▼
[Hardware PC: Python Serial Bridge] (`bridge/bridge.py`)
        │
        │ HTTP POST /api/telemetry (Authorization: Bearer <GATEWAY_API_KEY>)
        ▼
[Next.js Server & Database]
  ├── Auth & Physical Range Validation
  ├── Deduplication & Threshold Alerts
  └── Supabase PostgreSQL / In-Memory Store
        │
        │ Server-Sent Events / Realtime Stream
        ▼
[Wildfire EOC Operations Dashboard] (`http://localhost:3000`)
```

---

## Documentation Index
- 📘 **[Master User Setup Manual (BOM, Pinouts, Supabase, Bridge)](docs/USER_SETUP_MANUAL.md)**
- 📡 **[Phase 3: Hardware Integration Guide](docs/phase-3-hardware-integration.md)**
- 🛡️ **[Phase 4: Hardening & Security](docs/phase-4-hardening.md)**
- 🗺️ **[Phase 5: Real-Time GIS Operations Dashboard](docs/phase-5-realtime-dashboard.md)**
- 🐍 **[Python USB Serial Bridge Guide](bridge/README.md)**

---

## License & Attribution
Developed for Wildfire EOC Field Deployments by Devlogic Systems.
