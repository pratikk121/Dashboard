# Phase 5 — Realtime Operations Dashboard & UI Overhaul

## 1. Executive Summary & Architecture

In Phase 5, the Devlogic Systems Wildfire Detection Dashboard was converted from an initial prototype with simulated controls into a professional, real-time emergency operations and GIS monitoring interface.

The authoritative hardware pipeline remains:
```
[ESP32 SENSOR NODE]
        │
        ▼ (433 MHz LoRa RF / SX1278)
[ESP32 GATEWAY]
        │
        ▼ (USB Serial UART @ 115200 baud)
[PYTHON BRIDGE (bridge.py)]
        │
        ▼ (HTTPS POST with Bearer Token / x-api-key)
[NEXT.JS API (/api/telemetry)]
        │
        ▼ (PostgreSQL Ingestion & Incident Trigger Evaluation)
[SUPABASE POSTGRESQL (telemetry, incidents, gateways, sensor_nodes)]
        │
        ▼ (Supabase Realtime / Postgres Changes)
[OPERATOR DASHBOARD (Next.js React Client)]
```

The browser is strictly read-only with respect to telemetry. All mock simulators, synthetic telemetry buttons (`+ Packet`, `Auto RX (2s)`, `Trigger Fire Test`), and synthetic fallback sensor values have been removed.

---

## 2. Supabase Realtime Mechanism & Subscribed Events

### Architecture Strategy: Initial Fetch + Postgres Changes
1. **Initial Hydration**:
   On mount, `useRealtimeDashboard` initiates parallel HTTP GET requests to `/api/nodes`, `/api/gateways`, `/api/telemetry?limit=80`, and `/api/alerts` to establish the baseline fleet state.
2. **Postgres Changes Replication**:
   The browser establishes a single persistent Supabase Realtime channel (`wildfire-dashboard-realtime`) subscribing strictly to relevant database events:

| Table | Event | Payload Action | UI Effect |
|---|---|---|---|
| `telemetry` | `INSERT` | New physical reading ingested | Deduplicates by `(node_id, packet_sequence)`, updates `telemetry` buffer (capped at 100 entries), updates node's `lastTelemetryAt` and status. |
| `incidents` | `INSERT` | New incident created by DB trigger | Prepends to `alerts` state, triggers emergency siren sound if `severity === 'CRITICAL'`. |
| `incidents` | `UPDATE` | Incident status changed or debounced snapshot updated | Modifies existing incident in-place; updates `sensorSnapshot` without duplicating incident rows. |
| `sensor_nodes`| `UPDATE` | Node metadata or battery updated | Updates node record, sector, coordinates, or online status. |
| `gateways` | `UPDATE` | Gateway heartbeat or status changed | Updates gateway status and heartbeat timestamp. |

3. **Cleanup & Reconnect**:
   - On component unmount, `supabase.removeChannel(channel)` unsubscribes and tears down WebSocket connections, preventing memory leaks and duplicate subscriptions.
   - Handles `SUBSCRIBED` (connected), `CHANNEL_ERROR` (error), `TIMED_OUT` (reconnecting), and `CLOSED` (disconnected) states.

---

## 3. Database Publication Requirements

In Supabase PostgreSQL, tables must be explicitly assigned to the `supabase_realtime` publication to enable replication to clients. The following idempotent DDL is included in `lib/schema.sql`:

```sql
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'telemetry'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE telemetry;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'incidents'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE incidents;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'gateways'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE gateways;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'sensor_nodes'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE sensor_nodes;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;
```

---

## 4. Stale-Device Thresholds & Health States

In this 1–2 node hardware demonstration, nodes transmit every 5 to 10 seconds. Device health is dynamically evaluated using time-based staleness:

| State | Elapsed Time ($t$) | Visual Representation | Operational Meaning |
|---|---|---|---|
| **ACTIVE / RECENT** | $t \le 30\text{ seconds}$ | Green dot / Emerald badge | Node or gateway is actively transmitting telemetry or heartbeats. |
| **STALE** | $30\text{s} < t \le 90\text{s}$ | Amber dot / Amber badge | Telemetry delayed; possible packet loss, interference, or sleep interval. |
| **OFFLINE / UNKNOWN** | $t > 90\text{s}$ or no data | Gray dot / Dark slate badge | Node or gateway has stopped reporting; requires physical inspection. |

---

## 5. Latency Definitions & Timestamp Semantics

The dashboard displays three distinct timestamp metrics to preserve scientific integrity:

