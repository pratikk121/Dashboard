export type NodeStatus = 'ONLINE' | 'WARNING' | 'CRITICAL' | 'OFFLINE';

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
export type AlertType = 
  | 'FLAME_DETECTED' 
  | 'SMOKE_SPIKE' 
  | 'HIGH_TEMPERATURE' 
  | 'LOW_BATTERY' 
  | 'NODE_OFFLINE' 
  | 'LORA_SIGNAL_DEGRADED';

// ==========================================
// SUPABASE POSTGRESQL TABLE ROW DEFINITIONS
// ==========================================

export interface GatewayRow {
  gateway_id: string;
  name: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  location: string | null;
  status: string;
  last_heartbeat: string | null;
  credential_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface SensorNodeRow {
  node_id: number;
  name: string;
  gateway_id: string | null;
  latitude: number;
  longitude: number;
  elevation: number;
  sector: string;
  status: NodeStatus;
  battery_voltage: number;
  battery_percentage: number;
  last_telemetry_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TelemetryRow {
  id: number;
  node_id: number;
  gateway_id: string | null;
  temperature: number;
  humidity: number;
  smoke_adc: number;
  flame_detected: boolean;
  flame_raw: number | null;
  rssi: number;
  snr: number;
  device_timestamp: string | null;
  gateway_receive_timestamp: string | null;
  server_receive_timestamp: string;
  packet_sequence: number | null;
  raw_payload: string | null;
  created_at: string;
}

export interface IncidentRow {
  id: string;
  node_id: number;
  gateway_id: string | null;
  detection_timestamp: string;
  status: AlertStatus;
  severity: AlertSeverity;
  title: string;
  message: string;
  relevant_telemetry: {
    temperature?: number;
    humidity?: number;
    smoke_adc?: number;
    flame_detected?: boolean;
    flame_raw?: number;
    rssi?: number;
    [key: string]: any;
  };
  created_at: string;
  updated_at: string;
}

// ==========================================
// APPLICATION & DASHBOARD UI MODELS
// ==========================================

export interface EdgeNode {
  id: number;
  nodeKey: string; // e.g. "NODE-01"
  name: string; // e.g. "Ridge Sensor Node 1"
  sector: string; // e.g. "Sector 4-A"
  latitude: number;
  longitude: number;
  elevationMeters: number;
  status: NodeStatus;
  batteryVoltage: number;
  batteryPercentage: number;
  solarCharging: boolean;
  solarCurrentMa: number;
  lastTelemetryAt: string;
  firmwareVersion: string;
  hardwareConfig: {
    mcu: string;
    dhtPin: number;
    mq2Pin: number;
    flamePin: number;
    loraFrequencyMhz: number;
    loraSpreadingFactor: number;
    loraBandwidthKhz: number;
    powerBus: {
      solarPanelWatt: number;
      batteryType: string;
      boostConverter: string;
      rail5vTarget: string[];
      rail3v3Target: string[];
    };
  };
  thresholds: {
    smokeBaselineAdc: number;
    smokeWarningAdc: number;
    smokeCriticalAdc: number;
    flameAdcThreshold: number;
    tempWarningCelsius: number;
    tempCriticalCelsius: number;
  };
}

export interface TelemetryReading {
  id: string;
  nodeId: number;
  timestamp: string;
  temperature: number; // Celsius
  humidity: number; // %
  smokeAdc: number; // 0 - 4095 ADC
  flameDetected: boolean;
  flameRaw: number; // 0 - 4095 ADC (ambient 200-240, flame < 100)
  rssi: number; // dBm (e.g. -78 dBm)
  snr: number; // dB (e.g. 8.5 dB)
  batteryVoltage: number; // Volts
  rawPayload: string; // "1,28.4,45.2,1390,0"
  gatewayId: string;
  packetSequence?: number;
}

export interface IncidentAlert {
  id: string;
  nodeId: number;
  nodeName: string;
  sector: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  triggeredAt: string;
  status: AlertStatus;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  sensorSnapshot: {
    temperature: number;
    humidity: number;
    smokeAdc: number;
    flameDetected: boolean;
    flameRaw: number;
  };
}

export interface IngestionPayload {
  nodeId?: number;
  temperature?: number;
  humidity?: number;
  smokeAdc?: number;
  flameDetected?: boolean;
  flameRaw?: number;
  rssi?: number;
  snr?: number;
  batteryVoltage?: number;
  gatewayId?: string;
  rawPayload?: string; // e.g. "1,28.4,45.2,1390,0"
  apiKey?: string;
  deviceTimestamp?: string;
  gatewayReceiveTimestamp?: string;
  packetSequence?: number;
}

export interface SystemStats {
  totalNodes: number;
  onlineNodes: number;
  criticalAlerts: number;
  activeIncidents: number;
  averageBatteryPct: number;
  packetsIngestedLastHour: number;
  fireDangerLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';
  lastPacketReceivedAt: string;
}
