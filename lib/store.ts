import { EdgeNode, TelemetryReading, IncidentAlert, SystemStats, IngestionPayload } from './types';

// Global memory container to persist across hot reloads in Next.js development server
declare global {
  var __wildfireStore: {
    nodes: Map<number, EdgeNode>;
    telemetry: TelemetryReading[];
    alerts: IncidentAlert[];
    packetCounter: number;
    simulationRunning: boolean;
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
  
  const initialNodes: EdgeNode[] = [
    {
      id: 1,
      nodeKey: 'NODE-01',
      name: 'Ridge Crest Alpha',
      sector: 'Sector 4-B (North Ridge)',
      latitude: 37.7749,
      longitude: -119.5383,
      elevationMeters: 2140,
      status: 'ONLINE',
      batteryVoltage: 4.12,
      batteryPercentage: 94,
      solarCharging: true,
      solarCurrentMa: 380,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: 2,
      nodeKey: 'NODE-02',
      name: 'Pine Creek Gulch',
      sector: 'Sector 2-A (South Basin)',
      latitude: 37.7612,
      longitude: -119.5521,
      elevationMeters: 1820,
      status: 'ONLINE',
      batteryVoltage: 3.98,
      batteryPercentage: 82,
      solarCharging: true,
      solarCurrentMa: 290,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: 3,
      nodeKey: 'NODE-03',
      name: 'Blackwood Summit',
      sector: 'Sector 5-C (High Lookout)',
      latitude: 37.7890,
      longitude: -119.5105,
      elevationMeters: 2480,
      status: 'ONLINE',
      batteryVoltage: 4.05,
      batteryPercentage: 88,
      solarCharging: true,
      solarCurrentMa: 410,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: 4,
      nodeKey: 'NODE-04',
      name: 'Echo Canyon West',
      sector: 'Sector 1-D (Lower Valley)',
      latitude: 37.7420,
      longitude: -119.5730,
      elevationMeters: 1650,
      status: 'ONLINE',
      batteryVoltage: 3.82,
      batteryPercentage: 68,
      solarCharging: false,
      solarCurrentMa: 0,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
  ];

  for (const node of initialNodes) {
    nodes.set(node.id, node);
  }

  // Generate historical readings for each node over past 60 minutes
  const telemetry: TelemetryReading[] = [];
  const now = Date.now();
  let packetCounter = 1000;

  for (let i = 60; i >= 0; i--) {
    const time = new Date(now - i * 60 * 1000).toISOString();
    
    // Slight ambient variance
    for (const node of initialNodes) {
      packetCounter++;
      const tempVariance = Math.sin((60 - i) / 10 + node.id) * 2.5;
      const humVariance = Math.cos((60 - i) / 12 + node.id) * 4.0;
      const smokeVariance = Math.floor(Math.sin((60 - i) / 8 + node.id) * 25);
      
      const temp = Number((24.5 + tempVariance + (node.id === 3 ? -3.5 : 1.2)).toFixed(1));
      const hum = Math.max(15, Number((42.0 + humVariance).toFixed(1)));
      const smokeAdc = 1380 + smokeVariance; // Normal clean air baseline ~1375-1400
      const flameRaw = 218 + Math.floor(Math.random() * 12 - 6); // Ambient 200-240
      const flameDetected = false;
      const rssi = -72 - Math.floor(Math.random() * 12);
      const snr = Number((8.0 + (Math.random() * 2 - 1)).toFixed(1));
      const rawPayload = `${node.id},${temp},${hum},${smokeAdc},0`;

      telemetry.push({
        id: `tel-${packetCounter}`,
        nodeId: node.id,
        timestamp: time,
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected,
        flameRaw,
        rssi,
        snr,
        batteryVoltage: node.batteryVoltage,
        rawPayload,
        gatewayId: 'GW-DESK-01',
        packetSequence: packetCounter,
      });
    }
  }

  const initialAlerts: IncidentAlert[] = [
    {
      id: 'ALT-7721',
      nodeId: 2,
      nodeName: 'Pine Creek Gulch',
      sector: 'Sector 2-A (South Basin)',
      type: 'SMOKE_SPIKE',
      severity: 'HIGH',
      title: 'Elevated Smoke ADC Detected',
      message: 'MQ-2 analog reading reached 1680 ADC (clean air baseline: ~1380). Transient smoke or dry brush flare suspected.',
      triggeredAt: new Date(now - 14 * 60 * 1000).toISOString(),
      status: 'ACKNOWLEDGED',
      acknowledgedAt: new Date(now - 10 * 60 * 1000).toISOString(),
      acknowledgedBy: 'Operator Dispatch (Badge #401)',
      sensorSnapshot: {
        temperature: 29.8,
        humidity: 34.2,
        smokeAdc: 1680,
        flameDetected: false,
        flameRaw: 185,
      },
    },
  ];

  return {
    nodes,
    telemetry,
    alerts: initialAlerts,
    packetCounter,
    simulationRunning: false,
  };
}

export function getStore() {
  if (!global.__wildfireStore) {
    global.__wildfireStore = initializeStore();
  }
  return global.__wildfireStore;
}

/**
 * Parses either raw LoRa packet string payload ("1,28.4,45.2,1390,0")
 * or structured JSON payload from local python bridge.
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
  let smokeAdc = payload.smokeAdc ?? 1380;
  let flameDetected = payload.flameDetected ?? false;
  let flameRaw = payload.flameRaw ?? (flameDetected ? 45 : 220);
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
      name: `Edge Node ${nodeId}`,
      sector: `Forest Sector ${nodeId}`,
      latitude: 37.7500 + (nodeId * 0.015),
      longitude: -119.5300 - (nodeId * 0.012),
      elevationMeters: 1900 + (nodeId * 80),
      status: 'ONLINE',
      batteryVoltage: payload.batteryVoltage ?? 4.02,
      batteryPercentage: 85,
      solarCharging: true,
      solarCurrentMa: 320,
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
  // 1. FLAME DETECTION (Highest Priority - Optical IR Photodiode)
  if (flameDetected || flameRaw < node.thresholds.flameAdcThreshold) {
    node.status = 'CRITICAL';
    const alert: IncidentAlert = {
      id: `ALT-FLAME-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'FLAME_DETECTED',
      severity: 'CRITICAL',
      title: 'OPTICAL FLAME CONFIRMED',
      message: `IR Photodiode detected active open combustion (Flame ADC: ${flameRaw} < ${node.thresholds.flameAdcThreshold}). Immediate dispatch recommended!`,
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
  } 
  // 2. SMOKE DENSITY SPIKE
  else if (smokeAdc >= node.thresholds.smokeCriticalAdc) {
    node.status = 'CRITICAL';
    const alert: IncidentAlert = {
      id: `ALT-SMOKE-CRIT-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'SMOKE_SPIKE',
      severity: 'CRITICAL',
      title: 'CRITICAL SMOKE DENSITY',
      message: `MQ-2 sensor detected severe particulate combustion: ${smokeAdc} ADC (Clean baseline: ~1380). Heavy smoke plume detected.`,
      triggeredAt: nowStr,
      status: 'ACTIVE',
      sensorSnapshot: {
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected,
        flameRaw,
      },
    };
    triggeredAlerts.push(alert);
    store.alerts.unshift(alert);
  } 
  else if (smokeAdc >= node.thresholds.smokeWarningAdc) {
    if (node.status !== 'CRITICAL') node.status = 'WARNING';
    const alert: IncidentAlert = {
      id: `ALT-SMOKE-WARN-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'SMOKE_SPIKE',
      severity: 'HIGH',
      title: 'ELEVATED SMOKE CONCENTRATION',
      message: `MQ-2 sensor detected abnormal smoke levels: ${smokeAdc} ADC (Warning threshold: ${node.thresholds.smokeWarningAdc}).`,
      triggeredAt: nowStr,
      status: 'ACTIVE',
      sensorSnapshot: {
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected,
        flameRaw,
      },
    };
    triggeredAlerts.push(alert);
    store.alerts.unshift(alert);
  } 
  // 3. HIGH AMBIENT TEMPERATURE
  else if (temp >= node.thresholds.tempCriticalCelsius) {
    if (node.status !== 'CRITICAL') node.status = 'CRITICAL';
    const alert: IncidentAlert = {
      id: `ALT-TEMP-${Date.now()}-${nodeId}`,
      nodeId,
      nodeName: node.name,
      sector: node.sector,
      type: 'HIGH_TEMPERATURE',
      severity: 'HIGH',
      title: 'EXTREME THERMAL ELEVATION',
      message: `DHT22 sensor reported ${temp}°C ambient forest air temperature. Rapid thermal convection warning.`,
      triggeredAt: nowStr,
      status: 'ACTIVE',
      sensorSnapshot: {
        temperature: temp,
        humidity: hum,
        smokeAdc,
        flameDetected,
        flameRaw,
      },
    };
    triggeredAlerts.push(alert);
    store.alerts.unshift(alert);
  } else {
    // Normal operation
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
    rssi: payload.rssi ?? -76,
    snr: payload.snr ?? 8.4,
    batteryVoltage: node.batteryVoltage,
    rawPayload,
    gatewayId: payload.gatewayId || 'GW-DESK-01',
    packetSequence: store.packetCounter,
  };

  // Keep telemetry buffer constrained to recent 400 readings
  store.telemetry.unshift(reading);
  if (store.telemetry.length > 400) {
    store.telemetry.pop();
  }

  // Keep alerts constrained to 100
  if (store.alerts.length > 100) {
    store.alerts.pop();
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

  // Determine overall danger level
  let fireDangerLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME' = 'MODERATE';
  if (criticalAlerts > 0) {
    fireDangerLevel = 'EXTREME';
  } else if (activeIncidents > 0) {
    fireDangerLevel = 'HIGH';
  } else if (avgBattery < 30) {
    fireDangerLevel = 'MODERATE';
  } else {
    fireDangerLevel = 'LOW';
  }

  const latestTelemetry = store.telemetry[0];

  return {
    totalNodes: nodes.length,
    onlineNodes,
    criticalAlerts,
    activeIncidents,
    averageBatteryPct: avgBattery,
    packetsIngestedLastHour: Math.min(store.packetCounter, 1800),
    fireDangerLevel,
    lastPacketReceivedAt: latestTelemetry ? latestTelemetry.timestamp : new Date().toISOString(),
  };
}