1. **Server Ingestion Timestamp (`server_receive_timestamp` / `created_at`)**:
   Absolute wall-clock time (ISO 8601 UTC) recorded by the Next.js server when the packet was received from the Python bridge. Used for time-series charts and sorting.
2. **Gateway Monotonic Uptime (`gateway_received_ms`)**:
   Milliseconds since ESP32 gateway boot when the SX1278 LoRa radio finished packet reception.
3. **Node Monotonic Uptime (`device_timestamp_ms`)**:
   Milliseconds since ESP32 sensor node boot (`millis()`).
4. **Latency Honesty**:
   The dashboard explicitly labels these as distinct clocks rather than claiming end-to-end millisecond synchronization between unsynchronized microcontrollers and cloud servers.

---

## 6. Client vs. Server Key Separation & Security

| Variable | Scope | Target Runtime | Exposed to Browser? |
|---|---|---|---|
| `GATEWAY_API_KEY` | Server-Only | Node.js API (`/api/telemetry`) | **NO** (Fail-closed on server) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-Only | Node.js Service Layer (`lib/db/service.ts`) | **NO** |
| `SUPABASE_URL` | Server-Only | Node.js Server Client (`lib/supabase/server.ts`) | **NO** |
| `NEXT_PUBLIC_SUPABASE_URL` | Client-Safe | Browser Client (`lib/supabase/client.ts`) | **YES** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client-Safe | Browser Client (`lib/supabase/client.ts`) | **YES** (Subject to RLS read-only policies) |

* The browser client strictly uses `NEXT_PUBLIC_` variables and can only perform `SELECT` queries governed by RLS policies (`Allow public read on telemetry, incidents, gateways, sensor_nodes`).
* The browser client cannot insert or update telemetry directly in Supabase.

---

## 7. Operator Dashboard Information Hierarchy

The layout is unified into a high-density, professional Emergency Operations Center layout:

```
┌────────────────────────────────────────────────────────────────────────┐
│ HEADER: System Status | Last Telemetry | Gateways | Nodes | Incidents  │
├──────────────────────────────────────┬─────────────────────────────────┤
│ PRIMARY GIS MAP (Leaflet CartoDB)    │ ACTIVE INCIDENTS & ALARMS PANEL │
│ • Gateways (Base stations)           │ • Immediate critical fire alert │
│ • Registered Sensor Nodes (Lat/Lng)  │ • Sensor snapshot (Temp/Hum/    │
│ • Active Fire perimeter rings        │   Smoke/Flame ADC/Signal)       │
│ • Interactive operational popups     │ • Acknowledge & Resolve buttons │
├──────────────────────────────────────┴─────────────────────────────────┤
│ LIVE TELEMETRY & PHYSICAL SENSOR GAUGES (Selected Node)                │
│ • Temperature (°C) • Humidity (%) • MQ-2 Smoke ADC • Optical Flame Raw │
│ • LoRa RF Signal (RSSI/SNR) • Sequence Counter • Timestamp Trace       │
├────────────────────────────────────────────────────────────────────────┤
│ NETWORK & HARDWARE FLEET STATUS                                        │
│ • Gateways status & last heartbeat                                     │
│ • Sensor Nodes status, last sequence, last signal, and staleness state │
├────────────────────────────────────────────────────────────────────────┤
│ HISTORICAL TELEMETRY CHARTS & INGESTION LOG (Recharts)                 │
│ • Temperature & Humidity • Smoke ADC • Flame Raw • LoRa RSSI/SNR       │
│ • Searchable Authoritative Ingestion Table • CSV & JSON Export         │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 8. Test Execution & Verification

| Test Suite | Framework | Total Tests | Result |
|---|---|---|---|
| `tests/realtime_dashboard.test.ts` | `bun test` | 12 | **PASS** |
| `tests/telemetry_pipeline.test.ts` | `bun test` | 25 | **PASS** |
| `bridge/test_bridge.py` | Python 3.12 `unittest` | 23 | **PASS** |
| TypeScript Check (`tsc --noEmit`) | `bunx tsc` | Entire Project | **PASS** (0 errors) |
| ESLint Validation (`eslint .`) | `eslint` | Entire Project | **PASS** (0 errors) |
| Next.js Production Build (`next build`) | Next.js 15 | 10 static / dynamic routes | **PASS** (0 errors) |

---

## 9. Physical Telemetry Validation Status

> [!NOTE]
> **Validation Status**:
> * **Software Realtime Pipeline & Invariant Validation**: **PASS**
> * **Physical LoRa Radio Transmission Validation**: **NOT YET PERFORMED** (Requires physical ESP32 node powered and physical ESP32 gateway connected via USB serial COM port).
