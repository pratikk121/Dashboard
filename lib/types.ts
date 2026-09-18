export type NodeStatus = 'ONLINE' | 'WARNING' | 'CRITICAL' | 'OFFLINE' | 'REGISTERED' | 'INACTIVE';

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
  node_id: string;
  name: string;
  gateway_id: string | null;
  latitude: number;
  longitude: number;
  elevation: number;
  sector: string;
  status: NodeStatus;
  battery_voltage: number | null;
  battery_percentage: number | null;
  last_telemetry_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TelemetryRow {
  id: number;
  node_id: string;
  gateway_id: string | null;
  temperature: number;
  humidity: number;
  smoke_adc: number;
  flame_detected: boolean;
  flame_raw: number | null;
  rssi: number;
  snr: number;
  device_timestamp: string | null;
  device_timestamp_ms?: number | null;
  gateway_receive_timestamp: string | null;
  gateway_received_ms?: number | null;
  server_receive_timestamp: string;
  packet_sequence: number | null;
  raw_payload: string | null;
  created_at: string;
}

export interface IncidentRow {
  id: string;
  node_id: string;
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
  id: string;
  nodeKey: string; // e.g. "NODE-DEMO-01"
  name: string; // e.g. "Ridge Sensor Node 1"
  gatewayId: string | null;
  sector: string; // e.g. "Sector 4-A"
  latitude: number;
  longitude: number;
  elevationMeters: number;
  status: NodeStatus;
  batteryVoltage: number | null;
  batteryPercentage: number | null;
  solarCharging?: boolean;
  solarCurrentMa?: number;
  lastTelemetryAt: string | null;
  firmwareVersion?: string;
  latestTelemetry?: {
    temperature: number;
    humidity: number;
    smokeAdc: number;
    flameDetected: boolean;
    flameRaw: number;
    rssi: number;
    snr: number;
    timestamp: string;
  } | null;
  hardwareConfig?: {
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
  thresholds?: {
    smokeBaselineAdc: number;
    smokeWarningAdc: number;
    smokeCriticalAdc: number;
    flameAdcThreshold: number;
    tempWarningCelsius: number;
    tempCriticalCelsius: number;
  };
}

export interface GatewayWithNodes extends GatewayRow {
  nodesCount: number;
  nodes: EdgeNode[];
}

export interface TelemetryReading {
  id: string;
  nodeId: string;
  timestamp: string;
  temperature: number; // Celsius
  humidity: number; // %
  smokeAdc: number; // 0 - 4095 ADC
  flameDetected: boolean;
  flameRaw: number; // 0 - 4095 ADC (ambient 200-240, flame < 100)
  rssi: number; // dBm (e.g. -78 dBm)
  snr: number; // dB (e.g. 8.5 dB)
  batteryVoltage?: number | null; // Volts
  rawPayload: string; // "NODE-DEMO-01,28.4,45.2,1390,0"
  gatewayId: string;
  packetSequence?: number;
  deviceTimestampMs?: number | null;
  gatewayReceivedMs?: number | null;
}

export interface IncidentAlert {
  id: string;
  nodeId: string;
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

export interface GatewayPacketPayload {
  node_id?: string;
  nodeId?: string | number;
  temperature?: number;
  temp?: number;
  humidity?: number;
  hum?: number;
  smoke_adc?: number;
  smokeAdc?: number;
  flame_raw?: number;
  flameRaw?: number;
  flame_alert?: boolean;
  flameDetected?: boolean;
  timestamp_ms?: number;
  device_timestamp_ms?: number;
  sequence?: number;
  packetSequence?: number;
  battery_voltage?: number | null;
  batteryVoltage?: number | null;
  [key: string]: any;
}

export interface IngestionPayload {
  // Nested gateway packet format from Python Bridge: GATEWAY_PACKET:{gateway_id, gateway_received_ms, rssi, snr, payload}
  gateway_id?: string;
  gateway_received_ms?: number;
  gatewayReceivedMs?: number;
  rssi?: number;
  snr?: number;
  payload?: GatewayPacketPayload;

  // Direct flat properties (backward compatibility & test harnesses)
  nodeId?: string | number;
  node_id?: string | number;
  temperature?: number;
  temp?: number;
  humidity?: number;
  hum?: number;
  smokeAdc?: number;
  smoke_adc?: number;
  flameDetected?: boolean;
  flame_alert?: boolean;
  flameRaw?: number;
  flame_raw?: number;
  batteryVoltage?: number | null;
  battery_voltage?: number | null;
  gatewayId?: string;
  rawPayload?: string;
  apiKey?: string;
  deviceTimestamp?: string;
  timestamp_ms?: number;
  device_timestamp_ms?: number;
  gatewayReceiveTimestamp?: string;
  packetSequence?: number;
  sequence?: number;
}

export interface SystemStats {
  totalNodes: number;
  onlineNodes: number;
  activeNodes?: number;
  criticalAlerts: number;
  activeIncidents: number;
  warningAlerts?: number;
  averageBatteryPct: number | null;
  packetsIngestedLastHour: number;
  totalPacketsReceived?: number;
  fireDangerLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';
  lastPacketReceivedAt: string;
  lastPacketAt?: string | null;
  activeGateways?: number;
  totalGateways?: number;
  meshHealthPercentage?: number;
}

// ==========================================
// FORM MUTATION & VALIDATION TYPES
// ==========================================

export interface GatewayInput {
  gateway_id: string;
  name: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location?: string | null;
  status?: string;
}

export interface SensorNodeInput {
  node_id: string;
  name: string;
  gateway_id: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
  sector: string;
  status?: NodeStatus;
}
