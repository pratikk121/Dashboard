import { 
  EdgeNode, 
  TelemetryReading, 
  IncidentAlert, 
  IngestionPayload, 
  SystemStats,
  GatewayRow,
  NodeStatus,
  AlertStatus
} from './types';
import { parseLoRaPayload } from './telemetry_parser';

// Global memory container used strictly as a non-persistent development fallback
// when Supabase PostgreSQL credentials are not yet configured.
declare global {
  var __wildfireStore: {
    gateways: Map<string, GatewayRow>;
    nodes: Map<string, EdgeNode>;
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
  const gateways = new Map<string, GatewayRow>();
  const nodes = new Map<string, EdgeNode>();
  const now = new Date().toISOString();

  // Initial gateways
  gateways.set('GW-DEMO-01', {
    gateway_id: 'GW-DEMO-01',
    name: 'Primary LoRa Base Station',
    description: 'ESP32 Receiver with SX1278 (433 MHz) connected to Hardware PC',
    location: 'Command Post Alpha',
    latitude: 37.7500,
    longitude: -119.5300,
    status: 'ONLINE',
    last_heartbeat: now,
    credential_hash: null,
    created_at: now,
    updated_at: now,
  });

  gateways.set('GW-DESK-01', {
    gateway_id: 'GW-DESK-01',
    name: 'Command Desk USB Gateway',
    description: 'Desk ESP32 Receiver running at 115200 baud',
    location: 'Monitoring Desk Alpha',
    latitude: 37.7500,
    longitude: -119.5300,
    status: 'ONLINE',
    last_heartbeat: now,
    credential_hash: null,
    created_at: now,
    updated_at: now,
  });
  
  // Real physical demonstration nodes matching lib/schema.sql seed
  const initialNodes: EdgeNode[] = [
    {
      id: 'NODE-DEMO-01',
      nodeKey: 'NODE-DEMO-01',
      name: 'Ridge Sensor Node 1',
      gatewayId: 'GW-DEMO-01',
      sector: 'Sector 4-A (North Ridge)',
      latitude: 37.7510,
      longitude: -119.5320,
      elevationMeters: 1850,
      status: 'ONLINE',
      batteryVoltage: null,
      batteryPercentage: null,
      solarCharging: false,
      solarCurrentMa: 0,
      lastTelemetryAt: now,
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: 'NODE-DEMO-02',
      nodeKey: 'NODE-DEMO-02',
      name: 'Pine Creek Node 2',
      gatewayId: 'GW-DEMO-01',
      sector: 'Sector 4-B (Pine Gulch)',
      latitude: 37.7460,
      longitude: -119.5280,
      elevationMeters: 1720,
      status: 'ONLINE',
      batteryVoltage: null,
      batteryPercentage: null,
      solarCharging: false,
      solarCurrentMa: 0,
      lastTelemetryAt: now,
      firmwareVersion: 'v1.4.2-lora433',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
    {
      id: '1_TEST',
      nodeKey: '1_TEST',
      name: 'Registered Test Node (1_TEST)',
      gatewayId: 'GW-DESK-01',
      sector: 'Bench Sector Alpha',
      latitude: 37.7485,
      longitude: -119.5350,
      elevationMeters: 1780,
      status: 'REGISTERED',
      batteryVoltage: null,
      batteryPercentage: null,
      solarCharging: false,
      lastTelemetryAt: null,
      firmwareVersion: 'v1.4.2-bench',
      hardwareConfig: DEFAULT_HARDWARE_CONFIG,
      thresholds: DEFAULT_THRESHOLDS,
    },
  ];

  for (const node of initialNodes) {
    nodes.set(node.id, node);
  }

  return {
    gateways,
    nodes,
    telemetry: [] as TelemetryReading[],
    alerts: [] as IncidentAlert[],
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
 * Ingestion handler for store fallback.
 * Strictly validates physical sensor boundaries, verifies gateway & node registration,
 * and idempotently deduplicates on (nodeId, packetSequence).
 */
export function processIngestion(payload: IngestionPayload): {
  success: boolean;
  statusCode: number;
  error?: string;
  isDuplicate?: boolean;
  reading?: TelemetryReading;
  triggeredAlerts: IncidentAlert[];
} {
  const parsed = parseLoRaPayload(payload);
  const store = getStore();
  const nowStr = new Date().toISOString();

  // 1. Boundary & syntax validation
  if (!parsed.isValid) {
    return {
      success: false,
      statusCode: 400,
      error: parsed.validationError || 'Invalid telemetry payload format or out-of-range sensor values.',
      triggeredAlerts: [],
    };
  }

  // 2. Gateway registration check
  const gateway = store.gateways.get(parsed.gatewayId);
  if (!gateway) {
    return {
      success: false,
      statusCode: 403,
      error: `Gateway '${parsed.gatewayId}' is not registered in system.`,
      triggeredAlerts: [],
    };
  }
  if (gateway.status === 'INACTIVE') {
    return {
      success: false,
      statusCode: 403,
      error: `Gateway '${parsed.gatewayId}' is deactivated / inactive.`,
      triggeredAlerts: [],
    };
  }

  // 3. Node registration check
  const node = store.nodes.get(parsed.nodeId);
  if (!node) {
    return {
      success: false,
      statusCode: 403,
      error: `Sensor node '${parsed.nodeId}' is not registered in system.`,
      triggeredAlerts: [],
    };
  }
  if (node.status === 'INACTIVE') {
    return {
      success: false,
      statusCode: 403,
      error: `Sensor node '${parsed.nodeId}' is deactivated / inactive.`,
      triggeredAlerts: [],
    };
  }
  if (node.gatewayId && node.gatewayId !== parsed.gatewayId) {
    return {
      success: false,
      statusCode: 403,
      error: `Sensor node '${parsed.nodeId}' is assigned to gateway '${node.gatewayId}', not '${parsed.gatewayId}'.`,
      triggeredAlerts: [],
    };
  }

  // 4. Sequence deduplication check
  if (parsed.packetSequence !== undefined && parsed.packetSequence !== null) {
    const existing = store.telemetry.find(
      (t) => t.nodeId === parsed.nodeId && t.packetSequence === parsed.packetSequence
    );
    if (existing) {
      // Return 200 OK duplicate ACK without storing duplicate record
      return {
        success: true,
        statusCode: 200,
        isDuplicate: true,
        reading: existing,
        triggeredAlerts: [],
      };
    }
  }

  // 5. Update gateway heartbeat & status
  gateway.last_heartbeat = nowStr;
  gateway.status = 'ONLINE';
  gateway.updated_at = nowStr;

  // 6. Update node telemetry & battery
  node.lastTelemetryAt = nowStr;
  if (parsed.batteryVoltage !== undefined && parsed.batteryVoltage !== null) {
    node.batteryVoltage = parsed.batteryVoltage;
    node.batteryPercentage = Math.min(100, Math.max(0, Math.round(((parsed.batteryVoltage - 3.2) / 1.0) * 100)));
  }

  // 7. Alert & incident threshold evaluation (with debouncing)
  const triggeredAlerts: IncidentAlert[] = [];
  const isFlame = parsed.flameDetected || parsed.flameRaw < (node.thresholds?.flameAdcThreshold ?? 100);
  const isSmokeCritical = parsed.smokeAdc >= (node.thresholds?.smokeCriticalAdc ?? 2200);
  const isSmokeWarning = parsed.smokeAdc >= (node.thresholds?.smokeWarningAdc ?? 1600);

  if (isFlame || isSmokeCritical) {
    node.status = 'CRITICAL';
    const alertType = isFlame ? 'FLAME_DETECTED' : 'SMOKE_SPIKE';
    const alertTitle = isFlame ? 'OPTICAL FLAME CONFIRMED' : 'CRITICAL SMOKE DENSITY SPIKE';
    const alertMessage = isFlame
      ? `IR Photodiode detected active open combustion at ${node.name} (ADC: ${parsed.flameRaw})`
      : `MQ-2 particulate reading ${parsed.smokeAdc} ADC exceeds critical threshold at ${node.name}`;

    const existingActive = store.alerts.find(
      (a) => a.nodeId === parsed.nodeId && a.status === 'ACTIVE'
    );

    if (existingActive) {
      // Debounce: update existing active incident snapshot without creating duplicate rows
      existingActive.sensorSnapshot = {
        temperature: parsed.temperature,
        humidity: parsed.humidity,
        smokeAdc: parsed.smokeAdc,
        flameDetected: parsed.flameDetected,
        flameRaw: parsed.flameRaw,
      };
      triggeredAlerts.push(existingActive);
    } else {
      const alert: IncidentAlert = {
        id: isFlame ? `INC-FLAME-${Date.now()}-${parsed.nodeId}` : `INC-SMOKE-${Date.now()}-${parsed.nodeId}`,
        nodeId: parsed.nodeId,
        nodeName: node.name,
        sector: node.sector,
        type: alertType,
        severity: 'CRITICAL',
        title: alertTitle,
        message: alertMessage,
        triggeredAt: nowStr,
        status: 'ACTIVE',
        sensorSnapshot: {
          temperature: parsed.temperature,
          humidity: parsed.humidity,
          smokeAdc: parsed.smokeAdc,
          flameDetected: isFlame,
          flameRaw: parsed.flameRaw,
        },
      };
      triggeredAlerts.push(alert);
      store.alerts.unshift(alert);
    }
  } else if (isSmokeWarning) {
    if (node.status !== 'CRITICAL') node.status = 'WARNING';
  } else {
    if (node.status !== 'CRITICAL') node.status = 'ONLINE';
  }

  store.packetCounter++;

  // 8. Construct telemetry reading record
  const reading: TelemetryReading = {
    id: `tel-${store.packetCounter}`,
    nodeId: parsed.nodeId,
    timestamp: nowStr,
    temperature: parsed.temperature,
    humidity: parsed.humidity,
    smokeAdc: parsed.smokeAdc,
    flameDetected: parsed.flameDetected,
    flameRaw: parsed.flameRaw,
    rssi: parsed.rssi,
    snr: parsed.snr,
    batteryVoltage: node.batteryVoltage,
    rawPayload: parsed.rawPayload,
    gatewayId: parsed.gatewayId,
    packetSequence: parsed.packetSequence ?? store.packetCounter,
    deviceTimestampMs: parsed.deviceTimestampMs,
    gatewayReceivedMs: parsed.gatewayReceivedMs,
  };

  store.telemetry.unshift(reading);
  if (store.telemetry.length > 500) {
    store.telemetry.pop();
  }

  return {
    success: true,
    statusCode: 201,
    isDuplicate: false,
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

  const validBatteries = nodes.map((n) => n.batteryPercentage).filter((b): b is number => b !== null && b !== undefined);
  const avgBattery = validBatteries.length > 0
    ? Math.round(validBatteries.reduce((a, b) => a + b, 0) / validBatteries.length)
    : null;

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
