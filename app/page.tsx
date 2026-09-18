'use client';

import React, { useState } from 'react';
import { Header } from '@/components/Header';
import { OperatorDashboard } from '@/components/OperatorDashboard';
import { FleetHardware } from '@/components/FleetHardware';
import { SchemaViewer } from '@/components/SchemaViewer';
import { DeviceManagement } from '@/components/DeviceManagement';
import { useRealtimeDashboard } from '@/lib/hooks/useRealtimeDashboard';
import { EdgeNode } from '@/lib/types';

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
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans">
      {/* Operations Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stats={stats}
        isRealtimeConnected={isRealtimeConnected}
        lastTelemetryAt={lastTelemetryAt}
        onRefresh={refreshAll}
      />

      {/* Main Operations Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {isLoading && nodes.length === 0 ? (
          <div className="py-24 text-center text-xs text-slate-500 font-medium">
            <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-slate-700 mb-3" />
            <div>Loading Operations Center and connecting to Realtime stream...</div>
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

      {/* Operations Footer */}
      <footer className="bg-white border-t border-slate-200 py-3 px-4 text-xs text-slate-500 text-center">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full inline-block ${isRealtimeConnected ? 'bg-emerald-600' : 'bg-amber-600'}`} />
            <span className="font-semibold text-slate-700">Wildfire Operations Center</span>
            <span>•</span>
            <span>LoRa 433 MHz Physical Demonstration</span>
          </div>
          <div className="text-slate-500">
            Authoritative Pipeline: ESP32 Sensor &rarr; SX1278 LoRa &rarr; Gateway &rarr; USB Serial &rarr; Python Bridge &rarr; Next.js &rarr; Supabase
          </div>
        </div>
      </footer>
    </div>
  );
}
