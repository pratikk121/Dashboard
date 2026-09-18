'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from '@/components/Header';
import { OperatorDashboard } from '@/components/OperatorDashboard';
import { TelemetryCharts } from '@/components/TelemetryCharts';
import { FleetHardware } from '@/components/FleetHardware';
import { BridgeSimulator } from '@/components/BridgeSimulator';
import { SchemaViewer } from '@/components/SchemaViewer';
import { DeviceManagement } from '@/components/DeviceManagement';
import { EdgeNode, TelemetryReading, IncidentAlert, SystemStats } from '@/lib/types';
import { soundManager } from '@/lib/audio';

export default function WildfireCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<'tactical' | 'charts' | 'devices' | 'hardware' | 'bridge' | 'schema'>('tactical');
  const [nodes, setNodes] = useState<EdgeNode[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryReading[]>([]);
  const [alerts, setAlerts] = useState<IncidentAlert[]>([]);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('NODE-DEMO-01');
  const [autoIngest, setAutoIngest] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const prevCriticalCountRef = useRef<number>(0);

  // Fetch complete system state from backend API
  const fetchAllData = useCallback(async () => {
    try {
      const [nodesRes, telRes, alertsRes] = await Promise.all([
        fetch('/api/nodes'),
        fetch('/api/telemetry?limit=80'),
        fetch('/api/alerts'),
      ]);

      const nodesData = await nodesRes.json();
      const telData = await telRes.json();
      const alertsData = await alertsRes.json();

      if (nodesData.nodes) {
        setNodes(nodesData.nodes);
        setStats(nodesData.stats || null);
      }
      if (telData.readings) {
        setTelemetry(telData.readings);
      }
      if (alertsData.alerts) {
        setAlerts(alertsData.alerts);
        
        // Play emergency alarm if new critical alert appeared
        const currentCrit = alertsData.alerts.filter(
          (a: IncidentAlert) => a.status === 'ACTIVE' && a.severity === 'CRITICAL'
        ).length;
        if (currentCrit > prevCriticalCountRef.current) {
          soundManager.playEmergencyAlarm();
        }
        prevCriticalCountRef.current = currentCrit;
      }
    } catch (err) {
      console.error('Failed to poll system status:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial load with cleanup flag
  useEffect(() => {
    let ignore = false;
    const loadInitialData = async () => {
      try {
        const [nodesRes, telRes, alertsRes] = await Promise.all([
          fetch('/api/nodes'),
          fetch('/api/telemetry?limit=80'),
          fetch('/api/alerts'),
        ]);

        const nodesData = await nodesRes.json();
        const telData = await telRes.json();
        const alertsData = await alertsRes.json();

        if (ignore) return;

        if (nodesData.nodes) {
          setNodes(nodesData.nodes);
          setStats(nodesData.stats || null);
        }
        if (telData.readings) {
          setTelemetry(telData.readings);
        }
        if (alertsData.alerts) {
          setAlerts(alertsData.alerts);
        }
      } catch (err) {
        console.error('Initial load failed:', err);
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    };

    loadInitialData();
    return () => {
      ignore = true;
    };
  }, []);

  // Periodic polling for real telemetry updates from Supabase
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllData();
    }, 2500);

    return () => clearInterval(interval);
  }, [fetchAllData]);

  // Quick Ingestion Packet
  const handleQuickPacket = async () => {
    try {
      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId: selectedNodeId,
          temperature: 24.5,
          humidity: 45.0,
          smokeAdc: 1385,
          flameDetected: false,
          flameRaw: 220,
          gatewayId: 'GW-DESK-01',
          rawPayload: `${selectedNodeId},24.5,45.0,1385,0`,
        }),
      });
      const data = await res.json();
      if (data.reading) {
        soundManager.playPacketBlip();
      }
      fetchAllData();
    } catch (err) {
      console.error('Quick packet failed:', err);
    }
  };

  // Trigger Fire Test on Real API
  const handleTriggerFireTest = async (nodeId: string) => {
    try {
      soundManager.playEmergencyAlarm();
      await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          temperature: 56.4,
          humidity: 19.5,
          smokeAdc: 2380,
          flameDetected: true,
          flameRaw: 45,
          gatewayId: 'GW-DESK-01',
          rawPayload: `${nodeId},56.4,19.5,2380,1`,
        }),
      });
      fetchAllData();
    } catch (err) {
      console.error('Fire test failed:', err);
    }
  };

  // Trigger Smoke Spike on Real API
  const handleTriggerSmokeTest = async (nodeId: string) => {
    try {
      await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          temperature: 36.8,
          humidity: 32.0,
          smokeAdc: 2150,
          flameDetected: false,
          flameRaw: 215,
          gatewayId: 'GW-DESK-01',
          rawPayload: `${nodeId},36.8,32.0,2150,0`,
        }),
      });
      fetchAllData();
    } catch (err) {
      console.error('Smoke test failed:', err);
    }
  };

  // Acknowledge Alert
  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId,
          action: 'acknowledge',
          operatorName: 'Desk Dispatcher (Console)',
        }),
      });
      fetchAllData();
    } catch (err) {
      console.error('Failed to acknowledge alert:', err);
    }
  };

  // Resolve Alert
  const handleResolveAlert = async (alertId: string) => {
    try {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId,
          action: 'resolve',
          operatorName: 'Desk Dispatcher (Console)',
        }),
      });
      fetchAllData();
    } catch (err) {
      console.error('Failed to resolve alert:', err);
    }
  };

  // Update Node Config
  const handleUpdateNode = async (updated: Partial<EdgeNode> & { id: string }) => {
    try {
      await fetch('/api/nodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      fetchAllData();
    } catch (err) {
      console.error('Failed to update node:', err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Tactical Navigation Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stats={stats}
        autoIngest={autoIngest}
        setAutoIngest={setAutoIngest}
        onQuickSimulate={handleQuickPacket}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {isLoading && nodes.length === 0 ? (
          <div className="p-12 text-center font-mono text-xs text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mb-3" />
            <div>INITIALIZING LORA MESH INGESTION ENGINE...</div>
          </div>
        ) : (
          <>
            {activeTab === 'tactical' && (
              <OperatorDashboard
                nodes={nodes}
                telemetry={telemetry}
                alerts={alerts}
                selectedNodeId={selectedNodeId}
                setSelectedNodeId={setSelectedNodeId}
                onAcknowledgeAlert={handleAcknowledgeAlert}
                onResolveAlert={handleResolveAlert}
                onTriggerFireTest={handleTriggerFireTest}
                onTriggerSmokeTest={handleTriggerSmokeTest}
              />
            )}

            {activeTab === 'charts' && (
              <TelemetryCharts
                telemetry={telemetry}
                nodes={nodes}
                selectedNodeId={selectedNodeId}
                setSelectedNodeId={setSelectedNodeId}
                onRefresh={fetchAllData}
              />
            )}

            {activeTab === 'devices' && (
              <DeviceManagement onDataChanged={fetchAllData} />
            )}

            {activeTab === 'hardware' && (
              <FleetHardware
                nodes={nodes}
                selectedNodeId={selectedNodeId}
                setSelectedNodeId={setSelectedNodeId}
                onUpdateNode={handleUpdateNode}
              />
            )}

            {activeTab === 'bridge' && (
              <BridgeSimulator
                onTelemetryIngested={() => fetchAllData()}
                onRefreshAll={fetchAllData}
              />
            )}

            {activeTab === 'schema' && <SchemaViewer />}
          </>
        )}
      </main>

      {/* Persistent Mission-Control Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 py-3 px-4 text-xs font-mono text-slate-500 text-center">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            <span>Wildfire Command Center Cloud Tier v1.0</span>
            <span>•</span>
            <span>ESP32 + SX1278 (Ra-02 433 MHz LoRa)</span>
          </div>
          <div className="text-slate-600">
            Sensors: DHT22 (GPIO 27) • MQ-2 (GPIO 34) • IR Flame (GPIO 35) • Power: 6W Solar / TP4056 / 18650 / MT3608 5V
          </div>
        </div>
      </footer>
    </div>
  );
}
