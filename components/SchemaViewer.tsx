'use client';

import React, { useState } from 'react';
import { 
  Database, 
  Copy, 
  Check, 
  Download, 
  Table, 
  Key, 
  ShieldCheck, 
  Zap,
  Layers,
  Code
} from 'lucide-react';

const FULL_SQL_DDL = `-- ==============================================================================
-- WILDFIRE COMMAND CENTER - ENTERPRISE POSTGRESQL / SUPABASE DATABASE SCHEMA
-- Multi-Tenant IoT Edge Telemetry & Real-Time Wildfire Incident Detection
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ORGANIZATIONS (Multi-Tenant)
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    district_code VARCHAR(50),
    contact_email VARCHAR(255) NOT NULL,
    emergency_dispatch_phone VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. GATEWAYS (Base Station USB Receivers at Monitoring Desks)
CREATE TABLE IF NOT EXISTS gateways (
    id VARCHAR(50) PRIMARY KEY, -- 'GW-DESK-01'
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    serial_port VARCHAR(50) DEFAULT '/dev/ttyUSB0',
    baud_rate INTEGER DEFAULT 115200,
    api_key_hash VARCHAR(255) NOT NULL,
    status VARCHAR(50) DEFAULT 'ONLINE',
    last_heartbeat TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. REMOTE EDGE NODES (Solar ESP32 LoRa 433 MHz Transmitters)
CREATE TABLE IF NOT EXISTS edge_nodes (
    id SERIAL PRIMARY KEY, -- NODE_ID 1, 2, 3...
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(id) ON DELETE SET NULL,
    node_key VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    sector VARCHAR(100) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    elevation_meters INTEGER DEFAULT 0,
    
    -- Hardware Pinout Mappings
    dht_pin INTEGER DEFAULT 27,        -- GPIO 27 (1-Wire DHT22)
    mq2_pin INTEGER DEFAULT 34,        -- GPIO 34 (Analog ADC1_CH6 MQ-2)
    flame_pin INTEGER DEFAULT 35,      -- GPIO 35 (Analog ADC1_CH7 IR Flame)
    lora_freq_mhz DECIMAL(5, 2) DEFAULT 433.00,
    lora_spreading_factor INTEGER DEFAULT 10,
    
    -- Power Bus & Calibrations
    battery_voltage DECIMAL(4, 2) DEFAULT 4.0,
    battery_percentage INTEGER DEFAULT 90,
    solar_charging BOOLEAN DEFAULT TRUE,
    smoke_baseline_adc INTEGER DEFAULT 1385,
    smoke_warning_adc INTEGER DEFAULT 1600,
    smoke_critical_adc INTEGER DEFAULT 2200,
    flame_threshold_adc INTEGER DEFAULT 100,
    
    status VARCHAR(50) DEFAULT 'ONLINE',
    last_telemetry_at TIMESTAMPTZ,
    firmware_version VARCHAR(50) DEFAULT 'v1.4.2-lora433',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TELEMETRY READINGS (High-Frequency Time-Series Stream)
CREATE TABLE IF NOT EXISTS telemetry_readings (
    id BIGSERIAL PRIMARY KEY,
    node_id INTEGER NOT NULL REFERENCES edge_nodes(id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    temperature DECIMAL(5, 2) NOT NULL, -- Celsius
    humidity DECIMAL(5, 2) NOT NULL,    -- % Relative Humidity
    smoke_adc INTEGER NOT NULL,          -- MQ-2 Raw ADC (0-4095)
    flame_detected BOOLEAN NOT NULL,    -- Evaluated Optical Flame Boolean
    flame_raw INTEGER NOT NULL,          -- IR Photodiode Analog ADC
    rssi_dbm DECIMAL(5, 2) DEFAULT -78.0, -- LoRa RSSI
    snr_db DECIMAL(4, 2) DEFAULT 8.5,     -- LoRa SNR
    battery_volts DECIMAL(4, 2),        -- 18650 Cell Voltage
    raw_payload TEXT NOT NULL           -- "1,28.4,45.2,1390,0"
);

CREATE INDEX IF NOT EXISTS idx_telemetry_node_time ON telemetry_readings (node_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_recorded_at ON telemetry_readings (recorded_at DESC);

-- 5. INCIDENT ALERTS & DISPATCH ACTIONS
CREATE TABLE IF NOT EXISTS incident_alerts (
    id VARCHAR(100) PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES edge_nodes(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'FLAME_DETECTED', 'SMOKE_SPIKE', 'HIGH_TEMPERATURE'
    severity VARCHAR(20) NOT NULL, -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by VARCHAR(255),
    resolved_at TIMESTAMPTZ,
    resolved_by VARCHAR(255),
    sensor_snapshot JSONB NOT NULL
);

-- 6. SUPABASE ROW LEVEL SECURITY (RLS)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE edge_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_alerts ENABLE ROW LEVEL SECURITY;`;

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
    a.download = 'wildfire_command_center_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const tableDefinitions = [
    {
      name: 'organizations',
      desc: 'Multi-tenant forest monitoring districts (e.g. Sierra National Forest, Yosemite District)',
      cols: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'Unique tenant identifier' },
        { name: 'name', type: 'VARCHAR(255)', key: '', desc: 'District or park authority name' },
        { name: 'slug', type: 'VARCHAR(100)', key: 'UQ', desc: 'Tenant URL slug' },
        { name: 'emergency_dispatch_phone', type: 'VARCHAR(50)', key: '', desc: 'Direct radio / phone dispatch' },
      ],
    },
    {
      name: 'gateways',
      desc: 'Base Station ESP32 USB desk gateways receiving 433 MHz LoRa packets',
      cols: [
        { name: 'id', type: 'VARCHAR(50)', key: 'PK', desc: 'e.g. GW-DESK-01' },
        { name: 'organization_id', type: 'UUID', key: 'FK', desc: 'References organizations.id' },
        { name: 'serial_port', type: 'VARCHAR(50)', key: '', desc: '/dev/ttyUSB0 or COM3' },
        { name: 'baud_rate', type: 'INTEGER', key: '', desc: '115200' },
        { name: 'status', type: 'VARCHAR(50)', key: '', desc: 'ONLINE, OFFLINE' },
      ],
    },
    {
      name: 'edge_nodes',
      desc: 'Solar-powered remote ESP32 LoRa transmitter nodes deployed in forest sectors',
      cols: [
        { name: 'id', type: 'SERIAL', key: 'PK', desc: 'Matches NODE_ID in C++ firmware' },
        { name: 'node_key', type: 'VARCHAR(50)', key: 'UQ', desc: 'NODE-01, NODE-02...' },
        { name: 'sector', type: 'VARCHAR(100)', key: '', desc: 'Forest tactical sector' },
        { name: 'dht_pin', type: 'INTEGER', key: '', desc: 'GPIO 27 (DHT22 Digital)' },
        { name: 'mq2_pin', type: 'INTEGER', key: '', desc: 'GPIO 34 (MQ-2 ADC1_CH6)' },
        { name: 'flame_pin', type: 'INTEGER', key: '', desc: 'GPIO 35 (IR Flame ADC1_CH7)' },
        { name: 'smoke_baseline_adc', type: 'INTEGER', key: '', desc: '~1385 ADC clean air' },
        { name: 'flame_threshold_adc', type: 'INTEGER', key: '', desc: '< 100 ADC triggers fire alarm' },
      ],
    },
    {
      name: 'telemetry_readings',
      desc: 'High-frequency time-series table storing real-time LoRa environmental readings',
      cols: [
        { name: 'id', type: 'BIGSERIAL', key: 'PK', desc: 'Monotonically increasing sequence' },
        { name: 'node_id', type: 'INTEGER', key: 'FK', desc: 'References edge_nodes.id' },
        { name: 'recorded_at', type: 'TIMESTAMPTZ', key: 'IDX', desc: 'UTC ingestion timestamp' },
        { name: 'temperature', type: 'DECIMAL(5,2)', key: '', desc: 'Celsius from DHT22' },
        { name: 'humidity', type: 'DECIMAL(5,2)', key: '', desc: '% from DHT22' },
        { name: 'smoke_adc', type: 'INTEGER', key: '', desc: 'Raw analog MQ-2 value' },
        { name: 'flame_detected', type: 'BOOLEAN', key: '', desc: 'Optical flame trigger flag' },
        { name: 'flame_raw', type: 'INTEGER', key: '', desc: 'IR Photodiode analog ADC' },
        { name: 'rssi_dbm', type: 'DECIMAL(5,2)', key: '', desc: 'LoRa RSSI signal power' },
        { name: 'raw_payload', type: 'TEXT', key: '', desc: 'Original UART CSV/JSON payload' },
      ],
    },
    {
      name: 'incident_alerts',
      desc: 'Wildfire incidents and emergency dispatch tracking',
      cols: [
        { name: 'id', type: 'VARCHAR(100)', key: 'PK', desc: 'ALT-FLAME-171239012-1' },
        { name: 'node_id', type: 'INTEGER', key: 'FK', desc: 'Originating edge node' },
        { name: 'type', type: 'VARCHAR(50)', key: '', desc: 'FLAME_DETECTED, SMOKE_SPIKE' },
        { name: 'severity', type: 'VARCHAR(20)', key: '', desc: 'CRITICAL, HIGH, MEDIUM' },
        { name: 'status', type: 'VARCHAR(30)', key: '', desc: 'ACTIVE, ACKNOWLEDGED, RESOLVED' },
        { name: 'sensor_snapshot', type: 'JSONB', key: '', desc: 'Frozen reading values at trigger' },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">
              PostgreSQL / Supabase Database Architecture
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Production relational schema designed for multi-tenant isolation, high-rate time-series ingestion, and automated incident generation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono">
            <button
              onClick={() => setActiveSchemaTab('tables')}
              className={`px-3 py-1.5 rounded transition-colors ${
                activeSchemaTab === 'tables' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Relational Tables
            </button>
            <button
              onClick={() => setActiveSchemaTab('sql')}
              className={`px-3 py-1.5 rounded transition-colors ${
                activeSchemaTab === 'sql' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              SQL DDL Script
            </button>
          </div>

          <button
            id="btn-copy-full-sql"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'COPIED!' : 'Copy SQL'}</span>
          </button>

          <button
            id="btn-download-sql"
            onClick={handleDownload}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>schema.sql</span>
          </button>
        </div>
      </div>

      {activeSchemaTab === 'tables' ? (
        <div className="space-y-4">
          {tableDefinitions.map((tbl) => (
            <div key={tbl.name} className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <Table className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold font-mono text-white">
                    {tbl.name}
                  </h3>
                </div>
                <span className="text-xs text-slate-400 font-mono">{tbl.desc}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Column Name</th>
                      <th className="py-2 px-3">Data Type</th>
                      <th className="py-2 px-3">Key / Index</th>
                      <th className="py-2 px-3">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {tbl.cols.map((col) => (
                      <tr key={col.name} className="hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-semibold text-amber-400">
                          {col.name}
                        </td>
                        <td className="py-2 px-3 text-cyan-400">{col.type}</td>
                        <td className="py-2 px-3">
                          {col.key && (
                            <span className="px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-slate-300 font-bold text-[10px]">
                              {col.key}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-400">{col.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-mono font-bold text-slate-300">PostgreSQL DDL Definition (schema.sql)</span>
            </div>
          </div>
          <pre className="p-4 bg-slate-950 rounded-lg text-emerald-400 font-mono text-xs overflow-x-auto max-h-[600px] border border-slate-800">
            <code>{FULL_SQL_DDL}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
