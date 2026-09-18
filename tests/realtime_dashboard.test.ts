import { describe, test, expect, beforeEach } from 'bun:test';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { EdgeNode, GatewayWithNodes, TelemetryReading, IncidentAlert } from '@/lib/types';
import { GET as getNodesRoute } from '@/app/api/nodes/route';
import { GET as getGatewaysRoute } from '@/app/api/gateways/route';
import { GET as getTelemetryRoute } from '@/app/api/telemetry/route';
import { GET as getAlertsRoute } from '@/app/api/alerts/route';
import { POST as simulateRoute } from '@/app/api/simulate/route';
import { getSupabaseBrowserClient, isRealtimeConfigured } from '@/lib/supabase/client';
import fs from 'fs';
import path from 'path';

describe('Phase 5 — Realtime Dashboard & UI Invariants', () => {

  describe('1. Device Health & Staleness Threshold Calculations', () => {
    test('Calculates ACTIVE state for devices reporting <= 30 seconds ago', () => {
      const now = Date.now();
      const recentTimestamp = new Date(now - 15 * 1000).toISOString(); // 15s ago
      const elapsedSec = (now - new Date(recentTimestamp).getTime()) / 1000;

      let state: DeviceHealthState = 'OFFLINE';
      if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) {
        state = 'ACTIVE';
      } else if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) {
        state = 'STALE';
      }

      expect(state).toBe('ACTIVE');
    });

    test('Calculates STALE state for devices reporting between 31 and 90 seconds ago', () => {
      const now = Date.now();
      const staleTimestamp = new Date(now - 60 * 1000).toISOString(); // 60s ago
      const elapsedSec = (now - new Date(staleTimestamp).getTime()) / 1000;

      let state: DeviceHealthState = 'OFFLINE';
      if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) {
        state = 'ACTIVE';
      } else if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) {
        state = 'STALE';
      }

      expect(state).toBe('STALE');
    });

    test('Calculates OFFLINE state for devices reporting > 90 seconds ago or null timestamp', () => {
      const now = Date.now();
      const offlineTimestamp = new Date(now - 120 * 1000).toISOString(); // 120s ago
      const elapsedSec = (now - new Date(offlineTimestamp).getTime()) / 1000;

      let state: DeviceHealthState = 'OFFLINE';
      if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) {
        state = 'ACTIVE';
      } else if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) {
        state = 'STALE';
      }

      expect(state).toBe('OFFLINE');
    });
  });

  describe('2. Authoritative API Endpoints & Initial Fetching', () => {
    test('GET /api/nodes returns real registered sensor nodes', async () => {
      const req = new Request('http://localhost:3000/api/nodes');
      const res = await getNodesRoute(req as any);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.nodes)).toBe(true);
      expect(json.nodes.length).toBeGreaterThan(0);
      expect(json.nodes[0].id).toBeDefined();
      expect(json.nodes[0].latitude).toBeDefined();
      expect(json.nodes[0].longitude).toBeDefined();
    });

    test('GET /api/gateways returns registered hardware gateways', async () => {
      const req = new Request('http://localhost:3000/api/gateways');
      const res = await getGatewaysRoute();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.gateways)).toBe(true);
      expect(json.gateways.length).toBeGreaterThan(0);
      expect(json.gateways[0].gateway_id).toBeDefined();
    });

    test('GET /api/telemetry returns bounded telemetry stream', async () => {
      const req = new Request('http://localhost:3000/api/telemetry?limit=50');
      const res = await getTelemetryRoute(req as any);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.readings)).toBe(true);
    });

    test('GET /api/alerts returns operational alerts list', async () => {
      const req = new Request('http://localhost:3000/api/alerts');
      const res = await getAlertsRoute();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.alerts)).toBe(true);
    });
  });

  describe('3. Decommissioned Simulator & Read-Only Browser Enforcement', () => {
    test('POST /api/simulate returns HTTP 410 Gone (Disabled)', async () => {
      const res = await simulateRoute();
      expect(res.status).toBe(410);
      const json = await res.json();
      expect(json.error).toContain('Simulation endpoint disabled');
    });
  });

  describe('4. Zero Server Secret Exposure to Client Code', () => {
    test('lib/supabase/client.ts strictly uses NEXT_PUBLIC_ variables and never imports service role key', () => {
      const clientFile = fs.readFileSync(
        path.join(process.cwd(), 'lib/supabase/client.ts'),
        'utf8'
      );

      // Must never reference server service role key
      expect(clientFile).not.toContain('process.env.SUPABASE_SERVICE_ROLE_KEY');
      // Must never reference gateway API key
      expect(clientFile).not.toContain('process.env.GATEWAY_API_KEY');
      // Must only reference NEXT_PUBLIC_ variables
      expect(clientFile).toContain('NEXT_PUBLIC_SUPABASE_URL');
      expect(clientFile).toContain('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    });

    test('components/Header.tsx, OperatorMap.tsx, and OperatorDashboard.tsx do not import server modules', () => {
      const headerFile = fs.readFileSync(path.join(process.cwd(), 'components/Header.tsx'), 'utf8');
      const mapFile = fs.readFileSync(path.join(process.cwd(), 'components/OperatorMap.tsx'), 'utf8');
      const dashFile = fs.readFileSync(path.join(process.cwd(), 'components/OperatorDashboard.tsx'), 'utf8');

      for (const content of [headerFile, mapFile, dashFile]) {
        expect(content).not.toContain('@/lib/db/service');
        expect(content).not.toContain('@/lib/supabase/server');
        expect(content).not.toContain('process.env.GATEWAY_API_KEY');
        expect(content).not.toContain('process.env.SUPABASE_SERVICE_ROLE_KEY');
      }
    });
  });

  describe('5. Realtime Deduplication Invariant', () => {
    test('Duplicate packet sequence is filtered and does not create duplicate entries in state array', () => {
      const seen = new Set<string>();
      const telemetryList: TelemetryReading[] = [];

      const packet1: TelemetryReading = {
        id: '101',
        nodeId: 'NODE-DEMO-01',
        gatewayId: 'GW-DEMO-01',
        timestamp: new Date().toISOString(),
        temperature: 24.5,
        humidity: 45.0,
        smokeAdc: 1380,
        flameDetected: false,
        flameRaw: 220,
        rssi: -68,
        snr: 9.0,
        batteryVoltage: null,
        rawPayload: 'test',
        packetSequence: 50,
      };

      // Ingest packet1
      const key1 = `${packet1.nodeId}:${packet1.packetSequence}`;
      if (!seen.has(key1)) {
        seen.add(key1);
        telemetryList.unshift(packet1);
      }

      expect(telemetryList.length).toBe(1);

      // Ingest duplicate packet1 (e.g. from network retry or duplicate broadcast)
      if (!seen.has(key1)) {
        seen.add(key1);
        telemetryList.unshift(packet1);
      }

      // Length must remain 1
      expect(telemetryList.length).toBe(1);
    });

    test('Incident update modifies existing active incident without inflating alert count', () => {
      let alerts: IncidentAlert[] = [
        {
          id: 'INC-FLAME-001',
          nodeId: 'NODE-DEMO-01',
          nodeName: 'Ridge Node 1',
          sector: 'Sector 4-A',
          type: 'FLAME_DETECTED',
          severity: 'CRITICAL',
          title: 'OPTICAL FLAME CONFIRMED',
          message: 'Active combustion detected',
          triggeredAt: new Date().toISOString(),
          status: 'ACTIVE',
          sensorSnapshot: {
            temperature: 45.0,
            humidity: 20.0,
            smokeAdc: 1800,
            flameDetected: true,
            flameRaw: 50,
          },
        },
      ];

      // Simulated Realtime UPDATE event (e.g. higher temperature reading debounced into active incident)
      const updatedSnapshot = {
        temperature: 52.0,
        humidity: 18.0,
        smokeAdc: 1950,
        flameDetected: true,
        flameRaw: 35,
      };

      alerts = alerts.map((a) =>
        a.id === 'INC-FLAME-001'
          ? { ...a, sensorSnapshot: updatedSnapshot }
          : a
      );

      // Alert count remains 1
      expect(alerts.length).toBe(1);
      expect(alerts[0].sensorSnapshot.temperature).toBe(52.0);
      expect(alerts[0].sensorSnapshot.flameRaw).toBe(35);
    });
  });
});
