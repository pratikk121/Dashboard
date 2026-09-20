'use client';

import React, { useState } from 'react';
import { 
  Database, 
  Copy, 
  Check, 
  Download, 
  Table, 
  Code
} from 'lucide-react';

const FULL_SQL_DDL = `-- ==============================================================================
-- WILDFIRE COMMAND CENTER - SUPABASE POSTGRESQL SCHEMA
-- Real Physical LoRa Hardware Deployment (1-2 Node Demonstration)
-- Architecture: ESP32 Sensor Node -> SX1278 LoRa -> ESP32 Gateway -> USB Serial
--               -> Python Bridge -> Next.js API -> Supabase PostgreSQL
-- ==============================================================================

-- 1. BASE STATION GATEWAYS (Desk ESP32 Receiver connected via USB Serial)
CREATE TABLE IF NOT EXISTS gateways (
    gateway_id VARCHAR(50) PRIMARY KEY, -- e.g. 'GW-DESK-01'
    name VARCHAR(255) NOT NULL,
    description TEXT,
    latitude DECIMAL(10, 7),
    longitude DECIMAL(10, 7),
    location VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'ONLINE', -- ONLINE, OFFLINE
    last_heartbeat TIMESTAMPTZ,
    credential_hash VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. SENSOR NODES (Autonomous Solar-Powered ESP32 LoRa Transmitters)
CREATE TABLE IF NOT EXISTS sensor_nodes (
    node_id VARCHAR(50) PRIMARY KEY, -- e.g. 'NODE-DEMO-01', 'NODE-DEMO-02', 'NODE-DEMO-03'
    name VARCHAR(255) NOT NULL,
    gateway_id VARCHAR(50) REFERENCES gateways(gateway_id) ON DELETE SET NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    elevation INTEGER DEFAULT 0,
    sector VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'REGISTERED', -- REGISTERED, ONLINE, WARNING, CRITICAL, OFFLINE, INACTIVE
    battery_voltage DECIMAL(4, 2),                   -- Null until first real telemetry reading
    battery_percentage INTEGER,                      -- Null until first real telemetry reading
    last_telemetry_at TIMESTAMPTZ,                   -- Null until first real telemetry reading
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TELEMETRY (High-Frequency Time-Series Stream from LoRa Gateway)
CREATE TABLE IF NOT EXISTS telemetry (
    id BIGSERIAL PRIMARY KEY,
    node_id VARCHAR(50) NOT NULL REFERENCES sensor_nodes(node_id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(gateway_id) ON DELETE SET NULL,
    temperature DECIMAL(5, 2) NOT NULL,                           -- DHT22 Celsius
    humidity DECIMAL(5, 2) NOT NULL,                              -- DHT22 Relative Humidity %
    smoke_adc INTEGER NOT NULL,                                   -- MQ-2 Raw ADC (0 - 4095)
    flame_detected BOOLEAN NOT NULL DEFAULT FALSE,                -- IR Flame Boolean
    flame_raw INTEGER,                                            -- IR Photodiode Analog ADC (ambient 200-240, flame < 100)
    rssi DECIMAL(5, 2) DEFAULT -75.0,                             -- LoRa RSSI in dBm
    snr DECIMAL(4, 2) DEFAULT 8.0,                                -- LoRa SNR in dB
    device_timestamp TIMESTAMPTZ,                                 -- Edge device timestamp (ISO)
    device_timestamp_ms BIGINT,                                   -- Edge device monotonic timestamp (millis)
    gateway_receive_timestamp TIMESTAMPTZ,                        -- USB Gateway received timestamp (ISO)
    gateway_received_ms BIGINT,                                   -- USB Gateway monotonic received timestamp (millis)
    server_receive_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- Next.js API received timestamp
    packet_sequence INTEGER,                                      -- Packet sequence counter
    raw_payload TEXT,                                             -- Original LoRa UART line or JSON packet
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Telemetry Indexes for Time-Series, Node Lookups, and Idempotent Sequence Deduplication
CREATE INDEX IF NOT EXISTS idx_telemetry_node_created ON telemetry (node_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_created_at ON telemetry (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_gateway ON telemetry (gateway_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_telemetry_node_seq ON telemetry (node_id, packet_sequence) WHERE packet_sequence IS NOT NULL;

-- 4. INCIDENTS (Active Wildfire Detections and Alerts)
CREATE TABLE IF NOT EXISTS incidents (
    id VARCHAR(100) PRIMARY KEY,                                  -- e.g. 'INC-FLAME-171239012-1'
    node_id VARCHAR(50) NOT NULL REFERENCES sensor_nodes(node_id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(gateway_id) ON DELETE SET NULL,
    detection_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',                 -- ACTIVE, ACKNOWLEDGED, RESOLVED
    severity VARCHAR(20) NOT NULL DEFAULT 'CRITICAL',             -- CRITICAL, HIGH, MEDIUM, LOW
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    relevant_telemetry JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Incident Indexes
CREATE INDEX IF NOT EXISTS idx_incidents_status_severity ON incidents (status, severity, detection_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_node ON incidents (node_id);
CREATE INDEX IF NOT EXISTS idx_incidents_gateway ON incidents (gateway_id);
CREATE INDEX IF NOT EXISTS idx_sensor_nodes_gateway ON sensor_nodes (gateway_id);

-- 5. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE sensor_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;

-- Public read-only access (for client dashboard using anon key)
DROP POLICY IF EXISTS "Allow public read on gateways" ON gateways;
CREATE POLICY "Allow public read on gateways" ON gateways FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on sensor_nodes" ON sensor_nodes;
CREATE POLICY "Allow public read on sensor_nodes" ON sensor_nodes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on telemetry" ON telemetry;
CREATE POLICY "Allow public read on telemetry" ON telemetry FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on incidents" ON incidents;
CREATE POLICY "Allow public read on incidents" ON incidents FOR SELECT USING (true);

-- 6. AUTOMATED DATABASE TRIGGER: INCIDENT EVALUATION (With Debounce)
CREATE OR REPLACE FUNCTION fn_evaluate_telemetry_alert()
RETURNS TRIGGER AS $$
DECLARE
    v_node_name VARCHAR(255);
    v_sector VARCHAR(100);
    v_existing_active_id VARCHAR(100);
BEGIN
    SELECT name, sector INTO v_node_name, v_sector 
    FROM sensor_nodes WHERE node_id = NEW.node_id;

    -- Check if an active incident already exists for this node to prevent log flooding
    SELECT id INTO v_existing_active_id 
    FROM incidents 
    WHERE node_id = NEW.node_id AND status = 'ACTIVE' 
    LIMIT 1;

    -- 1. OPTICAL FLAME DETECTION (Highest Priority)
    IF NEW.flame_detected = true OR (NEW.flame_raw IS NOT NULL AND NEW.flame_raw < 100) THEN
        IF v_existing_active_id IS NOT NULL THEN
            UPDATE incidents 
            SET relevant_telemetry = jsonb_build_object(
                    'temperature', NEW.temperature,
                    'humidity', NEW.humidity,
                    'smoke_adc', NEW.smoke_adc,
                    'flame_detected', true,
                    'flame_raw', NEW.flame_raw,
                    'rssi', NEW.rssi
                ),
                updated_at = NOW()
            WHERE id = v_existing_active_id;
        ELSE
            INSERT INTO incidents (
                id, node_id, gateway_id, detection_timestamp, status, severity, title, message, relevant_telemetry, created_at, updated_at
            ) VALUES (
                'INC-FLAME-' || floor(extract(epoch from NOW()) * 1000)::text || '-' || NEW.node_id,
                NEW.node_id,
                NEW.gateway_id,
                NOW(),
                'ACTIVE',
                'CRITICAL',
                'OPTICAL FLAME CONFIRMED',
                'IR Photodiode detected active open flame at ' || COALESCE(v_node_name, 'Node ' || NEW.node_id) || ' (' || COALESCE(v_sector, 'Forest Sector') || ')',
                jsonb_build_object(
                    'temperature', NEW.temperature,
                    'humidity', NEW.humidity,
                    'smoke_adc', NEW.smoke_adc,
                    'flame_detected', true,
                    'flame_raw', NEW.flame_raw,
                    'rssi', NEW.rssi
                ),
                NOW(),
                NOW()
            );
        END IF;

        UPDATE sensor_nodes 
        SET status = 'CRITICAL', 
            last_telemetry_at = NEW.server_receive_timestamp,
            updated_at = NOW()
        WHERE node_id = NEW.node_id;

    -- 2. CRITICAL SMOKE DENSITY SPIKE
    ELSIF NEW.smoke_adc > 2000 THEN
        IF v_existing_active_id IS NOT NULL THEN
            UPDATE incidents 
            SET relevant_telemetry = jsonb_build_object(
                    'temperature', NEW.temperature,
                    'humidity', NEW.humidity,
                    'smoke_adc', NEW.smoke_adc,
                    'flame_detected', false,
                    'flame_raw', NEW.flame_raw,
                    'rssi', NEW.rssi
                ),
                updated_at = NOW()
            WHERE id = v_existing_active_id;
        ELSE
            INSERT INTO incidents (
                id, node_id, gateway_id, detection_timestamp, status, severity, title, message, relevant_telemetry, created_at, updated_at
            ) VALUES (
                'INC-SMOKE-' || floor(extract(epoch from NOW()) * 1000)::text || '-' || NEW.node_id,
                NEW.node_id,
                NEW.gateway_id,
                NOW(),
                'ACTIVE',
                'CRITICAL',
                'CRITICAL SMOKE DENSITY SPIKE',
                'MQ-2 particulate reading ' || NEW.smoke_adc || ' ADC exceeds critical threshold at ' || COALESCE(v_node_name, 'Node ' || NEW.node_id),
                jsonb_build_object(
                    'temperature', NEW.temperature,
                    'humidity', NEW.humidity,
                    'smoke_adc', NEW.smoke_adc,
                    'flame_detected', false,
                    'flame_raw', NEW.flame_raw,
                    'rssi', NEW.rssi
                ),
                NOW(),
                NOW()
            );
        END IF;

        UPDATE sensor_nodes 
        SET status = 'CRITICAL', 
            last_telemetry_at = NEW.server_receive_timestamp,
            updated_at = NOW()
        WHERE node_id = NEW.node_id;

    -- 3. NORMAL TELEMETRY STREAM
    ELSE
        UPDATE sensor_nodes 
        SET status = 'ONLINE',
            last_telemetry_at = NEW.server_receive_timestamp,
            updated_at = NOW()
        WHERE node_id = NEW.node_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 6b. DATABASE INTEGRITY TRIGGER: VERIFY TELEMETRY GATEWAY ASSIGNMENT
CREATE OR REPLACE FUNCTION fn_verify_telemetry_gateway()
RETURNS TRIGGER AS $$
DECLARE
    v_assigned_gw VARCHAR(50);
BEGIN
    SELECT gateway_id INTO v_assigned_gw
    FROM sensor_nodes
    WHERE node_id = NEW.node_id;

    IF v_assigned_gw IS NOT NULL AND NEW.gateway_id IS NOT NULL AND v_assigned_gw <> NEW.gateway_id THEN
        RAISE EXCEPTION 'Referential integrity violation: Telemetry gateway % does not match assigned gateway % for node %',
            NEW.gateway_id, v_assigned_gw, NEW.node_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_verify_telemetry_gateway ON telemetry;
CREATE TRIGGER trg_verify_telemetry_gateway
BEFORE INSERT ON telemetry
FOR EACH ROW
EXECUTE FUNCTION fn_verify_telemetry_gateway();

DROP TRIGGER IF EXISTS trg_evaluate_telemetry ON telemetry;
CREATE TRIGGER trg_evaluate_telemetry
AFTER INSERT ON telemetry
FOR EACH ROW
EXECUTE FUNCTION fn_evaluate_telemetry_alert();

-- 7. DEMONSTRATION SEED DATA (Physical Hardware Nodes: NODE-DEMO-01, NODE-DEMO-02)
INSERT INTO gateways (gateway_id, name, description, location, status) 
VALUES 
  ('GW-DEMO-01', 'Primary LoRa Base Station', 'ESP32 Receiver with SX1278 (433 MHz) connected to Hardware PC', 'Command Post Alpha', 'ONLINE'),
  ('GW-DESK-01', 'Command Desk USB Gateway', 'Desk ESP32 Receiver running at 115200 baud', 'Monitoring Desk Alpha', 'ONLINE')
ON CONFLICT (gateway_id) DO UPDATE SET status = 'ONLINE';

INSERT INTO sensor_nodes (node_id, name, gateway_id, latitude, longitude, elevation, sector, status, battery_voltage, battery_percentage)
VALUES 
  ('NODE-DEMO-01', 'Ridge Sensor Node 1', 'GW-DEMO-01', 37.7510, -119.5320, 1850, 'Sector 4-A (North Ridge)', 'ONLINE', 4.10, 92),
  ('NODE-DEMO-02', 'Pine Creek Node 2', 'GW-DEMO-01', 37.7460, -119.5280, 1720, 'Sector 4-B (Pine Gulch)', 'ONLINE', 3.95, 84)
ON CONFLICT (node_id) DO UPDATE SET gateway_id = EXCLUDED.gateway_id;

-- 8. SUPABASE REALTIME PUBLICATION CONFIGURATION
-- Ensure replication is enabled on supabase_realtime for live dashboard Postgres Changes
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
        -- Fallback if publication is not configured in environment
        NULL;
END $$;`;

