'use client';

import React, { useState } from 'react';
import { Header, DashboardTab } from '@/components/Header';
import { OperatorDashboard } from '@/components/OperatorDashboard';
import { IncidentsView } from '@/components/IncidentsView';
import { DeviceManagement } from '@/components/DeviceManagement';
import { TelemetryCharts } from '@/components/TelemetryCharts';
import { FleetHardware } from '@/components/FleetHardware';
import { SchemaViewer } from '@/components/SchemaViewer';
import { useRealtimeDashboard } from '@/lib/hooks/useRealtimeDashboard';
import { EdgeNode } from '@/lib/types';
import { ShieldCheck, AlertTriangle, Radio, Server, Cpu, Layers, HardDrive } from 'lucide-react';

export default function WildfireCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [systemSubTab, setSystemSubTab] = useState<'hardware' | 'schema'>('hardware');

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
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      refreshAll();
    } catch (err) {
      console.error('Failed to update node configuration:', err);
    }
  };

  const criticalCount = stats?.criticalAlerts || 0;
  const activeIncidents = stats?.activeIncidents || 0;
  const isSystemAlert = criticalCount > 0 || activeIncidents > 0;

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

      {/* Compact Top Status Summary Strip */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {criticalCount > 0 ? (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold border border-red-200">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600 animate-pulse" />
                <span>FIRE ALERT: {criticalCount} Active Incident{criticalCount > 1 ? 's' : ''}</span>
              </span>
            ) : activeIncidents > 0 ? (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium border border-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>WARNING: {activeIncidents} Threshold Anomaly</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>System Nominal — Baseline Normal</span>
              </span>
            )}

            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="hidden sm:inline text-slate-500">
              RF Carrier: <strong className="text-slate-700 font-mono">433.0 MHz LoRa</strong>
            </span>
          </div>

          <div className="flex items-center gap-4 text-slate-600">
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Nodes:</span>
              <span className="font-mono font-medium text-slate-900">
                {stats.activeNodes} / {stats.totalNodes} Active
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Gateways:</span>
              <span className="font-mono font-medium text-slate-900">
                {gateways.length}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Transport:</span>
              <span className="text-slate-700 font-medium">
                {isRealtimeConnected ? 'Realtime WebSocket' : 'Polling Sync'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Operations Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* Honest Empty State Banner if zero nodes exist */}
        {!isLoading && nodes.length === 0 && (
          <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">No sensor nodes registered in database.</span>
                <p className="text-amber-800 mt-0.5">
                  Connect and register a physical gateway and sensor node to begin receiving live LoRa telemetry.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('devices')}
              className="px-3 py-1.5 rounded bg-amber-700 text-white font-medium hover:bg-amber-800 shrink-0 transition-colors shadow-xs"
            >
              Open Device Directory
            </button>
          </div>
        )}

        {isLoading && nodes.length === 0 ? (
          <div className="py-24 text-center text-xs text-slate-500 font-medium bg-white rounded-md border border-slate-200 shadow-xs">
            <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-slate-700 mb-3" />
            <div>Loading Operations Center and establishing Supabase connection...</div>
          </div>
        ) : (
          <>
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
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

            {/* TAB 2: INCIDENTS */}
            {activeTab === 'incidents' && (
              <IncidentsView
                alerts={alerts}
                nodes={nodes}
                onAcknowledgeAlert={acknowledgeAlert}
                onResolveAlert={resolveAlert}
                onSelectNode={(nodeId) => {
                  setSelectedNodeId(nodeId);
                  setActiveTab('overview');
                }}
              />
            )}

            {/* TAB 3: DEVICES */}
            {activeTab === 'devices' && (
              <DeviceManagement onDataChanged={refreshAll} />
            )}

            {/* TAB 4: TELEMETRY */}
            {activeTab === 'telemetry' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Telemetry Analysis &amp; Data Logging
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    High-resolution environmental time-series charts, LoRa RF link statistics, and Supabase ingestion logs.
                  </p>
                </div>

                <TelemetryCharts
                  telemetry={telemetry}
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  setSelectedNodeId={setSelectedNodeId}
                  onRefresh={refreshAll}
                />
              </div>
            )}

            {/* TAB 5: SYSTEM & SPECS */}
            {activeTab === 'system' && (
              <div className="space-y-4">
                {/* System Sub-Navigation */}
                <div className="bg-white border border-slate-200 rounded-md p-2 flex items-center gap-1 shadow-xs">
                  <button
                    onClick={() => setSystemSubTab('hardware')}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      systemSubTab === 'hardware'
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Hardware Specifications &amp; Pinouts</span>
                  </button>

                  <button
                    onClick={() => setSystemSubTab('schema')}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      systemSubTab === 'schema'
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>PostgreSQL Database Schema &amp; DDL</span>
                  </button>
                </div>

                {systemSubTab === 'hardware' && (
                  <FleetHardware
                    nodes={nodes}
                    selectedNodeId={selectedNodeId}
                    setSelectedNodeId={setSelectedNodeId}
                    onUpdateNode={handleUpdateNode}
                  />
                )}

                {systemSubTab === 'schema' && <SchemaViewer />}
              </div>
            )}
          </>
        )}
      </main>

      {/* Operations Footer */}
      <footer className="bg-white border-t border-slate-200 py-3 px-4 text-xs text-slate-500 text-center">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full inline-block ${isRealtimeConnected ? 'bg-emerald-600' : 'bg-amber-600'}`} />
            <span className="font-semibold text-slate-800">Wildfire Operations Center</span>
            <span>•</span>
            <span>SX1278 LoRa 433 MHz Physical Demonstration</span>
          </div>
          <div className="text-slate-500 text-[11px]">
            Pipeline: ESP32 Transmitter &rarr; SX1278 LoRa &rarr; Desk Gateway &rarr; USB Serial (115200) &rarr; Python Bridge &rarr; Next.js API &rarr; Supabase
          </div>
        </div>
      </footer>
    </div>
  );
}
