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

export interface EdgeNode {
  id: number;
  nodeKey: string; // e.g. "NODE-01"
  name: string; // e.g. "Ridge Crest Alpha"
  sector: string; // e.g. "Sector 4-B (Ridge)"
  latitude: number;
  longitude: number;
  elevationMeters: number;
  status: NodeStatus;
  batteryVoltage: number; // 3.2V - 4.2V (18650 cell)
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
    smokeBaselineAdc: number; // ~1375-1400
    smokeWarningAdc: number; // 1600
    smokeCriticalAdc: number; // 2200
    flameAdcThreshold: number; // < 100
    tempWarningCelsius: number; // 45
    tempCriticalCelsius: number; // 55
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
