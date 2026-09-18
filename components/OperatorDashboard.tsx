'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { EdgeNode, TelemetryReading, IncidentAlert, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { ActiveIncidentsPanel } from '@/components/ActiveIncidentsPanel';
import { LiveTelemetryPanel } from '@/components/LiveTelemetryPanel';
import { DeviceHealthPanel } from '@/components/DeviceHealthPanel';
import { TelemetryCharts } from '@/components/TelemetryCharts';
import { Compass, Flame } from 'lucide-react';

// Dynamically import Leaflet GIS Map with SSR disabled
const OperatorMap = dynamic(
  () => import('@/components/OperatorMap').then((mod) => mod.OperatorMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] bg-slate-950 rounded-lg flex flex-col items-center justify-center border border-slate-800 text-xs font-mono text-slate-500">
        <Compass className="w-8 h-8 text-amber-500/60 animate-spin mb-2" />
        <span>INITIALIZING GIS TOPOLOGY...</span>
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
  const activeFireAlert = alerts.find(
    (a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL'
  );

  return (
    <div className="space-y-6">
      {/* Active Fire Critical Emergency Banner (Top Priority) */}
      {activeFireAlert && (
        <div className="rounded-lg border-2 border-rose-600 bg-rose-950/70 p-4 shadow-xl shadow-rose-950/60">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded bg-rose-700 text-white animate-pulse mt-0.5">
                <Flame className="w-6 h-6 fill-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-700 text-white font-mono text-xs font-black uppercase tracking-wider">
                    CRITICAL ACTIVE FIRE ALARM
                  </span>
                  <h2 className="font-bold text-white text-base font-mono">
                    {activeFireAlert.title} — {activeFireAlert.nodeName || activeFireAlert.nodeId}
                  </h2>
                </div>
                <p className="text-sm text-rose-200 mt-1 font-mono">
                  {activeFireAlert.message}
                </p>
                <div className="text-xs text-rose-400 font-mono mt-1">
                  Triggered: {new Date(activeFireAlert.triggeredAt).toLocaleTimeString()} • Node: {activeFireAlert.nodeId}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end md:self-center">
              <button
                onClick={() => onAcknowledgeAlert(activeFireAlert.id)}
                className="px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-600 text-white text-xs font-mono font-bold shadow transition-colors"
              >
                Acknowledge Alarm
              </button>
              <button
                onClick={() => onResolveAlert(activeFireAlert.id)}
                className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-mono font-bold shadow transition-colors"
              >
                Clear Incident
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Operations Grid: GIS Map (Left) + Active Incidents (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: GIS Map (7 cols) */}
        <div className="lg:col-span-7 flex flex-col space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-300">
              <Compass className="w-4 h-4 text-amber-500" />
              <span>GEOGRAPHIC INFORMATION SYSTEM (GIS) COVERAGE</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Registered Coordinates View
            </div>
          </div>

          <div className="flex-1 min-h-[440px] rounded-lg overflow-hidden">
            <OperatorMap
              nodes={nodes}
              gateways={gateways}
              telemetry={telemetry}
              alerts={alerts}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
            />
          </div>
        </div>

        {/* Right Column: Active Incidents & Alarms (5 cols) */}
        <div className="lg:col-span-5 flex flex-col space-y-2">
          <div className="flex-1 min-h-[440px]">
            <ActiveIncidentsPanel
              alerts={alerts}
              nodes={nodes}
              onAcknowledgeAlert={onAcknowledgeAlert}
              onResolveAlert={onResolveAlert}
              onSelectNode={setSelectedNodeId}
            />
          </div>
        </div>
      </div>

      {/* Below Section 1: Live Telemetry Gauges for Selected Node */}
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

      {/* Below Section 2: Network & Gateway Fleet Health */}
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

      {/* Below Section 3: Historical Telemetry Charts */}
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
