import { IngestionPayload } from '@/lib/types';

export interface ParsedLoRaPayload {
  nodeId: string;
  temperature: number;
  humidity: number;
  smokeAdc: number;
  flameDetected: boolean;
  flameRaw: number;
  rssi: number;
  snr: number;
  batteryVoltage: number | null;
  rawPayload: string;
  gatewayId: string;
  packetSequence: number;
  deviceTimestamp?: string;
  gatewayReceiveTimestamp?: string;
  deviceTimestampMs?: number | null;
  gatewayReceivedMs?: number | null;
  isValid: boolean;
  validationError?: string;
}

export interface ParseOptions {
  /**
   * If true, enables relaxed fallback defaults strictly for legacy isolated test mocks.
   * Default is false (production fail-closed validation: all physical fields required).
   */
  allowDefaults?: boolean;
}

/**
 * Hardened parser for LoRa packets received from ESP32 gateway via Python bridge.
 * Accepts:
 *   1. Nested gateway packets: { gateway_id, gateway_received_ms, rssi, snr, payload: { node_id, temp, hum, smoke_adc, flame_raw, sequence, ... } }
 *   2. Flat telemetry objects: { nodeId, temperature, humidity, smokeAdc, flameRaw, rssi, snr, sequence, ... }
 *   3. Raw strings (JSON or CSV "NODE_ID,temp,hum,smokeADC,flameDetected,sequence")
 *
 * Enforces NO SILENT FAKE DEFAULTS in production ingestion.
 */
