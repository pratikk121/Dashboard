'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { EdgeNode, TelemetryReading, IncidentAlert, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { ActiveIncidentsPanel } from '@/components/ActiveIncidentsPanel';
import { LiveTelemetryPanel } from '@/components/LiveTelemetryPanel';
import { DeviceHealthPanel } from '@/components/DeviceHealthPanel';
import { TelemetryCharts } from '@/components/TelemetryCharts';

// Dynamically import Leaflet GIS Map with SSR disabled
const OperatorMap = dynamic(
  () => import('@/components/OperatorMap').then((mod) => mod.OperatorMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[460px] bg-slate-100 rounded-md flex items-center justify-center border border-slate-200 text-xs text-slate-500">
        Loading geographic map...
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
}: OperatorDashboardProps) {
  return (
    <div className="space-y-5">
      {/* Primary Operations Grid: Dominant Map (Left) + Active Incidents (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Map dominates 8 columns */}
        <div className="lg:col-span-8 h-full min-h-[480px]">
          <OperatorMap
            nodes={nodes}
            gateways={gateways}
            telemetry={telemetry}
            alerts={alerts}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        </div>

        {/* Active Incidents occupies 4 columns */}
        <div className="lg:col-span-4 h-full min-h-[480px]">
          <ActiveIncidentsPanel
            alerts={alerts}
            nodes={nodes}
            onAcknowledgeAlert={onAcknowledgeAlert}
            onResolveAlert={onResolveAlert}
            onSelectNode={setSelectedNodeId}
          />
        </div>
      </div>

      {/* Selected Sensor Telemetry */}
      <div>
        <LiveTelemetryPanel
          nodes={nodes}
          gateways={gateways}
          telemetry={telemetry}
          selectedNodeId={selectedNodeId}
          setSelectedNodeId={setSelectedNodeId}
          getNodeHealth={getNodeHealth}
        />
      </div>

      {/* Device Health Status Table */}
      <div>
        <DeviceHealthPanel
          gateways={gateways}
          nodes={nodes}
          telemetry={telemetry}
          selectedNodeId={selectedNodeId}
          setSelectedNodeId={setSelectedNodeId}
          getNodeHealth={getNodeHealth}
          getGatewayHealth={getGatewayHealth}
        />
      </div>

      {/* Historical Telemetry Charts & Log */}
      <div>
        <TelemetryCharts
          telemetry={telemetry}
          nodes={nodes}
          selectedNodeId={selectedNodeId}
          setSelectedNodeId={setSelectedNodeId}
          onRefresh={onRefresh}
        />
      </div>
    </div>
  );
}
