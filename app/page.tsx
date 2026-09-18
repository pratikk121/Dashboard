'use client';

import React, { useState } from 'react';
import { Header } from '@/components/Header';
import { OperatorDashboard } from '@/components/OperatorDashboard';
import { FleetHardware } from '@/components/FleetHardware';
import { SchemaViewer } from '@/components/SchemaViewer';
import { DeviceManagement } from '@/components/DeviceManagement';
import { useRealtimeDashboard } from '@/lib/hooks/useRealtimeDashboard';
import { EdgeNode } from '@/lib/types';
import { Radio } from 'lucide-react';

export default function WildfireCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<'operations' | 'devices' | 'hardware' | 'schema'>('operations');

  const {
    nodes,
    gateways,
    telemetry,
    alerts,
    stats,
    selectedNodeId,
    setSelectedNodeId,
    isLoading,
    isRealtimeConnected,
    lastTelemetryAt,
    refreshAll,
    acknowledgeAlert,
    resolveAlert,
    getNodeHealth,
    getGatewayHealth,
  } = useRealtimeDashboard();

  // Update Node Config (Hardware / Thresholds)
  const handleUpdateNode = async (updated: Partial<EdgeNode> & { id: string }) => {
    try {
      await fetch('/api/nodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      refreshAll();
    } catch (err) {
      console.error('Failed to update node configuration:', err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Realtime SCADA Navigation Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stats={stats}
        isRealtimeConnected={isRealtimeConnected}
        lastTelemetryAt={lastTelemetryAt}
        onRefresh={refreshAll}
      />

      {/* Main Operations Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {isLoading && nodes.length === 0 ? (
          <div className="py-20 text-center font-mono text-xs text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mb-3" />
            <div className="tracking-widest uppercase text-slate-300 font-bold">
              Connecting to Physical Hardware Ingestion Pipeline...
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Establishing Realtime subscriptions on PostgreSQL tables
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'operations' && (
              <OperatorDashboard
                nodes={nodes}
                gateways={gateways}
                telemetry={telemetry}
                alerts={alerts}
                selectedNodeId={selectedNodeId}
                setSelectedNodeId={setSelectedNodeId}
                onAcknowledgeAlert={acknowledgeAlert}
                onResolveAlert={resolveAlert}
                getNodeHealth={getNodeHealth}
                getGatewayHealth={getGatewayHealth}
                onRefresh={refreshAll}
              />
            )}

            {activeTab === 'devices' && (
              <DeviceManagement onDataChanged={refreshAll} />
            )}

            {activeTab === 'hardware' && (
              <FleetHardware
                nodes={nodes}
                selectedNodeId={selectedNodeId}
                setSelectedNodeId={setSelectedNodeId}
                onUpdateNode={handleUpdateNode}
              />
            )}

            {activeTab === 'schema' && <SchemaViewer />}
          </>
        )}
      </main>

      {/* Persistent EOC Operational Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 py-3 px-4 text-xs font-mono text-slate-500 text-center">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full inline-block ${isRealtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>Wildfire Emergency Operations Center</span>
            <span>•</span>
            <span>Physical LoRa Demo Pipeline (ESP32 + SX1278 433 MHz)</span>
          </div>
          <div className="text-slate-600">
            Authoritative Ingestion: USB Serial &rarr; Python Bridge &rarr; Next.js API &rarr; Supabase PostgreSQL
          </div>
        </div>
      </footer>
    </div>
  );
}
