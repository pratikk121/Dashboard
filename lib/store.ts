import { EdgeNode, TelemetryReading, IncidentAlert, SystemStats, IngestionPayload } from './types';

// Global memory container used strictly as a non-persistent development fallback
// when Supabase PostgreSQL credentials are not yet configured.
declare global {
  var __wildfireStore: {
    nodes: Map<number, EdgeNode>;
    telemetry: TelemetryReading[];
    alerts: IncidentAlert[];
    packetCounter: number;
  } | undefined;
}

const DEFAULT_HARDWARE_CONFIG = {
  mcu: 'ESP32 DevKit V1 (30-pin)',
  dhtPin: 27,
  mq2Pin: 34,
  flamePin: 35,
  loraFrequencyMhz: 433.0,
  loraSpreadingFactor: 10,
  loraBandwidthKhz: 125.0,
  powerBus: {
    solarPanelWatt: 6.0,
    batteryType: '18650 Li-ion 3.7V (2600mAh)',
    boostConverter: 'MT3608 (Boosted to 5.0V)',
    rail5vTarget: ['ESP32 VIN', 'MQ-2 Heater Coil'],
    rail3v3Target: ['DHT22 VCC', 'IR Flame Photodiode VCC', 'SX1278 Ra-02 (3.3V ONLY)'],
  },
};

const DEFAULT_THRESHOLDS = {
  smokeBaselineAdc: 1385,
  smokeWarningAdc: 1600,
  smokeCriticalAdc: 2200,
  flameAdcThreshold: 100,
  tempWarningCelsius: 45,
  tempCriticalCelsius: 55,
};

