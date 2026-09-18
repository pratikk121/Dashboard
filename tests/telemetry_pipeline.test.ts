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
      rssi: -70.0,
      snr: 8.0,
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
      rssi: -70.0,
      snr: 8.0,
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
      rssi: -70.0,
      snr: 8.0,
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
      rssi: -70.0,
      snr: 8.0,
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
      rssi: -65.0,
      snr: 9.5,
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
      rssi: -65.0,
      snr: 9.5,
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
      rssi: -65.0,
      snr: 9.5,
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

  // =========================================================================
  // Phase 4 Hardening: Zero-Default Physical Field Enforcement
  // =========================================================================
  describe('Phase 4 Hardening: Zero-Default Physical Field Enforcement', () => {
    const baseValid = {
      gateway_id: 'GW-DEMO-01',
      rssi: -72.0,
      snr: 8.5,
      payload: {
        node_id: 'NODE-DEMO-01',
        temperature: 24.5,
        humidity: 45.0,
        smoke_adc: 1250,
        flame_raw: 220,
        sequence: 1,
      },
    };

    test('Rejects packet with missing temperature with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.payload.temperature;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('temperature');
    });

    test('Rejects packet with missing humidity with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.payload.humidity;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('humidity');
    });

    test('Rejects packet with missing smoke_adc with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.payload.smoke_adc;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('smoke_adc');
    });

    test('Rejects packet with missing flame_raw with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.payload.flame_raw;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('flame_raw');
    });

    test('Rejects packet with missing sequence with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.payload.sequence;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('sequence');
    });

    test('Rejects packet with negative sequence with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      p.payload.sequence = -5;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('non-negative integer');
    });

    test('Rejects packet with non-integer sequence with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      p.payload.sequence = 12.75;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('non-negative integer');
    });

    test('Rejects packet with missing RSSI metadata with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.rssi;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('rssi');
    });

    test('Rejects packet with out-of-range RSSI (-160 dBm) with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      p.rssi = -160.0;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('RSSI');
    });

    test('Rejects packet with missing SNR metadata with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      delete p.snr;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('snr');
    });

    test('Rejects packet with out-of-range SNR (+35 dB) with 400 Bad Request', () => {
      const p = JSON.parse(JSON.stringify(baseValid));
      p.snr = 35.0;
      const res = processIngestion(p);
      expect(res.success).toBe(false);
      expect(res.statusCode).toBe(400);
      expect(res.error).toContain('SNR');
    });
  });

  // =========================================================================
  // Phase 4 Hardening: Incident Debouncing
  // =========================================================================
  describe('Phase 4 Hardening: Incident Debouncing', () => {
    test('Consecutive packets with active flame update the incident snapshot rather than creating duplicate alerts', () => {
      const store = getStore();

      // First flame packet (seq 401)
      const packet1: IngestionPayload = {
        gateway_id: 'GW-DEMO-01',
        rssi: -68.0,
        snr: 9.0,
        payload: {
          node_id: 'NODE-DEMO-01',
          temperature: 42.0,
          humidity: 22.0,
          smoke_adc: 1800,
          flame_raw: 50,
          flame_alert: true,
          sequence: 401,
        },
      };

      const res1 = processIngestion(packet1);
      expect(res1.success).toBe(true);
      expect(res1.triggeredAlerts.length).toBe(1);
      expect(store.alerts.length).toBe(1);
      const incidentId = store.alerts[0].id;

      // Second consecutive flame packet (seq 402) - higher temperature
      const packet2: IngestionPayload = {
        gateway_id: 'GW-DEMO-01',
        rssi: -68.0,
        snr: 9.0,
        payload: {
          node_id: 'NODE-DEMO-01',
          temperature: 48.0,
          humidity: 20.0,
          smoke_adc: 1950,
          flame_raw: 35,
          flame_alert: true,
          sequence: 402,
        },
      };

      const res2 = processIngestion(packet2);
      expect(res2.success).toBe(true);
      // Debounced: Store contains only 1 alert (no new row created)
      expect(store.alerts.length).toBe(1);
      expect(store.alerts[0].id).toBe(incidentId);
      // Snapshot should be updated with new sensor reading
      expect(store.alerts[0].sensorSnapshot.temperature).toBe(48.0);
      expect(store.alerts[0].sensorSnapshot.flameRaw).toBe(35);
      // Returns the updated active alert reference
      expect(res2.triggeredAlerts.length).toBe(1);
      expect(res2.triggeredAlerts[0].id).toBe(incidentId);
    });
  });

  // =========================================================================
  // Phase 4 Hardening: HTTP Route Security & Authentication (POST /api/telemetry)
  // =========================================================================
  describe('Phase 4 Hardening: POST /api/telemetry Ingestion Endpoint Security', () => {
    const originalEnv = process.env.GATEWAY_API_KEY;

    test('Fails closed with HTTP 500 when GATEWAY_API_KEY is not configured on server', async () => {
      delete process.env.GATEWAY_API_KEY;

      const { POST } = await import('@/app/api/telemetry/route');
      const req = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer any-token',
        },
        body: JSON.stringify({ gateway_id: 'GW-DEMO-01' }),
      });

      const res = await POST(req as unknown as import('next/server').NextRequest);
      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.error).toContain('Server misconfiguration');
    });

    test('Fails closed with HTTP 500 when GATEWAY_API_KEY is an insecure placeholder', async () => {
      process.env.GATEWAY_API_KEY = 'replace_with_secure_gateway_token_here';

      const { POST } = await import('@/app/api/telemetry/route');
      const req = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer replace_with_secure_gateway_token_here',
        },
        body: JSON.stringify({ gateway_id: 'GW-DEMO-01' }),
      });

      const res = await POST(req as unknown as import('next/server').NextRequest);
      expect(res.status).toBe(500);
    });

    test('Rejects request with HTTP 401 when Authorization / x-api-key header is missing', async () => {
      process.env.GATEWAY_API_KEY = 'valid-test-key-phase4-9988';

      const { POST } = await import('@/app/api/telemetry/route');
      const req = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ gateway_id: 'GW-DEMO-01' }),
      });

      const res = await POST(req as unknown as import('next/server').NextRequest);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toContain('Unauthorized gateway');
    });

    test('Rejects request with HTTP 401 when token does not match GATEWAY_API_KEY', async () => {
      process.env.GATEWAY_API_KEY = 'valid-test-key-phase4-9988';

      const { POST } = await import('@/app/api/telemetry/route');
      const req = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer wrong-key-provided',
        },
        body: JSON.stringify({ gateway_id: 'GW-DEMO-01' }),
      });

      const res = await POST(req as unknown as import('next/server').NextRequest);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toContain('Invalid API key');
    });

    test('Accepts valid ingestion packet with Bearer token and returns HTTP 201', async () => {
      process.env.GATEWAY_API_KEY = 'valid-test-key-phase4-9988';

      const { POST } = await import('@/app/api/telemetry/route');
      const validPacket = {
        gateway_id: 'GW-DEMO-01',
        rssi: -66.0,
        snr: 9.0,
        payload: {
          node_id: 'NODE-DEMO-01',
          temperature: 23.5,
          humidity: 46.0,
          smoke_adc: 1200,
          flame_raw: 220,
          flame_alert: false,
          sequence: 801,
        },
      };

      const req = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid-test-key-phase4-9988',
        },
        body: JSON.stringify(validPacket),
      });

      const res = await POST(req as unknown as import('next/server').NextRequest);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.reading.nodeId).toBe('NODE-DEMO-01');
      expect(json.reading.packetSequence).toBe(801);

      // Re-sending same packet yields HTTP 200 OK duplicate ACK
      const reqDup = new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid-test-key-phase4-9988',
        },
        body: JSON.stringify(validPacket),
      });

      const resDup = await POST(reqDup as unknown as import('next/server').NextRequest);
      expect(resDup.status).toBe(200);
      const jsonDup = await resDup.json();
      expect(jsonDup.success).toBe(true);
      expect(jsonDup.duplicate).toBe(true);

      // Cleanup
      if (originalEnv) {
        process.env.GATEWAY_API_KEY = originalEnv;
      } else {
        delete process.env.GATEWAY_API_KEY;
      }
    });
  });
});

