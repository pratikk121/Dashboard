import { describe, test, expect, beforeEach } from 'bun:test';
import { processIngestion, getStore } from '@/lib/store';
import { parseLoRaPayload } from '@/lib/telemetry_parser';
import { IngestionPayload } from '@/lib/types';

describe('Phase 3 Telemetry Pipeline - Software & Protocol Invariants', () => {
  beforeEach(() => {
    const store = getStore();
    // Reset test telemetry and ensure standard seed nodes/gateways are in known state
    store.telemetry = [];
    store.alerts = [];
    store.packetCounter = 0;
  });

  test('parseLoRaPayload correctly parses nested GatewayPacket format from Python bridge', () => {
    const bridgePacket: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      gateway_received_ms: 104850,
      rssi: -67.5,
      snr: 9.2,
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 26.4,
        humidity: 43.1,
        smoke_adc: 1390,
        flame_raw: 228,
        flame_alert: false,
        timestamp_ms: 104800,
        sequence: 42,
      },
    };

    const parsed = parseLoRaPayload(bridgePacket);

    expect(parsed.isValid).toBe(true);
    expect(parsed.nodeId).toBe('NODE-DEMO-01');
    expect(parsed.gatewayId).toBe('GW-DEMO-01');
    expect(parsed.temperature).toBe(26.4);
    expect(parsed.humidity).toBe(43.1);
    expect(parsed.smokeAdc).toBe(1390);
    expect(parsed.flameRaw).toBe(228);
    expect(parsed.flameDetected).toBe(false);
    expect(parsed.packetSequence).toBe(42);
    expect(parsed.gatewayReceivedMs).toBe(104850);
    expect(parsed.deviceTimestampMs).toBe(104800);
  });

  test('Physical boundary validation rejects out-of-range sensor readings (400 Bad Request)', () => {
    // Temperature > 100°C
    const badTemp: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 150.0,
        humidity: 50.0,
        smoke_adc: 1000,
        flame_raw: 200,
        sequence: 1,
      },
    };
    const res1 = processIngestion(badTemp);
    expect(res1.success).toBe(false);
    expect(res1.statusCode).toBe(400);
    expect(res1.error).toContain('Temperature');

    // Smoke ADC > 4095
    const badSmoke: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 25.0,
        humidity: 50.0,
        smoke_adc: 5000,
        flame_raw: 200,
        sequence: 2,
      },
    };
    const res2 = processIngestion(badSmoke);
    expect(res2.success).toBe(false);
    expect(res2.statusCode).toBe(400);
    expect(res2.error).toContain('Smoke ADC');
  });

  test('Unregistered gateway is rejected (403 Forbidden)', () => {
    const payload: IngestionPayload = {
      gateway_id: 'GW-UNKNOWN-99',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 24.0,
        humidity: 45.0,
        smoke_adc: 1200,
        flame_raw: 210,
        sequence: 10,
      },
    };

    const res = processIngestion(payload);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.error).toContain("Gateway 'GW-UNKNOWN-99' is not registered");
  });

  test('Unregistered sensor node is rejected (403 Forbidden)', () => {
    const payload: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-UNREGISTERED-88',
        temperature: 24.0,
        humidity: 45.0,
        smoke_adc: 1200,
        flame_raw: 210,
        sequence: 10,
      },
    };

    const res = processIngestion(payload);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.error).toContain("Sensor node 'NODE-UNREGISTERED-88' is not registered");
  });

  test('Node assigned to different gateway is rejected (403 Forbidden)', () => {
    const store = getStore();
    // Temporarily register GW-OTHER-01
    store.gateways.set('GW-OTHER-01', {
      gateway_id: 'GW-OTHER-01',
      name: 'Other Gateway',
      description: null,
      location: null,
      latitude: 0,
      longitude: 0,
      status: 'ONLINE',
      last_heartbeat: null,
      credential_hash: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    // NODE-DEMO-01 is assigned to GW-DEMO-01, but incoming packet reports from GW-OTHER-01
    const payload: IngestionPayload = {
      gateway_id: 'GW-OTHER-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 24.0,
        humidity: 45.0,
        smoke_adc: 1200,
        flame_raw: 210,
        sequence: 11,
      },
    };

    const res = processIngestion(payload);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.error).toContain('assigned to gateway');
  });

  test('Normal ingestion succeeds with 201 Created and persists reading', () => {
    const payload: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 22.5,
        humidity: 48.0,
        smoke_adc: 1350,
        flame_raw: 220,
        flame_alert: false,
        timestamp_ms: 50000,
        sequence: 101,
      },
    };

    const res = processIngestion(payload);
    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(201);
    expect(res.isDuplicate).toBe(false);
    expect(res.reading?.nodeId).toBe('NODE-DEMO-01');
    expect(res.reading?.packetSequence).toBe(101);

    const store = getStore();
    expect(store.telemetry.length).toBe(1);
    expect(store.telemetry[0].packetSequence).toBe(101);
  });

  test('Duplicate packet sequence returns 200 OK (duplicate: true) without double insertion', () => {
    const payload: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 22.5,
        humidity: 48.0,
        smoke_adc: 1350,
        flame_raw: 220,
        flame_alert: false,
        timestamp_ms: 50000,
        sequence: 205,
      },
    };

    // First ingestion -> 201 Created
    const res1 = processIngestion(payload);
    expect(res1.success).toBe(true);
    expect(res1.statusCode).toBe(201);
    expect(res1.isDuplicate).toBe(false);

    // Second ingestion (retry from bridge) -> 200 OK duplicate
    const res2 = processIngestion(payload);
    expect(res2.success).toBe(true);
    expect(res2.statusCode).toBe(200);
    expect(res2.isDuplicate).toBe(true);

    const store = getStore();
    // In-memory store should still have only 1 reading
    expect(store.telemetry.length).toBe(1);
  });

  test('Flame detection (flame_raw < 100) triggers CRITICAL FLAME_DETECTED incident', () => {
    const payload: IngestionPayload = {
      gateway_id: 'GW-DEMO-01',
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 45.0,
        humidity: 20.0,
        smoke_adc: 1950,
        flame_raw: 45, // Active open flame (< 100)
        flame_alert: true,
        sequence: 300,
      },
    };

    const res = processIngestion(payload);
    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(201);
    expect(res.triggeredAlerts.length).toBe(1);
    expect(res.triggeredAlerts[0].type).toBe('FLAME_DETECTED');
    expect(res.triggeredAlerts[0].severity).toBe('CRITICAL');

    const store = getStore();
    const node = store.nodes.get('NODE-DEMO-01');
    expect(node?.status).toBe('CRITICAL');
  });
});
