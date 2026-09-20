'use client';

import React, { useState } from 'react';
import { Header, DashboardTab } from '@/components/Header';
import { OperatorDashboard } from '@/components/OperatorDashboard';
import { DeviceManagement } from '@/components/DeviceManagement';
import { TelemetryCharts } from '@/components/TelemetryCharts';
import { FleetHardware } from '@/components/FleetHardware';
import { SchemaViewer } from '@/components/SchemaViewer';
import { useRealtimeDashboard } from '@/lib/hooks/useRealtimeDashboard';
import { EdgeNode } from '@/lib/types';
import { Server, Cpu, HardDrive } from 'lucide-react';

export default function WildfireCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('operations');
  const [systemSubTab, setSystemSubTab] = useState<'devices' | 'hardware' | 'schema'>('devices');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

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

  const handleToggleTheme = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  // Normalize active tab (support legacy 'overview', 'devices', 'incidents' if triggered)
  const isOperationsView = activeTab === 'operations' || activeTab === 'overview' || activeTab === 'incidents';
  const isTelemetryView = activeTab === 'telemetry';
  const isSystemView = activeTab === 'system' || activeTab === 'devices';

  return (
    <div className="h-[100dvh] min-h-[100dvh] w-screen overflow-hidden bg-slate-100 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col font-sans select-auto">
      {/* 1. Command Bar (44px) */}
      <Header
        activeTab={isOperationsView ? 'operations' : isTelemetryView ? 'telemetry' : 'system'}
        setActiveTab={setActiveTab}
        stats={stats}
        isRealtimeConnected={isRealtimeConnected}
        lastTelemetryAt={lastTelemetryAt}
        onRefresh={refreshAll}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* 2. Main Workstation Area */}
      {isLoading && nodes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-600 font-medium">
          <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-slate-700 mb-2" />
          <div>Initializing Operations Center &amp; Connecting to Telemetry Stream...</div>
        </div>
      ) : (
        <>
          {/* VIEW 1: OPERATIONS (100dvh GIS Workstation - Default) */}
          {isOperationsView && (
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

          {/* VIEW 2: TELEMETRY (Deep historical charts, search & export) */}
          {isTelemetryView && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 select-auto">
              <div className="max-w-7xl mx-auto space-y-4">
                <div className="bg-white border border-slate-200 rounded-xs p-3.5 shadow-xs flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 tracking-tight uppercase">
                      Telemetry Stream &amp; Environmental Analytics
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Multi-sensor time-series graphs, RF link quality distribution, and persistent Supabase ingestion records.
                    </p>
                  </div>
                </div>

                <TelemetryCharts
                  telemetry={telemetry}
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  setSelectedNodeId={setSelectedNodeId}
                  onRefresh={refreshAll}
                />
              </div>
            </div>
          )}

          {/* VIEW 3: SYSTEM (Fleet provisioning, hardware specs, pinouts, database DDL) */}
          {isSystemView && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 select-auto">
              <div className="max-w-7xl mx-auto space-y-4">
                {/* System Sub-Navigation */}
                <div className="bg-white border border-slate-200 rounded-xs p-1.5 flex flex-wrap items-center gap-1 shadow-xs">
                  <button
                    onClick={() => setSystemSubTab('devices')}
                    className={`px-3 py-1.5 rounded-xs text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      systemSubTab === 'devices'
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>Device Directory &amp; Provisioning</span>
                  </button>

                  <button
                    onClick={() => setSystemSubTab('hardware')}
                    className={`px-3 py-1.5 rounded-xs text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      systemSubTab === 'hardware'
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Hardware Specifications, Pinouts &amp; Firmware</span>
                  </button>

                  <button
                    onClick={() => setSystemSubTab('schema')}
                    className={`px-3 py-1.5 rounded-xs text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      systemSubTab === 'schema'
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>PostgreSQL Database Schema &amp; DDL</span>
                  </button>
                </div>

                {systemSubTab === 'devices' && (
                  <DeviceManagement onDataChanged={refreshAll} />
                )}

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
            </div>
          )}
        </>
      )}
    </div>
  );
}
