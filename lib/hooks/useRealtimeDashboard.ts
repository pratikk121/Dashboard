'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getSupabaseBrowserClient, isRealtimeConfigured } from '@/lib/supabase/client';
import { 
  EdgeNode, 
  TelemetryReading, 
  IncidentAlert, 
  GatewayWithNodes, 
  SystemStats, 
  TelemetryRow, 
  IncidentRow, 
  SensorNodeRow, 
  GatewayRow,
  NodeStatus 
} from '@/lib/types';
import { soundManager } from '@/lib/audio';

export type DeviceHealthState = 'ACTIVE' | 'STALE' | 'OFFLINE' | 'REGISTERED';
export type DeviceOperationalState = 'ONLINE' | 'STALE' | 'LINK_LOST' | 'REGISTERED';
export type DeviceOperationalStatus = DeviceOperationalState;

export interface DashboardRealtimeState {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  stats: SystemStats;
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  isLoading: boolean;
  isRealtimeConnected: boolean;
  realtimeStatus: 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';
  realtimeError: string | null;
  lastEventAt: Date | null;
  lastTelemetryAt: Date | null;
  refreshAll: () => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  resolveAlert: (alertId: string) => Promise<void>;
  getNodeHealth: (node: EdgeNode) => { state: DeviceHealthState; label: string; operationalState?: DeviceOperationalStatus; elapsedSeconds: number | null };
  getGatewayHealth: (gw: GatewayWithNodes) => { state: DeviceHealthState; label: string; operationalState?: DeviceOperationalStatus; elapsedSeconds: number | null };
}

// Operational staleness thresholds (documented for 1-2 node hardware demo):
// Active: <= 30 seconds
// Stale: 30 to 90 seconds
// Offline: > 90 seconds or never reported
export const STALENESS_THRESHOLDS = {
  ACTIVE_SECONDS: 30,
  STALE_SECONDS: 90,
};