export function SchemaViewer() {
  const [copied, setCopied] = useState(false);
  const [activeSchemaTab, setActiveSchemaTab] = useState<'tables' | 'sql'>('tables');

  const handleCopy = () => {
    navigator.clipboard.writeText(FULL_SQL_DDL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([FULL_SQL_DDL], { type: 'text/sql' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wildfire_supabase_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const tableDefinitions = [
    {
      name: 'gateways',
      desc: 'Desk Base Station ESP32 USB receiver gateways ingesting 433 MHz LoRa packets',
      cols: [
        { name: 'gateway_id', type: 'VARCHAR(50)', key: 'PK', desc: 'e.g. GW-DESK-01' },
        { name: 'name', type: 'VARCHAR(255)', key: '', desc: 'Gateway display name' },
        { name: 'description', type: 'TEXT', key: '', desc: 'Hardware & location notes' },
        { name: 'latitude', type: 'DECIMAL(10,7)', key: '', desc: 'Base station latitude' },
        { name: 'longitude', type: 'DECIMAL(10,7)', key: '', desc: 'Base station longitude' },
        { name: 'location', type: 'VARCHAR(255)', key: '', desc: 'Physical deployment location' },
        { name: 'status', type: 'VARCHAR(50)', key: '', desc: 'ONLINE, OFFLINE' },
        { name: 'last_heartbeat', type: 'TIMESTAMPTZ', key: '', desc: 'Last bridge communication timestamp' },
      ],
    },
    {
      name: 'sensor_nodes',
      desc: 'Physical solar-powered ESP32 LoRa transmitter nodes deployed in forest sectors',
      cols: [
        { name: 'node_id', type: 'INTEGER', key: 'PK', desc: 'Hardware NODE_ID (1, 2) in C++ firmware' },
        { name: 'name', type: 'VARCHAR(255)', key: '', desc: 'e.g. Ridge Sensor Node 1' },
        { name: 'gateway_id', type: 'VARCHAR(50)', key: 'FK', desc: 'References gateways.gateway_id' },
        { name: 'latitude', type: 'DECIMAL(10,7)', key: '', desc: 'Geographic latitude coordinate' },
        { name: 'longitude', type: 'DECIMAL(10,7)', key: '', desc: 'Geographic longitude coordinate' },
        { name: 'elevation', type: 'INTEGER', key: '', desc: 'Elevation in meters above sea level' },
        { name: 'sector', type: 'VARCHAR(100)', key: '', desc: 'Forest tactical sector' },
        { name: 'status', type: 'VARCHAR(50)', key: '', desc: 'ONLINE, WARNING, CRITICAL, OFFLINE' },
        { name: 'battery_voltage', type: 'DECIMAL(4,2)', key: '', desc: '3.2V - 4.2V 18650 Li-ion cell' },
        { name: 'last_telemetry_at', type: 'TIMESTAMPTZ', key: '', desc: 'UTC timestamp of last received packet' },
      ],
    },
    {
      name: 'telemetry',
      desc: 'High-frequency time-series table storing real-time LoRa environmental readings',
      cols: [
        { name: 'id', type: 'BIGSERIAL', key: 'PK', desc: 'Monotonically increasing sequence ID' },
        { name: 'node_id', type: 'INTEGER', key: 'FK', desc: 'References sensor_nodes.node_id' },
        { name: 'gateway_id', type: 'VARCHAR(50)', key: 'FK', desc: 'References gateways.gateway_id' },
        { name: 'temperature', type: 'DECIMAL(5,2)', key: '', desc: 'DHT22 Celsius temperature' },
        { name: 'humidity', type: 'DECIMAL(5,2)', key: '', desc: 'DHT22 Relative humidity %' },
        { name: 'smoke_adc', type: 'INTEGER', key: '', desc: 'Raw analog MQ-2 value (0 - 4095)' },
        { name: 'flame_detected', type: 'BOOLEAN', key: '', desc: 'Evaluated optical flame boolean' },
        { name: 'flame_raw', type: 'INTEGER', key: '', desc: 'IR Photodiode analog ADC value' },
        { name: 'rssi', type: 'DECIMAL(5,2)', key: '', desc: 'LoRa RSSI signal power in dBm' },
        { name: 'snr', type: 'DECIMAL(4,2)', key: '', desc: 'LoRa SNR signal to noise ratio' },
        { name: 'device_timestamp', type: 'TIMESTAMPTZ', key: '', desc: 'Timestamp from edge sensor node' },
        { name: 'gateway_receive_timestamp', type: 'TIMESTAMPTZ', key: '', desc: 'Timestamp when gateway received packet' },
        { name: 'server_receive_timestamp', type: 'TIMESTAMPTZ', key: 'IDX', desc: 'Timestamp when API received POST' },
        { name: 'raw_payload', type: 'TEXT', key: '', desc: 'Original UART LoRa line payload' },
      ],
    },
    {
      name: 'incidents',
      desc: 'Active wildfire detections, optical flame alerts, and dispatch status',
      cols: [
        { name: 'id', type: 'VARCHAR(100)', key: 'PK', desc: 'e.g. INC-FLAME-171239012-1' },
        { name: 'node_id', type: 'INTEGER', key: 'FK', desc: 'Originating sensor node' },
        { name: 'gateway_id', type: 'VARCHAR(50)', key: 'FK', desc: 'Receiving gateway' },
        { name: 'detection_timestamp', type: 'TIMESTAMPTZ', key: 'IDX', desc: 'Trigger timestamp' },
        { name: 'status', type: 'VARCHAR(30)', key: 'IDX', desc: 'ACTIVE, ACKNOWLEDGED, RESOLVED' },
        { name: 'severity', type: 'VARCHAR(20)', key: '', desc: 'CRITICAL, HIGH, MEDIUM, LOW' },
        { name: 'title', type: 'VARCHAR(255)', key: '', desc: 'Incident headline' },
        { name: 'message', type: 'TEXT', key: '', desc: 'Detailed incident alert message' },
        { name: 'relevant_telemetry', type: 'JSONB', key: '', desc: 'Sensor snapshot at time of trigger' },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-900">
              Supabase PostgreSQL Schema Architecture
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Authoritative relational schema for Gateways, Sensor Nodes, Time-series Telemetry, and Incident Triggers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded border border-slate-200 text-xs">
            <button
              onClick={() => setActiveSchemaTab('tables')}
              className={`px-3 py-1.5 rounded transition-colors font-medium ${
                activeSchemaTab === 'tables' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Relational Tables
            </button>
            <button
              onClick={() => setActiveSchemaTab('sql')}
              className={`px-3 py-1.5 rounded transition-colors font-medium ${
                activeSchemaTab === 'sql' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              SQL DDL Script
            </button>
          </div>

          <button
            id="btn-copy-full-sql"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 border border-slate-300 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            <span>{copied ? 'Copied!' : 'Copy SQL'}</span>
          </button>

          <button
            id="btn-download-sql"
            onClick={handleDownload}
            className="px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>schema.sql</span>
          </button>
        </div>
      </div>

      {activeSchemaTab === 'tables' ? (
        <div className="space-y-4">
          {tableDefinitions.map((tbl) => (
            <div key={tbl.name} className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-3">
                <div className="flex items-center gap-2">
                  <Table className="w-4 h-4 text-slate-700" />
                  <h3 className="text-sm font-semibold font-mono text-slate-900">
                    {tbl.name}
                  </h3>
                </div>
                <span className="text-xs text-slate-500">{tbl.desc}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Column Name</th>
                      <th className="py-2 px-3 font-semibold">Data Type</th>
                      <th className="py-2 px-3 font-semibold">Key / Index</th>
                      <th className="py-2 px-3 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {tbl.cols.map((col) => (
                      <tr key={col.name} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono font-medium text-slate-900">
                          {col.name}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600">{col.type}</td>
                        <td className="py-2 px-3 font-mono">
                          {col.key && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[10px]">
                              {col.key}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{col.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-slate-700" />
              <span className="text-xs font-semibold text-slate-900">PostgreSQL DDL Definition (schema.sql)</span>
            </div>
          </div>
          <pre className="p-4 bg-slate-900 rounded text-slate-100 font-mono text-xs overflow-x-auto max-h-[600px] border border-slate-800">
            <code>{FULL_SQL_DDL}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
