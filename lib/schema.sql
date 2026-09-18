-- ==============================================================================
-- WILDFIRE COMMAND CENTER - ENTERPRISE POSTGRESQL / SUPABASE DATABASE SCHEMA
-- Multi-Tenant IoT Edge Telemetry & Real-Time Wildfire Incident Detection
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. TENANTS / ORGANIZATIONS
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

-- 3. BASE STATION GATEWAYS (USB ESP32 Receiver Desk Gateways)
CREATE TABLE IF NOT EXISTS gateways (
    id VARCHAR(50) PRIMARY KEY, -- e.g. 'GW-DESK-01'
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    location_description TEXT,
    serial_port VARCHAR(50) DEFAULT '/dev/ttyUSB0',
    baud_rate INTEGER DEFAULT 115200,
    api_key_hash VARCHAR(255) NOT NULL,
    status VARCHAR(50) DEFAULT 'ONLINE', -- ONLINE, OFFLINE, DEGRADED
    last_heartbeat TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. REMOTE EDGE NODES (Solar-Powered LoRa Transmitters)
CREATE TABLE IF NOT EXISTS edge_nodes (
    id SERIAL PRIMARY KEY, -- Hardware NODE_ID in C++ firmware
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(id) ON DELETE SET NULL,
    node_key VARCHAR(50) UNIQUE NOT NULL, -- e.g. 'NODE-01'
    name VARCHAR(255) NOT NULL,
    sector VARCHAR(100) NOT NULL, -- e.g. 'Sector 4-B (North Ridge)'
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    elevation_meters INTEGER DEFAULT 0,
    
    -- Hardware Pinout Configurations
    dht_pin INTEGER DEFAULT 27,        -- 1-Wire Digital Bus (GPIO 27)
    mq2_pin INTEGER DEFAULT 34,        -- Analog Input ADC1_CH6 (GPIO 34)
    flame_pin INTEGER DEFAULT 35,      -- Analog Input ADC1_CH7 (GPIO 35)
    lora_freq_mhz DECIMAL(5, 2) DEFAULT 433.00,
    lora_spreading_factor INTEGER DEFAULT 10,
    lora_bandwidth_khz DECIMAL(6, 2) DEFAULT 125.00,
    
    -- Power Bus & Thresholds
    battery_voltage DECIMAL(4, 2) DEFAULT 4.0,
    battery_percentage INTEGER DEFAULT 90,
    solar_charging BOOLEAN DEFAULT TRUE,
    smoke_baseline_adc INTEGER DEFAULT 1385,
    smoke_warning_adc INTEGER DEFAULT 1600,
    smoke_critical_adc INTEGER DEFAULT 2200,
    flame_threshold_adc INTEGER DEFAULT 100,
    
    status VARCHAR(50) DEFAULT 'ONLINE', -- ONLINE, WARNING, CRITICAL, OFFLINE
    last_telemetry_at TIMESTAMPTZ,
    firmware_version VARCHAR(50) DEFAULT 'v1.4.2-lora433',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. HIGH-FREQUENCY TIME-SERIES TELEMETRY READINGS
CREATE TABLE IF NOT EXISTS telemetry_readings (
    id BIGSERIAL PRIMARY KEY,
    node_id INTEGER NOT NULL REFERENCES edge_nodes(id) ON DELETE CASCADE,
    gateway_id VARCHAR(50) REFERENCES gateways(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    temperature DECIMAL(5, 2) NOT NULL, -- Celsius from DHT22
    humidity DECIMAL(5, 2) NOT NULL,    -- % from DHT22
    smoke_adc INTEGER NOT NULL,          -- MQ-2 raw ADC (0-4095)
    flame_detected BOOLEAN NOT NULL,    -- Evaluated optical flame boolean
    flame_raw INTEGER NOT NULL,          -- IR Photodiode analog ADC
    rssi_dbm DECIMAL(5, 2) DEFAULT -78.0, -- LoRa Received Signal Strength Indicator
    snr_db DECIMAL(4, 2) DEFAULT 8.5,     -- LoRa Signal to Noise Ratio
    battery_volts DECIMAL(4, 2),        -- 18650 cell voltage
    raw_payload TEXT NOT NULL           -- "1,28.4,45.2,1390,0"
);

-- Performance Indexes for Real-Time Querying & Time-Series Graphing
CREATE INDEX IF NOT EXISTS idx_telemetry_node_time ON telemetry_readings (node_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_recorded_at ON telemetry_readings (recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_flame_smoke ON telemetry_readings (flame_detected, smoke_adc);

-- 6. INCIDENT ALERTS & DISPATCH
CREATE TABLE IF NOT EXISTS incident_alerts (
    id VARCHAR(100) PRIMARY KEY, -- e.g. 'ALT-FLAME-171239012-1'
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES edge_nodes(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'FLAME_DETECTED', 'SMOKE_SPIKE', 'HIGH_TEMPERATURE', etc.
    severity VARCHAR(20) NOT NULL, -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by VARCHAR(255),
    resolved_at TIMESTAMPTZ,
    resolved_by VARCHAR(255),
    dispatch_notes TEXT,
    sensor_snapshot JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_status_severity ON incident_alerts (status, severity, triggered_at DESC);

-- 7. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    actor VARCHAR(255) NOT NULL,
    action VARCHAR(100) NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. ROW LEVEL SECURITY (RLS) POLICIES FOR SUPABASE
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE edge_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_alerts ENABLE ROW LEVEL SECURITY;

-- Sample read policy for authenticated users
CREATE POLICY "Allow authenticated read on telemetry" 
ON telemetry_readings FOR SELECT 
TO authenticated 
USING (true);

-- 9. AUTOMATED TRIGGER: EVALUATE INGESTION FOR INCIDENTS
CREATE OR REPLACE FUNCTION fn_evaluate_telemetry_alert()
RETURNS TRIGGER AS $$
DECLARE
    v_org_id UUID;
    v_node_name VARCHAR(255);
    v_sector VARCHAR(100);
BEGIN
    SELECT organization_id, name, sector INTO v_org_id, v_node_name, v_sector 
    FROM edge_nodes WHERE id = NEW.node_id;

    -- Trigger optical flame incident if flame_detected is true OR flame_raw < 100
    IF NEW.flame_detected = true OR NEW.flame_raw < 100 THEN
        INSERT INTO incident_alerts (
            id, organization_id, node_id, type, severity, title, message, status, triggered_at, sensor_snapshot
        ) VALUES (
            'ALT-FLAME-' || floor(extract(epoch from NOW()) * 1000)::text || '-' || NEW.node_id::text,
            v_org_id,
            NEW.node_id,
            'FLAME_DETECTED',
            'CRITICAL',
            'OPTICAL FLAME CONFIRMED',
            'IR Photodiode detected active open flame at ' || v_node_name || ' (' || v_sector || ')',
            'ACTIVE',
            NOW(),
            jsonb_build_object(
                'temperature', NEW.temperature,
                'humidity', NEW.humidity,
                'smokeAdc', NEW.smoke_adc,
                'flameDetected', true,
                'flameRaw', NEW.flame_raw
            )
        );

        UPDATE edge_nodes SET status = 'CRITICAL', last_telemetry_at = NEW.recorded_at WHERE id = NEW.node_id;
    
    -- Trigger smoke spike incident if smoke ADC > 2000
    ELSIF NEW.smoke_adc > 2000 THEN
        INSERT INTO incident_alerts (
            id, organization_id, node_id, type, severity, title, message, status, triggered_at, sensor_snapshot
        ) VALUES (
            'ALT-SMOKE-' || floor(extract(epoch from NOW()) * 1000)::text || '-' || NEW.node_id::text,
            v_org_id,
            NEW.node_id,
            'SMOKE_SPIKE',
            'CRITICAL',
            'CRITICAL SMOKE DENSITY SPIKE',
            'MQ-2 particulate reading ' || NEW.smoke_adc || ' ADC exceeds critical 2000 baseline threshold.',
            'ACTIVE',
            NOW(),
            jsonb_build_object(
                'temperature', NEW.temperature,
                'humidity', NEW.humidity,
                'smokeAdc', NEW.smoke_adc,
                'flameDetected', false,
                'flameRaw', NEW.flame_raw
            )
        );

        UPDATE edge_nodes SET status = 'CRITICAL', last_telemetry_at = NEW.recorded_at WHERE id = NEW.node_id;
    ELSE
        UPDATE edge_nodes SET last_telemetry_at = NEW.recorded_at WHERE id = NEW.node_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_evaluate_telemetry
AFTER INSERT ON telemetry_readings
FOR EACH ROW
EXECUTE FUNCTION fn_evaluate_telemetry_alert();
