'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { EdgeNode, TelemetryReading, IncidentAlert, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { ActiveIncidentsPanel } from '@/components/ActiveIncidentsPanel';
import { LiveTelemetryPanel } from '@/components/LiveTelemetryPanel';
import { DeviceHealthPanel } from '@/components/DeviceHealthPanel';
import { Map, AlertTriangle, Cpu } from 'lucide-react';

// Dynamically import Leaflet GIS Map with SSR disabled
const OperatorMap = dynamic(
  () => import('@/components/OperatorMap').then((mod) => mod.OperatorMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[300px] bg-slate-100 dark:bg-[#090d16] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 font-medium font-mono">
        INITIALIZING GIS MAP SUBSYSTEM...
      </div>
    ),
  }
);

interface OperatorDashboardProps {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  getNodeHealth: (node: EdgeNode) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
  getGatewayHealth: (gw: GatewayWithNodes) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
  onRefresh: () => void;
  theme?: 'light' | 'dark';
}

export function OperatorDashboard({
  nodes,
  gateways,
  telemetry,
  alerts,
  selectedNodeId,
  setSelectedNodeId,
  onAcknowledgeAlert,
  onResolveAlert,
  getNodeHealth,
  getGatewayHealth,
  onRefresh,
  theme = 'dark',
}: OperatorDashboardProps) {
  // Mobile / Tablet pane switcher (<1024px)
  const [mobilePane, setMobilePane] = useState<'map' | 'rail'>('map');
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);

  // Auto-collapse bottom fleet matrix on mobile viewports (<1024px) to maximize map viewport
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsDockCollapsed(true);
    }
  }, []);

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-slate-100 dark:bg-[#090d16]">
      {/* Mobile / Tablet Segment Switcher (<1024px only) */}
      <div className="lg:hidden h-8 bg-slate-900 text-slate-200 flex items-center justify-between px-3 shrink-0 text-xs border-b border-slate-800">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMobilePane('map')}
            className={`px-2.5 py-1 rounded flex items-center gap-1 text-[11px] font-medium transition-colors ${
              mobilePane === 'map' ? 'bg-sky-600 text-white font-bold' : 'text-slate-400'
            }`}
          >
            <Map className="w-3.5 h-3.5" />
            <span>GIS Map</span>
          </button>
          <button
            onClick={() => setMobilePane('rail')}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
              mobilePane === 'rail' ? 'bg-sky-600 text-white font-bold' : 'text-slate-400'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Incidents &amp; Node</span>
            {activeAlerts.length > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-red-600 text-white text-[9px] font-bold">
                {activeAlerts.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Operational Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left: Dominant GIS Map (68% on desktop) */}
        <div className={`flex-1 lg:w-[68%] h-full relative min-h-0 flex flex-col min-w-0 ${
          mobilePane === 'rail' ? 'hidden lg:flex' : 'flex'
        }`}>
          <OperatorMap
            nodes={nodes}
            gateways={gateways}
            telemetry={telemetry}
            alerts={alerts}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            theme={theme}
          />
        </div>

        {/* Right: Operational Incident Rail & Selected Node Inspector (32% on desktop) */}
        <div className={`lg:w-[32%] lg:min-w-[340px] lg:max-w-[420px] h-full flex flex-col border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c121e] min-h-0 overflow-hidden ${
          mobilePane === 'map' ? 'hidden lg:flex' : 'flex'
        }`}>
          {/* Top of rail: Incident Triage */}
          <ActiveIncidentsPanel
            alerts={alerts}
            nodes={nodes}
            onAcknowledgeAlert={onAcknowledgeAlert}
            onResolveAlert={onResolveAlert}
            onSelectNode={setSelectedNodeId}
          />

          {/* Remainder of rail: Selected Node Inspector */}
          <LiveTelemetryPanel
            nodes={nodes}
            gateways={gateways}
            telemetry={telemetry}
            selectedNodeId={selectedNodeId}
            setSelectedNodeId={setSelectedNodeId}
            getNodeHealth={getNodeHealth}
          />
        </div>
      </div>

      {/* Bottom: High-Density Collapsible Fleet Status Dock */}
      <DeviceHealthPanel
        gateways={gateways}
        nodes={nodes}
        telemetry={telemetry}
        selectedNodeId={selectedNodeId}
        setSelectedNodeId={setSelectedNodeId}
        getNodeHealth={getNodeHealth}
        getGatewayHealth={getGatewayHealth}
        isCollapsed={isDockCollapsed}
        onToggleCollapse={() => setIsDockCollapsed(!isDockCollapsed)}
      />
    </div>
  );
}
