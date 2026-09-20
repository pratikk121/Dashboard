# Architectural Specification: Multi-Hop LoRa Swarming Mesh Network

## Executive Summary

In remote mountainous forests, deep canyons, and dense timber, direct line-of-sight between an edge sensor node and a base station gateway is not always possible. 

The **Swarming Mesh Concept** upgrades the standard star-topology network into a self-healing, multi-hop mesh. Nodes situated in valleys or RF shadow zones broadcast packets to neighboring intermediate nodes, which automatically repeat and forward the telemetry toward the nearest gateway station.

---

## 1. Multi-Hop Swarm Architecture

```text
[Dead Zone Node C] (In Deep Canyon)
       │
       │ Hop 1 (Short range LoRa 433 MHz)
       ▼
[Repeater Node B] (On Ridge Line)
       │
       │ Hop 2 (Line of Sight LoRa 433 MHz)
       ▼
[Base Station Gateway A]
       │
       │ Direct Ingestion (USB Serial ──> Bridge)
       ▼
[Supabase Cloud Database]
       │
       ▼
[Wildfire EOC Dashboard]
  - Renders multi-hop link: Node C ──(Hop 1)──> Node B ──(Hop 2)──> Gateway A
```

---

## 2. Swarm Packet Framing Specification

To support multi-hop relaying without losing origin identity or sensor fidelity, packets carry lightweight mesh headers:

```json
{
  "protocol": "LORA_SWARM_V1",
  "origin_node_id": "NODE-CANYON-01",
  "packet_sequence": 142,
  "hop_count": 1,
  "max_hops": 3,
  "relayed_by": "NODE-RIDGE-02",
  "route_path": ["NODE-CANYON-01", "NODE-RIDGE-02"],
  "payload": {
    "temperature": 29.4,
    "humidity": 31.2,
    "smoke_adc": 1420,
    "flame_raw": 230,
    "flame_alert": false,
    "timestamp_ms": 384020
  }
}
```

### Field Definitions:
- `origin_node_id`: The physical node where the sensors took the reading.
- `packet_sequence`: Monotonically increasing sequence number from the origin node.
- `hop_count`: Incremented by `+1` at each relay hop (starts at `0`).
- `max_hops`: Time-To-Live (TTL) limit (default: `3`).
- `relayed_by`: Node ID of the intermediate peer that re-broadcast the packet.
- `route_path`: Ordered list of nodes traversed by the packet.

---

## 3. Loop Prevention & Collision Avoidance (Swarm Rules)

To prevent broadcast storms, infinite loops, and RF channel collisions, repeating nodes enforce three algorithms:

### Rule 1: Hop-Count Limit (TTL = 3)
When an edge node receives a packet over LoRa:
```cpp
if (packet.hop_count >= MAX_HOPS) {
    // Drop packet silently; maximum range reached
    return;
}
packet.hop_count++;
```

### Rule 2: Duplicate Suppression Ring Buffer (Seen-Packet Cache)
Each ESP32 node maintains a small in-memory ring buffer of the last 32 unique packet signatures:
```cpp
struct SeenPacket {
    char origin_node[16];
    uint32_t sequence;
};
SeenPacket seen_cache[32];
```
If a node receives a packet whose `(origin_node_id, sequence)` already exists in `seen_cache`:
- The packet is dropped immediately.
- This guarantees that packets echoing back from other neighbors never bounce indefinitely.

### Rule 3: Randomized CSMA Backoff Jitter
If Node C transmits, and both Node B and Node D hear the transmission:
- If both re-broadcast immediately, their RF signals collide at the exact same microsecond, corrupting both packets at the Gateway.
- **Solution**: Each relay node waits a random jitter delay before transmitting:
  $$\text{Delay} = \text{random}(100\text{ ms}, 350\text{ ms})$$
- The node performs a Carrier Activity Detection (CAD) check. If the frequency is currently busy, it backs off for an additional 150 ms.

---

## 4. Database & Dashboard Visualization Roadmap

### Database Schema Additions (`lib/schema.sql`)
When swarm firmware is deployed in the future, the `telemetry` table accepts:
```sql
ALTER TABLE telemetry ADD COLUMN IF NOT EXISTS hop_count INTEGER DEFAULT 0;
ALTER TABLE telemetry ADD COLUMN IF NOT EXISTS relayed_by VARCHAR(50) DEFAULT NULL;
ALTER TABLE telemetry ADD COLUMN IF NOT EXISTS route_path TEXT[] DEFAULT NULL;
```

### Dashboard Tactical Visualization (`OperatorMap.tsx`)
On the workstation GIS map:
- Direct packets are rendered with a standard link indicator.
- Relayed packets draw a **tactical dotted mesh link** between the origin node and the repeating node, and a solid link to the gateway.
- In `LiveTelemetryPanel.tsx`, the Link Quality card reports:
  `LoRa Link: 2-Hop Swarm via NODE-RIDGE-02 (Hop 1 of 3)`.

---

## 5. Implementation Status
- **Phase**: Conceptual Architecture & Protocol Specification (Drafted).
- **Scheduled Implementation**: Post initial multi-station single-hop deployment.
- **Hardware Compatibility**: 100% compatible with existing ESP32 DevKit V1 and Semtech SX1278 Ra-02 transceivers without requiring additional hardware.