export function parseLoRaPayload(
  payload: IngestionPayload,
  options: ParseOptions = {}
): ParsedLoRaPayload {
  const allowDefaults = Boolean(options.allowDefaults);

  // 1. Gateway ID & metadata extraction
  let gatewayId = String(payload.gateway_id ?? payload.gatewayId ?? (allowDefaults ? 'GW-DEMO-01' : '')).trim();
  let gatewayReceivedMs = payload.gateway_received_ms ?? payload.gatewayReceivedMs ?? null;
  let rssiRaw = payload.rssi;
  let snrRaw = payload.snr;

  // Values extracted
  let rawNodeId: string | number | undefined;
  let temp: number | undefined;
  let hum: number | undefined;
  let smoke: number | undefined;
  let flame: number | undefined;
  let flameAlert: boolean | undefined;
  let seq: number | undefined;
  let timestampMs: number | null | undefined;
  let battery: number | null | undefined;

  // 2. Check for nested payload (standard Phase 3 SX1278 -> Gateway -> Python bridge format)
  const inner = (typeof payload.payload === 'object' && payload.payload !== null) ? payload.payload : null;
  if (inner) {
    rawNodeId = inner.node_id ?? inner.nodeId;
    temp = inner.temperature ?? inner.temp;
    hum = inner.humidity ?? inner.hum;
    smoke = inner.smoke_adc ?? inner.smokeAdc;
    flame = inner.flame_raw ?? inner.flameRaw;
    flameAlert = inner.flame_alert ?? inner.flameDetected;
    seq = inner.sequence ?? inner.packetSequence;
    timestampMs = inner.timestamp_ms ?? inner.device_timestamp_ms;
    battery = inner.battery_voltage ?? inner.batteryVoltage;
  }

  // 3. Check flat properties
  if (rawNodeId === undefined) rawNodeId = payload.node_id ?? payload.nodeId;
  if (temp === undefined) temp = payload.temperature ?? payload.temp;
  if (hum === undefined) hum = payload.humidity ?? payload.hum;
  if (smoke === undefined) smoke = payload.smoke_adc ?? payload.smokeAdc;
  if (flame === undefined) flame = payload.flame_raw ?? payload.flameRaw;
  if (flameAlert === undefined) flameAlert = payload.flame_alert ?? payload.flameDetected;
  if (seq === undefined) seq = payload.sequence ?? payload.packetSequence;
  if (timestampMs === undefined) timestampMs = payload.timestamp_ms ?? payload.device_timestamp_ms;
  if (battery === undefined) battery = payload.battery_voltage ?? payload.batteryVoltage;

  // 4. Raw UART / JSON string fallback
  let rawPayload = payload.rawPayload || '';
  if (payload.rawPayload && typeof payload.rawPayload === 'string') {
    const cleaned = payload.rawPayload.trim();
    if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.gateway_id !== undefined || parsed.gatewayId !== undefined) {
          gatewayId = String(parsed.gateway_id ?? parsed.gatewayId).trim();
        }
        if (parsed.gateway_received_ms !== undefined || parsed.gatewayReceivedMs !== undefined) {
          gatewayReceivedMs = Number(parsed.gateway_received_ms ?? parsed.gatewayReceivedMs);
        }
        if (parsed.rssi !== undefined && rssiRaw === undefined) rssiRaw = Number(parsed.rssi);
        if (parsed.snr !== undefined && snrRaw === undefined) snrRaw = Number(parsed.snr);

        const sub = (typeof parsed.payload === 'object' && parsed.payload !== null) ? parsed.payload : parsed;
        if (sub.node_id !== undefined || sub.nodeId !== undefined) rawNodeId = sub.node_id ?? sub.nodeId;
        if (sub.temperature !== undefined || sub.temp !== undefined) temp = sub.temperature ?? sub.temp;
        if (sub.humidity !== undefined || sub.hum !== undefined) hum = sub.humidity ?? sub.hum;
        if (sub.smoke_adc !== undefined || sub.smokeAdc !== undefined) smoke = sub.smoke_adc ?? sub.smokeAdc;
        if (sub.flame_raw !== undefined || sub.flameRaw !== undefined) flame = sub.flame_raw ?? sub.flameRaw;
        if (sub.flame_alert !== undefined || sub.flameDetected !== undefined) flameAlert = sub.flame_alert ?? sub.flameDetected;
        if (sub.sequence !== undefined || sub.packetSequence !== undefined) seq = sub.sequence ?? sub.packetSequence;
        if (sub.timestamp_ms !== undefined || sub.device_timestamp_ms !== undefined) timestampMs = sub.timestamp_ms ?? sub.device_timestamp_ms;
        if (sub.battery_voltage !== undefined || sub.batteryVoltage !== undefined) battery = sub.battery_voltage ?? sub.batteryVoltage;
      } catch {
        // Fallback
      }
    } else {
      const parts = cleaned.split(',').map((p) => p.trim());
      if (parts.length >= 5) {
        if (rawNodeId === undefined) rawNodeId = parts[0];
        const parsedTemp = parseFloat(parts[1]);
        const parsedHum = parseFloat(parts[2]);
        const parsedSmoke = parseInt(parts[3], 10);
        const parsedFlame = parseInt(parts[4], 10);

        if (!isNaN(parsedTemp) && temp === undefined) temp = parsedTemp;
        if (!isNaN(parsedHum) && hum === undefined) hum = parsedHum;
        if (!isNaN(parsedSmoke) && smoke === undefined) smoke = parsedSmoke;
        if (!isNaN(parsedFlame) && flame === undefined) {
          flame = parsedFlame === 1 ? 42 : 220;
          flameAlert = parsedFlame === 1;
        }
        if (parts.length >= 6 && seq === undefined) {
          const parsedSeq = parseInt(parts[5], 10);
          if (!isNaN(parsedSeq)) seq = parsedSeq;
        }
      }
    }
  }

  // 5. Test compatibility fallback defaults (ONLY when explicitly enabled)
  if (allowDefaults) {
    if (!gatewayId) gatewayId = 'GW-DEMO-01';
    if (rawNodeId === undefined) rawNodeId = 'NODE-DEMO-01';
    if (temp === undefined) temp = 24.0;
    if (hum === undefined) hum = 45.0;
    if (smoke === undefined) smoke = 1385;
    if (flame === undefined) flame = 220;
    if (rssiRaw === undefined) rssiRaw = -75.0;
    if (snrRaw === undefined) snrRaw = 8.0;
    if (battery === undefined) battery = null;
    if (seq === undefined) seq = 0;
  }

  // 6. Value normalization
  let normalizedNodeId = String(rawNodeId ?? '').trim();
  if (normalizedNodeId === '1') normalizedNodeId = 'NODE-DEMO-01';
  if (normalizedNodeId === '2') normalizedNodeId = 'NODE-DEMO-02';

  const temperature = temp !== undefined ? Number(temp) : NaN;
  const humidity = hum !== undefined ? Number(hum) : NaN;
  const smokeAdc = smoke !== undefined ? Number(smoke) : NaN;
  const flameRaw = flame !== undefined ? Number(flame) : NaN;
  const rssi = rssiRaw !== undefined ? Number(rssiRaw) : NaN;
  const snr = snrRaw !== undefined ? Number(snrRaw) : NaN;
  const packetSequence = seq !== undefined ? Number(seq) : NaN;
  const batteryVoltage = battery !== undefined && battery !== null ? Number(battery) : null;
  const deviceTimestampMs = timestampMs !== undefined && timestampMs !== null ? Number(timestampMs) : null;

  // Optical flame threshold: flameRaw < 100 or explicit flame_alert boolean flag
  const flameDetected = Boolean(flameAlert) || (!isNaN(flameRaw) && flameRaw < 100);

  if (!rawPayload && normalizedNodeId && !isNaN(temperature) && !isNaN(humidity) && !isNaN(smokeAdc)) {
    rawPayload = `${normalizedNodeId},${temperature.toFixed(1)},${humidity.toFixed(1)},${Math.round(smokeAdc)},${flameDetected ? 1 : 0}`;
  }

  // 7. Strict Physical & Metadata Validation
  let isValid = true;
  let validationError: string | undefined;

  if (!gatewayId) {
    isValid = false;
    validationError = 'Missing required metadata: gateway_id is required.';
  } else if (!/^[A-Za-z0-9_-]+$/.test(gatewayId)) {
    isValid = false;
    validationError = `Invalid gateway_id '${gatewayId}'. Must contain only alphanumeric, dash, or underscore characters.`;
  } else if (!normalizedNodeId) {
    isValid = false;
    validationError = 'Missing required field: node_id is required and cannot be empty.';
  } else if (!/^[A-Za-z0-9_-]+$/.test(normalizedNodeId)) {
    isValid = false;
    validationError = `Invalid node_id '${normalizedNodeId}'. Must contain only alphanumeric, dash, or underscore characters.`;
  } else if (isNaN(temperature)) {
    isValid = false;
    validationError = 'Missing or non-numeric required field: temperature.';
  } else if (temperature < -50.0 || temperature > 100.0) {
    isValid = false;
    validationError = `Temperature reading ${temperature}°C is outside valid physical sensor limits (-50.0°C to 100.0°C).`;
  } else if (isNaN(humidity)) {
    isValid = false;
    validationError = 'Missing or non-numeric required field: humidity.';
  } else if (humidity < 0.0 || humidity > 100.0) {
    isValid = false;
    validationError = `Humidity reading ${humidity}% is outside valid physical limits (0.0% to 100.0%).`;
  } else if (isNaN(smokeAdc)) {
    isValid = false;
    validationError = 'Missing or non-numeric required field: smoke_adc.';
  } else if (!Number.isInteger(smokeAdc) || smokeAdc < 0 || smokeAdc > 4095) {
    isValid = false;
    validationError = `Smoke ADC reading ${smokeAdc} is outside valid 12-bit ADC range (0 to 4095 integer).`;
  } else if (isNaN(flameRaw)) {
    isValid = false;
    validationError = 'Missing or non-numeric required field: flame_raw.';
  } else if (!Number.isInteger(flameRaw) || flameRaw < 0 || flameRaw > 4095) {
    isValid = false;
    validationError = `Flame raw reading ${flameRaw} is outside valid 12-bit ADC range (0 to 4095 integer).`;
  } else if (isNaN(packetSequence)) {
    isValid = false;
    validationError = 'Missing required field: sequence counter is required.';
  } else if (!Number.isInteger(packetSequence) || packetSequence < 0) {
    isValid = false;
    validationError = `Packet sequence (${packetSequence}) must be a non-negative integer (>= 0).`;
  } else if (isNaN(rssi) || !Number.isFinite(rssi)) {
    isValid = false;
    validationError = 'Missing or non-numeric metadata: rssi is required.';
  } else if (rssi < -150.0 || rssi > 0.0) {
    isValid = false;
    validationError = `LoRa RSSI (${rssi} dBm) is outside reasonable radio range (-150.0 dBm to 0.0 dBm).`;
  } else if (isNaN(snr) || !Number.isFinite(snr)) {
    isValid = false;
    validationError = 'Missing or non-numeric metadata: snr is required.';
  } else if (snr < -30.0 || snr > 30.0) {
    isValid = false;
    validationError = `LoRa SNR (${snr} dB) is outside reasonable radio range (-30.0 dB to +30.0 dB).`;
  }

  return {
    nodeId: normalizedNodeId,
    temperature: isNaN(temperature) ? 0 : temperature,
    humidity: isNaN(humidity) ? 0 : humidity,
    smokeAdc: isNaN(smokeAdc) ? 0 : Math.round(smokeAdc),
    flameDetected,
    flameRaw: isNaN(flameRaw) ? 0 : Math.round(flameRaw),
    rssi: isNaN(rssi) ? -75.0 : rssi,
    snr: isNaN(snr) ? 8.0 : snr,
    batteryVoltage,
    rawPayload,
    gatewayId,
    packetSequence: isNaN(packetSequence) ? 0 : packetSequence,
    deviceTimestamp: payload.deviceTimestamp,
    gatewayReceiveTimestamp: payload.gatewayReceiveTimestamp,
    deviceTimestampMs,
    gatewayReceivedMs,
    isValid,
    validationError,
  };
}
