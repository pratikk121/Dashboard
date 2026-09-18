# Phase 5A — GIS Map Implementation & Operations UI Refinement

## 1. Overview & Context

This phase concludes the visual and geographic transformation of the **Wildfire Detection Dashboard** for Devlogic Systems (final-year engineering project / non-commercial demonstration).

Phase 5A establishes two core outcomes:
1. **Legitimate, Watermark-Free GIS Mapping**: Eliminates the "API KEY REQUIRED" watermark from basemaps using authentic CARTO API key integration with automatic fallback to standard OpenStreetMap tiles, combined with Esri World Imagery for satellite views and strict attribution compliance.
2. **Operations Center Visual Refinement**: Completely transitions the dashboard from an AI-generated sci-fi aesthetic (glowing neon rings, dark gradients, oversized icons) into an authentic, restrained, high-density Emergency Operations Center (EOC) / industrial SCADA interface.

---

## 2. GIS Map Implementation

### Tile Providers & Licensing
- **Map View (Vector/Street)**:
  - Supports authenticated CARTO Voyager tiles when `NEXT_PUBLIC_CARTO_API_KEY` is provided via environment variable.
  - Automatically falls back to standard OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) when no key is specified, completely eliminating the "API KEY REQUIRED" watermark.
- **Satellite View (Aerial Imagery)**:
  - Uses Esri World Imagery (`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`) under educational and non-commercial terms.
- **Attributions**:
  - Full Leaflet attribution controls are preserved in the bottom-right corner for OpenStreetMap, CARTO, and Esri/ArcGIS.

### Minimalist Layer Controls
- Accessible layer switcher positioned top-right on the map canvas: `[Map] [Satellite]`.
- Retains viewport position, zoom level, selected node state, and incident focus across layer transitions.

### Hardware Coordinate Model (Strict Truth)
- **Zero GPS Sensor Assumption**: The ESP32 physical sensor nodes (TTGO LoRa32 / SX1278) do **not** possess onboard GPS modules.
- **Metadata-Driven Coordinates**: Geographic positions (`latitude`, `longitude`, `elevation_m`) are strictly read from device registration metadata in the Supabase PostgreSQL `sensor_nodes` and `gateways` tables.
- **Zero RF Triangulation**: The system strictly forbids synthesizing or estimating coordinates from RSSI, SNR, or IP addresses.
- **Unlocated Device Handling**: Nodes without provisioned coordinates are flagged with `Coordinates: Unprovisioned` and surfaced cleanly in the Device Health table without placing phantom markers at `(0, 0)`.

### Operational Map Marker Design
- Clean 10–14px solid circular status indicators with 2px borders:
  - **Red**: Active incident / threshold breach.
  - **Green**: Online and normal (telemetry <= 30 seconds).
  - **Amber**: Stale communication (telemetry 30–90 seconds).
  - **Gray**: Offline (telemetry > 90 seconds).
- Compact Leaflet popups providing essential operational metrics:
  - Node ID & Sector
  - Operational Status (Online, Stale, Offline, Alert)
  - Coordinates (6 decimal places)
  - Latest Temperature & Humidity
  - Latest Smoke & Flame ADC values
  - LoRa RF Link Quality (RSSI dBm & SNR dB)
  - Direct "Inspect Node" selection trigger

---

## 3. Operations Center UI Refinement

### Architectural Design Language
- **Surfaces**: Crisp white cards (`bg-white`), light neutral slate canvas (`bg-slate-100`), 1px structural borders (`border-slate-200`).
- **Typography**: Clean, standard sans-serif system UI typography (`font-sans`, Inter/system). Monospaced fonts (`font-mono`) are strictly reserved for device IDs, raw ADC counts, sequence numbers, and coordinates.
- **Decorations Removed**: Zero neon glow, zero animated scanning radars, zero pulsing box-shadow rings, zero oversized marketing badges.

### Layout Hierarchy
1. **Compact Operations Header**:
   - Left: System title `WILDFIRE MONITORING / Operations Center` with live operational badge (`System: Operational`).
   - Center: High-level system telemetry status (`Last telemetry: HH:MM:SS`, `Active incidents: N`).
   - Right: Primary navigation links (`Operations`, `Devices`, `Hardware`, `Database`).
2. **Dominant GIS Map & Active Incidents (Primary Split)**:
   - **GIS Map (8-column desktop span)**: Primary operational focus with instant visual coverage of sectors and sensor nodes.
   - **Active Incidents Panel (4-column desktop span)**: High-priority triage panel displaying current alerts, sensor snapshots at trigger time, and explicit Acknowledge/Resolve actions.
   - **Restrained Empty Incident State**: When zero incidents are active, displays a simple, compact neutral card:
     ```
     ACTIVE INCIDENTS 0
     No active incidents detected.
     System monitoring 2 sectors across registered edge nodes.
     Last evaluated: HH:MM:SS
     ```
     No oversized shield graphics, no marketing copy, no simulated activity.
3. **Selected Sensor Telemetry (Compact Grid)**:
   - Quick-reference tiles for Temperature, Relative Humidity, Smoke ADC, Flame State, RSSI, SNR, Sequence Number, and Last Received timestamp.
   - Strict zero-default policy: displays `N/A` or `-` when telemetry attributes are missing.
4. **Device Health (Compact Status Table)**:
   - Formatted industrial table: `DEVICE | TYPE | STATUS | LAST SEEN | LOCATION/SECTOR | SIGNAL/SEQUENCE`.
   - Semantic color-coded pill indicators (`Online`, `Stale`, `Offline`).
5. **Telemetry History (Restrained Charts & History Table)**:
   - High-contrast, clean 2D line charts for Temperature & Humidity, Smoke ADC, Flame Raw, and LoRa Signal Quality.
   - Compact paginated/scrollable historical record log.

---

## 4. Verification & Validation Status

| Verification Category | Status | Notes |
| :--- | :--- | :--- |
| **Unit & Integration Tests (`bun test`)** | **PASS** | Telemetry ingestion, security, and deduplication test suites pass. |
| **Hardware Bridge Tests (`python test_bridge.py`)** | **PASS** | Packet parser, HMAC SHA-256 signatures, deduplication, retries pass. |
| **TypeScript Compilation (`tsc --noEmit`)** | **PASS** | Zero type errors across all UI components and API routes. |
| **ESLint Static Analysis (`eslint .`)** | **PASS** | Clean lint execution. |
| **Production Build (`next build`)** | **PASS** | Clean Next.js production build output. |
| **Software Validation** | **PASS** | Map rendering, layer switching, operational layout, debouncing. |
| **Physical LoRa Validation** | **NOT YET PERFORMED** | Final hardware validation awaits field deployment with physical nodes. |

---

## 5. Security & Ingestion Preservation

All Phase 4 security and data integrity invariants remain 100% active and untouched:
- HMAC-SHA256 hardware bridge payload signing via `X-Signature-SHA256`.
- Gateway API key authentication via `X-Gateway-Key`.
- Server-side sliding-window packet deduplication (`(gateway_id, node_id, sequence_number)`).
- Replay prevention via strict 300-second timestamp drift validation.
- Zero-silent-default parser logic (missing numeric telemetry fields reject rather than default).
- Server-side incident debouncing and hysteresis thresholds.
- Supabase Service Role Key remains strictly server-side (never exposed to browser bundles).