export function useRealtimeDashboard(): DashboardRealtimeState {
  const [nodes, setNodes] = useState<EdgeNode[]>([]);
  const [gateways, setGateways] = useState<GatewayWithNodes[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryReading[]>([]);
  const [alerts, setAlerts] = useState<IncidentAlert[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error'>(() => {
    return isRealtimeConfigured() ? 'connecting' : 'disconnected';
  });
  const [realtimeError, setRealtimeError] = useState<string | null>(() => {
    return isRealtimeConfigured() ? null : 'Supabase Realtime not configured. Operating in direct database fetch mode.';
  });
  const [lastEventAt, setLastEventAt] = useState<Date | null>(null);
  const [lastTelemetryAt, setLastTelemetryAt] = useState<Date | null>(null);

  // In-memory deduplication refs to guard against rapid duplicate events
  const seenTelemetryKeys = useRef<Set<string>>(new Set());
  const prevCriticalCount = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  // Fetch initial baseline data from API routes
  const fetchAllData = useCallback(async () => {
    try {
      const [nodesRes, gwRes, telRes, alertsRes] = await Promise.all([
        fetch('/api/nodes'),
        fetch('/api/gateways'),
        fetch('/api/telemetry?limit=80'),
        fetch('/api/alerts'),
      ]);

      const [nodesData, gwData, telData, alertsData] = await Promise.all([
        nodesRes.json(),
        gwRes.json(),
        telRes.json(),
        alertsRes.json(),
      ]);

      if (!mountedRef.current) return;

      if (Array.isArray(nodesData.nodes)) {
        setNodes(nodesData.nodes);
        if (nodesData.nodes.length > 0) {
          if (!selectedNodeId || !nodesData.nodes.some((n: EdgeNode) => n.id === selectedNodeId)) {
            setSelectedNodeId(nodesData.nodes[0].id);
          }
        } else {
          setSelectedNodeId('');
        }
      }

      if (Array.isArray(gwData.gateways)) {
        setGateways(gwData.gateways);
      }

      if (Array.isArray(telData.readings)) {
        setTelemetry(telData.readings);
        // Populate deduplication set
        telData.readings.forEach((r: TelemetryReading) => {
          if (r.packetSequence !== undefined && r.packetSequence !== null) {
            seenTelemetryKeys.current.add(`${r.nodeId}:${r.packetSequence}`);
          }
          if (r.id) {
            seenTelemetryKeys.current.add(`id:${r.id}`);
          }
        });
        if (telData.readings.length > 0) {
          setLastTelemetryAt(new Date(telData.readings[0].timestamp));
        }
      }

      if (Array.isArray(alertsData.alerts)) {
        setAlerts(alertsData.alerts);
        const criticalCount = alertsData.alerts.filter(
          (a: IncidentAlert) => a.status === 'ACTIVE' && a.severity === 'CRITICAL'
        ).length;
        if (criticalCount > prevCriticalCount.current) {
          soundManager.playEmergencyAlarm();
        }
        prevCriticalCount.current = criticalCount;
      }
    } catch (err: unknown) {
      console.error('Failed to fetch initial dashboard data:', err);
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [selectedNodeId]);

  // Initial load
  useEffect(() => {
    mountedRef.current = true;
    void (async () => {
      await fetchAllData();
    })();
    return () => {
      mountedRef.current = false;
    };
  }, [fetchAllData]);

  // Supabase Realtime Subscription (Postgres Changes)
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase || !isRealtimeConfigured()) {
      return;
    }

    const channel = supabase.channel('wildfire-dashboard-realtime', {
      config: {
        broadcast: { self: false },
      },
    });

    // 1. New Telemetry Ingestion (INSERT on telemetry table)
    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'telemetry' },
      (payload) => {
        const row = payload.new as TelemetryRow;
        if (!row || !row.node_id) return;

        // Deduplication check
        const dedupKey = row.packet_sequence !== undefined && row.packet_sequence !== null
          ? `${row.node_id}:${row.packet_sequence}`
          : `id:${row.id}`;

        if (seenTelemetryKeys.current.has(dedupKey)) {
          return;
        }
        seenTelemetryKeys.current.add(dedupKey);

        const newReading: TelemetryReading = {
          id: String(row.id),
          nodeId: row.node_id,
          gatewayId: row.gateway_id || 'UNKNOWN',
          timestamp: row.server_receive_timestamp || row.created_at || new Date().toISOString(),
          temperature: Number(row.temperature),
          humidity: Number(row.humidity),
          smokeAdc: Number(row.smoke_adc),
          flameDetected: Boolean(row.flame_detected),
          flameRaw: row.flame_raw !== null ? Number(row.flame_raw) : 220,
          rssi: Number(row.rssi),
          snr: Number(row.snr),
          batteryVoltage: null,
          rawPayload: row.raw_payload || '',
          packetSequence: row.packet_sequence !== null ? Number(row.packet_sequence) : undefined,
          deviceTimestampMs: row.device_timestamp_ms ?? null,
          gatewayReceivedMs: row.gateway_received_ms ?? null,
        };

        setLastTelemetryAt(new Date(newReading.timestamp));
        setLastEventAt(new Date());

        // Prepend reading to telemetry state (capped at 100 entries)
        setTelemetry((prev) => [newReading, ...prev.slice(0, 99)]);

        // Update corresponding node's last telemetry and status
        setNodes((prevNodes) =>
          prevNodes.map((n) => {
            if (n.id === row.node_id) {
              const isFlame = newReading.flameDetected || newReading.flameRaw < 100;
              const isSmoke = newReading.smokeAdc >= 2000;
              const newStatus: NodeStatus = isFlame || isSmoke ? 'CRITICAL' : 'ONLINE';
              return {
                ...n,
                lastTelemetryAt: newReading.timestamp,
                status: newStatus,
                latestTelemetry: {
                  temperature: newReading.temperature,
                  humidity: newReading.humidity,
                  smokeAdc: newReading.smokeAdc,
                  flameDetected: newReading.flameDetected,
                  flameRaw: newReading.flameRaw,
                  rssi: newReading.rssi,
                  snr: newReading.snr,
                  timestamp: newReading.timestamp,
                },
              };
            }
            return n;
          })
        );
      }
    );

    // 2. Incident Creation (INSERT on incidents table)
    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'incidents' },
      (payload) => {
        const row = payload.new as IncidentRow;
        if (!row || !row.id) return;

        setLastEventAt(new Date());

        const newAlert: IncidentAlert = {
          id: row.id,
          nodeId: row.node_id,
          nodeName: `Node ${row.node_id}`,
          sector: 'Field Sector',
          type: (row.title && row.title.includes('FLAME')) ? 'FLAME_DETECTED' : 'SMOKE_SPIKE',
          severity: row.severity || 'CRITICAL',
          title: row.title,
          message: row.message,
          triggeredAt: row.detection_timestamp || row.created_at || new Date().toISOString(),
          status: row.status || 'ACTIVE',
          sensorSnapshot: {
            temperature: Number(row.relevant_telemetry?.temperature ?? 0),
            humidity: Number(row.relevant_telemetry?.humidity ?? 0),
            smokeAdc: Number(row.relevant_telemetry?.smoke_adc ?? 0),
            flameDetected: Boolean(row.relevant_telemetry?.flame_detected),
            flameRaw: Number(row.relevant_telemetry?.flame_raw ?? 220),
          },
        };

        if (newAlert.severity === 'CRITICAL' && newAlert.status === 'ACTIVE') {
          soundManager.playEmergencyAlarm();
        }

        setAlerts((prev) => {
          const exists = prev.some((a) => a.id === newAlert.id);
          if (exists) return prev;
          return [newAlert, ...prev];
        });
      }
    );

    // 3. Incident Updates (UPDATE on incidents table - debouncing or status change)
    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'incidents' },
      (payload) => {
        const row = payload.new as IncidentRow;
        if (!row || !row.id) return;

        setLastEventAt(new Date());

        setAlerts((prev) =>
          prev.map((alert) => {
            if (alert.id === row.id) {
              return {
                ...alert,
                status: row.status,
                title: row.title,
                message: row.message,
                sensorSnapshot: {
                  temperature: Number(row.relevant_telemetry?.temperature ?? alert.sensorSnapshot.temperature),
                  humidity: Number(row.relevant_telemetry?.humidity ?? alert.sensorSnapshot.humidity),
                  smokeAdc: Number(row.relevant_telemetry?.smoke_adc ?? alert.sensorSnapshot.smokeAdc),
                  flameDetected: Boolean(row.relevant_telemetry?.flame_detected ?? alert.sensorSnapshot.flameDetected),
                  flameRaw: Number(row.relevant_telemetry?.flame_raw ?? alert.sensorSnapshot.flameRaw),
                },
              };
            }
            return alert;
          })
        );
      }
    );

    // 4. Sensor Node Updates (UPDATE on sensor_nodes table)
    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'sensor_nodes' },
      (payload) => {
        const row = payload.new as SensorNodeRow;
        if (!row || !row.node_id) return;

        setLastEventAt(new Date());

        setNodes((prev) =>
          prev.map((node) => {
            if (node.id === row.node_id) {
              return {
                ...node,
                name: row.name || node.name,
                status: row.status || node.status,
                gatewayId: row.gateway_id ?? node.gatewayId,
                latitude: Number(row.latitude) || node.latitude,
                longitude: Number(row.longitude) || node.longitude,
                elevationMeters: row.elevation ?? node.elevationMeters,
                sector: row.sector || node.sector,
                batteryVoltage: row.battery_voltage !== null ? Number(row.battery_voltage) : node.batteryVoltage,
                batteryPercentage: row.battery_percentage !== null ? Number(row.battery_percentage) : node.batteryPercentage,
                lastTelemetryAt: row.last_telemetry_at || node.lastTelemetryAt,
              };
            }
            return node;
          })
        );
      }
    );

    // 5. Gateway Updates (UPDATE on gateways table)
    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'gateways' },
      (payload) => {
        const row = payload.new as GatewayRow;
        if (!row || !row.gateway_id) return;

        setLastEventAt(new Date());

        setGateways((prev) =>
          prev.map((gw) => {
            if (gw.gateway_id === row.gateway_id) {
              return {
                ...gw,
                name: row.name || gw.name,
                status: row.status || gw.status,
                location: row.location || gw.location,
                last_heartbeat: row.last_heartbeat || gw.last_heartbeat,
              };
            }
            return gw;
          })
        );
      }
    );

    // Track connection state
    channel.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        setRealtimeStatus('connected');
        setRealtimeError(null);
      } else if (status === 'CHANNEL_ERROR') {
        setRealtimeStatus('error');
        setRealtimeError(err?.message || 'Realtime subscription error');
      } else if (status === 'TIMED_OUT') {
        setRealtimeStatus('reconnecting');
      } else if (status === 'CLOSED') {
        setRealtimeStatus('disconnected');
      }
    });

    // Slow fallback refresh (every 30 seconds) ONLY to refresh staleness timers if quiet
    const stalenessInterval = setInterval(() => {
      // Trigger a re-render of staleness timers
      setLastEventAt(new Date());
    }, 15000);

    return () => {
      clearInterval(stalenessInterval);
      supabase.removeChannel(channel);
    };
  }, []);

  // Compute Device Staleness & Operational State
  const getNodeHealth = useCallback((node: EdgeNode): { 
    state: DeviceHealthState; 
    label: string; 
    operationalState: DeviceOperationalStatus; 
    elapsedSeconds: number | null 
  } => {
    // If device has never reported telemetry, it is legitimately registered in standby state
    if (!node.lastTelemetryAt) {
      return { 
        state: 'REGISTERED', 
        label: 'Awaiting telemetry', 
        operationalState: 'REGISTERED', 
        elapsedSeconds: null 
      };
    }
    const elapsedMs = Date.now() - new Date(node.lastTelemetryAt).getTime();
    const elapsedSec = Math.max(0, Math.round(elapsedMs / 1000));

    if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) {
      return { 
        state: 'ACTIVE', 
        label: `${elapsedSec}s ago (Online)`, 
        operationalState: 'ONLINE', 
        elapsedSeconds: elapsedSec 
      };
    }
    if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) {
      return { 
        state: 'STALE', 
        label: `${elapsedSec}s ago (Stale)`, 
        operationalState: 'STALE', 
        elapsedSeconds: elapsedSec 
      };
    }
    return { 
      state: 'OFFLINE', 
      label: `${Math.round(elapsedSec / 60)}m ago (Link Lost)`, 
      operationalState: 'LINK_LOST', 
      elapsedSeconds: elapsedSec 
    };
  }, []);

  const getGatewayHealth = useCallback((gw: GatewayWithNodes): { 
    state: DeviceHealthState; 
    label: string; 
    operationalState: DeviceOperationalStatus; 
    elapsedSeconds: number | null 
  } => {
    const timestamp = gw.last_heartbeat;
    if (!timestamp) {
      return { 
        state: 'REGISTERED', 
        label: 'No heartbeat recorded', 
        operationalState: 'REGISTERED', 
        elapsedSeconds: null 
      };
    }
    const elapsedMs = Date.now() - new Date(timestamp).getTime();
    const elapsedSec = Math.max(0, Math.round(elapsedMs / 1000));

    if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) {
      return { 
        state: 'ACTIVE', 
        label: `${elapsedSec}s ago (Online)`, 
        operationalState: 'ONLINE', 
        elapsedSeconds: elapsedSec 
      };
    }
    if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) {
      return { 
        state: 'STALE', 
        label: `${elapsedSec}s ago (Stale)`, 
        operationalState: 'STALE', 
        elapsedSeconds: elapsedSec 
      };
    }
    return { 
      state: 'OFFLINE', 
      label: `${Math.round(elapsedSec / 60)}m ago (Link Lost)`, 
      operationalState: 'LINK_LOST', 
      elapsedSeconds: elapsedSec 
    };
  }, []);

  // Compute Live System Stats from actual state
  const activeAlertsCount = alerts.filter((a) => a.status === 'ACTIVE').length;
  const criticalAlertsCount = alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length;
  const reportingNodesCount = nodes.filter((n) => getNodeHealth(n).state === 'ACTIVE').length;
  const activeGatewaysCount = gateways.filter((g) => getGatewayHealth(g).state === 'ACTIVE').length;

  const stats: SystemStats = {
    totalNodes: nodes.length,
    onlineNodes: reportingNodesCount,
    activeNodes: reportingNodesCount,
    criticalAlerts: criticalAlertsCount,
    activeIncidents: activeAlertsCount,
    warningAlerts: activeAlertsCount - criticalAlertsCount,
    averageBatteryPct: null,
    packetsIngestedLastHour: telemetry.length,
    totalPacketsReceived: telemetry.length,
    fireDangerLevel: criticalAlertsCount > 0 ? 'EXTREME' : activeAlertsCount > 0 ? 'HIGH' : 'LOW',
    meshHealthPercentage: nodes.length > 0 ? Math.round((reportingNodesCount / nodes.length) * 100) : 0,
    activeGateways: activeGatewaysCount,
    totalGateways: gateways.length,
    lastPacketReceivedAt: lastTelemetryAt ? lastTelemetryAt.toISOString() : '',
    lastPacketAt: lastTelemetryAt ? lastTelemetryAt.toISOString() : null,
  };

  // Acknowledge Incident
  const acknowledgeAlert = async (alertId: string) => {
    try {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId,
          action: 'acknowledge',
          operatorName: 'Operator Console',
        }),
      });
      // Optimistic local update
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: 'ACKNOWLEDGED' } : a))
      );
    } catch (err: unknown) {
      console.error('Failed to acknowledge alert:', err);
    }
  };

  // Resolve Incident
  const resolveAlert = async (alertId: string) => {
    try {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId,
          action: 'resolve',
          operatorName: 'Operator Console',
        }),
      });
      // Optimistic local update
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: 'RESOLVED' } : a))
      );
    } catch (err: unknown) {
      console.error('Failed to resolve alert:', err);
    }
  };

  return {
    nodes,
    gateways,
    telemetry,
    alerts,
    stats,
    selectedNodeId,
    setSelectedNodeId,
    isLoading,
    isRealtimeConnected: realtimeStatus === 'connected',
    realtimeStatus,
    realtimeError,
    lastEventAt,
    lastTelemetryAt,
    refreshAll: fetchAllData,
    acknowledgeAlert,
    resolveAlert,
    getNodeHealth,
    getGatewayHealth,
  };
}