function initializeStore() {
  const nodes = new Map<number, EdgeNode>();
  
  // Real 1-2 physical hardware deployment nodes matching lib/schema.sql seed
  const initialNodes: EdgeNode[] = [
    {
      id: 1,
      nodeKey: 'NODE-01',
      name: 'Ridge Sensor Node 1',
      sector: 'Sector 4-A (North Ridge)',
      latitude: 37.7510,
      longitude: -119.5320,
      elevationMeters: 1850,
      status: 'ONLINE',
      batteryVoltage: 4.10,
      batteryPercentage: 92,
      solarCharging: true,
      solarCurrentMa: 320,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: 2,
      nodeKey: 'NODE-02',
      name: 'Pine Creek Node 2',
      sector: 'Sector 4-B (Pine Gulch)',
      latitude: 37.7460,
      longitude: -119.5280,
      elevationMeters: 1720,
      status: 'ONLINE',
      batteryVoltage: 3.95,
      batteryPercentage: 84,
      solarCharging: true,
      solarCurrentMa: 280,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
  ];

  for (const node of initialNodes) {
    nodes.set(node.id, node);
  }

  return {
    nodes,
    telemetry: [] as TelemetryReading[], // No fake historical telemetry
    alerts: [] as IncidentAlert[],       // No fake historical alerts
    packetCounter: 0,
  };
}

export function getStore() {
  if (!global.__wildfireStore) {
    global.__wildfireStore = initializeStore();
  }
  return global.__wildfireStore;
}

/**
 * Fallback parser and memory-ingestion handler when Supabase is not connected.
 */
export function processIngestion(payload: IngestionPayload): {
  success: boolean;
  reading: TelemetryReading;
  triggeredAlerts: IncidentAlert[];
} {
  const store = getStore();
  store.packetCounter++;

  let nodeId = payload.nodeId ?? 1;
  let temp = payload.temperature ?? 24.0;
  let hum = payload.humidity ?? 45.0;
  let smokeAdc = payload.smokeAdc ?? 1385;
  let flameDetected = payload.flameDetected ?? false;
  let flameRaw = payload.flameRaw ?? (flameDetected ? 42 : 220);
  let rawPayload = payload.rawPayload || '';

  // Parse raw LoRa string payload if provided: "NODE_ID,temp,hum,smokeADC,flameDetected"
  if (payload.rawPayload && typeof payload.rawPayload === 'string') {
    const parts = payload.rawPayload.trim().split(',');
    if (parts.length >= 5) {
      const parsedNodeId = parseInt(parts[0], 10);
      const parsedTemp = parseFloat(parts[1]);
      const parsedHum = parseFloat(parts[2]);
      const parsedSmoke = parseInt(parts[3], 10);
      const parsedFlame = parseInt(parts[4], 10) === 1;

      if (!isNaN(parsedNodeId)) nodeId = parsedNodeId;
      if (!isNaN(parsedTemp)) temp = parsedTemp;
      if (!isNaN(parsedHum)) hum = parsedHum;
      if (!isNaN(parsedSmoke)) smokeAdc = parsedSmoke;
      flameDetected = parsedFlame;
      flameRaw = flameDetected ? 42 : 215;
    }
  } else {
    rawPayload = `${nodeId},${temp.toFixed(1)},${hum.toFixed(1)},${smokeAdc},${flameDetected ? 1 : 0}`;
  }

  // Optical flame condition: flame detected flag true OR analog photodiode drops below threshold (100)
  if (flameRaw < 100) {
    flameDetected = true;
  }

  // Fetch or dynamically create edge node
  let node = store.nodes.get(nodeId);
  if (!node) {
    node = {
      id: nodeId,
      nodeKey: `NODE-${nodeId < 10 ? '0' + nodeId : nodeId}`,
      name: `Sensor Node ${nodeId}`,
      sector: `Forest Sector ${nodeId}`,
      latitude: 37.7500 + (nodeId * 0.015),
      longitude: -119.5300 - (nodeId * 0.012),
      elevationMeters: 1800,
      status: 'ONLINE',
      batteryVoltage: payload.batteryVoltage ?? 4.0,
      batteryPercentage: 85,
      solarCharging: true,
      solarCurrentMa: 300,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    };
    store.nodes.set(nodeId, node);
  }

  // Update node dynamic telemetry stats
  node.lastTelemetryAt = new Date().toISOString();
  if (payload.batteryVoltage) {
    node.batteryVoltage = payload.batteryVoltage;
    node.batteryPercentage = Math.min(100, Math.max(0, Math.round(((payload.batteryVoltage - 3.2) / 1.0) * 100)));
  }

  const triggeredAlerts: IncidentAlert[] = [];
  const nowStr = new Date().toISOString();

  // Evaluate fire & environmental thresholds
  if (flameDetected || flameRaw < node.thresholds.flameAdcThreshold) {
    node.status = 'CRITICAL';
    const alert: IncidentAlert = {
      id: `INC-FLAME-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'FLAME_DETECTED',
      severity: 'CRITICAL',
      title: 'OPTICAL FLAME CONFIRMED',
      message: `IR Photodiode detected active open combustion at ${node.name}`,
      triggeredAt: nowStr,
      status: 'ACTIVE',
      sensorSnapshot: {
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected: true,
        flameRaw,
      },
    };
    triggeredAlerts.push(alert);
    store.alerts.unshift(alert);
  } else if (smokeAdc >= node.thresholds.smokeCriticalAdc) {
    node.status = 'CRITICAL';
    const alert: IncidentAlert = {
      id: `INC-SMOKE-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'SMOKE_SPIKE',
      severity: 'CRITICAL',
      title: 'CRITICAL SMOKE DENSITY SPIKE',
      message: `MQ-2 particulate reading ${smokeAdc} ADC exceeds critical threshold`,
      triggeredAt: nowStr,
      status: 'ACTIVE',
      sensorSnapshot: {
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected: false,
        flameRaw,
      },
    };
    triggeredAlerts.push(alert);
    store.alerts.unshift(alert);
  } else if (smokeAdc >= node.thresholds.smokeWarningAdc) {
    if (node.status !== 'CRITICAL') node.status = 'WARNING';
  } else {
    if (node.status !== 'CRITICAL') {
      node.status = 'ONLINE';
    }
  }

  const reading: TelemetryReading = {
    id: `tel-${store.packetCounter}`,
    nodeId,
    timestamp: nowStr,
    temperature: temp,
    humidity: hum,
    smokeAdc,
    flameDetected,
    flameRaw,
    rssi: payload.rssi ?? -75,
    snr: payload.snr ?? 8.0,
    batteryVoltage: node.batteryVoltage,
    rawPayload,
    gatewayId: payload.gatewayId || 'GW-DESK-01',
    packetSequence: store.packetCounter,
  };

  store.telemetry.unshift(reading);
  if (store.telemetry.length > 500) {
    store.telemetry.pop();
  }

  return {
    success: true,
    reading,
    triggeredAlerts,
  };
}

export function getSystemStats(): SystemStats {
  const store = getStore();
  const nodes = Array.from(store.nodes.values());
  const onlineNodes = nodes.filter((n) => n.status === 'ONLINE' || n.status === 'WARNING').length;
  const criticalAlerts = store.alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length;
  const activeIncidents = store.alerts.filter((a) => a.status === 'ACTIVE').length;

  const totalBattery = nodes.reduce((acc, n) => acc + n.batteryPercentage, 0);
  const avgBattery = nodes.length > 0 ? Math.round(totalBattery / nodes.length) : 0;

  let fireDangerLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME' = 'LOW';
  if (criticalAlerts > 0) {
    fireDangerLevel = 'EXTREME';
  } else if (activeIncidents > 0) {
    fireDangerLevel = 'HIGH';
  } else if (nodes.some((n) => n.status === 'WARNING')) {
    fireDangerLevel = 'MODERATE';
  }

  const latestTelemetry = store.telemetry[0];

  return {
    totalNodes: nodes.length,
    onlineNodes,
    criticalAlerts,
    activeIncidents,
    averageBatteryPct: avgBattery,
    packetsIngestedLastHour: store.telemetry.length,
    fireDangerLevel,
    lastPacketReceivedAt: latestTelemetry ? latestTelemetry.timestamp : new Date().toISOString(),
  };
}
