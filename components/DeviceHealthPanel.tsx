'use client';

import React, { useState } from 'react';
import { EdgeNode, GatewayWithNodes, TelemetryReading } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { ChevronDown, ChevronUp, Server, Cpu } from 'lucide-react';

interface DeviceHealthPanelProps {
  gateways: GatewayWithNodes[];
  nodes: EdgeNode[];
  telemetry: TelemetryReading[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  getNodeHealth: (node: EdgeNode) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
  getGatewayHealth: (gw: GatewayWithNodes) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function DeviceHealthPanel({
  gateways,
  nodes,
  telemetry,
  selectedNodeId,
  setSelectedNodeId,
  getNodeHealth,
  getGatewayHealth,
  isCollapsed: controlledIsCollapsed,
  onToggleCollapse: controlledOnToggleCollapse,
}: DeviceHealthPanelProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed = controlledIsCollapsed !== undefined ? controlledIsCollapsed : internalCollapsed;
  const toggleCollapse = controlledOnToggleCollapse || (() => setInternalCollapsed(!internalCollapsed));

  const getLatestTelemetry = (nodeId: string) => {
    return telemetry.find((t) => t.nodeId === nodeId);
  };

  const totalDevices = gateways.length + nodes.length;

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f19] flex flex-col shrink-0 select-auto text-xs">
      {/* Dock Bar Header (28px) */}
      <div className="h-7 px-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300 select-none">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
            Fleet Health Matrix
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-mono text-[10px] tabular-nums">
            ({totalDevices} Registered: {gateways.length} Gateways, {nodes.length} Nodes)
          </span>
        </div>

        <div className="hidden md:flex items-center gap-4 text-slate-500 dark:text-slate-400 text-[10px]">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />
            <span>Online &le; 30s</span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 inline-block" />
            <span>Stale 30–90s</span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-800 inline-block" />
            <span>Link Lost &gt; 90s</span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 inline-block" />
            <span>Standby</span>
          </span>
        </div>

        <button
          onClick={toggleCollapse}
          className="flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 font-semibold py-0.5 px-1.5 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-sky-500"
          title={isCollapsed ? 'Expand Fleet Dock' : 'Collapse Fleet Dock to maximize map canvas'}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Expand Fleet Health Matrix' : 'Collapse Fleet Health Matrix'}
        >
          {isCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Expand Matrix</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>

      {/* Dock Table Body with Horizontal & Vertical Scrolling */}
      {!isCollapsed && (
        <div className="h-[170px] overflow-y-auto overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[760px]">
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 sticky top-0 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-[10px] uppercase tracking-wider z-10 backdrop-blur-xs">
              <tr>
                <th className="py-1.5 px-3">Device / ID</th>
                <th className="py-1.5 px-2">Type</th>
                <th className="py-1.5 px-3">Operational State</th>
                <th className="py-1.5 px-3">Last Seen</th>
                <th className="py-1.5 px-3">Location / Sector</th>
                <th className="py-1.5 px-2">Gateway</th>
                <th className="py-1.5 px-3">Live Telemetry Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-sans">
              {/* Gateways */}
              {gateways.map((gw) => {
                const health = getGatewayHealth(gw);
                const isOnline = health.state === 'ACTIVE';
                const isStale = health.state === 'STALE';
                const isStandby = health.state === 'REGISTERED';

                return (
                  <tr
                    key={gw.gateway_id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors text-[11px]"
                  >
                    <td className="py-1.5 px-3 font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Server className="w-3 h-3 text-slate-600 dark:text-slate-400 shrink-0" />
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{gw.gateway_id}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-normal truncate max-w-[140px]">({gw.name})</span>
                    </td>
                    <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 font-medium">Gateway</td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                          isOnline ? 'bg-emerald-600' :
                          isStale ? 'bg-amber-600' :
                          isStandby ? 'bg-slate-400' :
                          'bg-slate-800'
                        }`} />
                        <span className={`font-semibold ${
                          isOnline ? 'text-emerald-700 dark:text-emerald-400' :
                          isStale ? 'text-amber-700 dark:text-amber-400' :
                          isStandby ? 'text-slate-600 dark:text-slate-400' :
                          'text-slate-700 dark:text-slate-300'
                        }`}>
                          {isOnline ? 'Online (Reporting)' : isStale ? 'Stale Link' : isStandby ? 'Registered (Standby)' : 'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 font-mono text-[11px] tabular-nums">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Standby' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {gw.location || 'Monitoring Base'}
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                      Host Station
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                      USB Serial @ 115200
                    </td>
                  </tr>
                );
              })}

              {/* Sensor Nodes */}
              {nodes.map((node) => {
                const health = getNodeHealth(node);
                const latest = getLatestTelemetry(node.id);
                const isSelected = node.id === selectedNodeId;
                const isCritical = node.status === 'CRITICAL';
                const isOnline = health.state === 'ACTIVE';
                const isStale = health.state === 'STALE';
                const isStandby = health.state === 'REGISTERED';

                return (
                  <tr
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedNodeId(node.id);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Select sensor node ${node.id}, Status ${node.status}`}
                    className={`cursor-pointer transition-colors text-[11px] focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-sky-500 ${
                      isSelected
                        ? 'bg-sky-50/80 dark:bg-sky-950/40 font-medium border-l-2 border-sky-600'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50 border-l-2 border-transparent'
                    }`}
                  >
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{node.id}</span>
                        <span className="text-slate-500 dark:text-slate-400 font-normal truncate max-w-[140px]">({node.name})</span>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 font-medium">Sensor</td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                          isCritical ? 'bg-red-600 animate-pulse' :
                          isOnline ? 'bg-emerald-600' :
                          isStale ? 'bg-amber-600' :
                          isStandby ? 'bg-slate-400' :
                          'bg-slate-800'
                        }`} />
                        <span className={`font-semibold ${
                          isCritical ? 'text-red-700 dark:text-red-400' :
                          isOnline ? 'text-emerald-700 dark:text-emerald-400' :
                          isStale ? 'text-amber-700 dark:text-amber-400' :
                          isStandby ? 'text-slate-600 dark:text-slate-400' :
                          'text-slate-700 dark:text-slate-300'
                        }`}>
                          {isCritical ? 'Active Fire' :
                           isOnline ? 'Online (Reporting)' :
                           isStale ? 'Stale Link' :
                           isStandby ? 'Registered (Standby)' :
                           'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 font-mono text-[11px] tabular-nums">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Awaiting link' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {node.sector}
                    </td>
                    <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 font-mono text-[10px]">
                      {node.gatewayId || 'None'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-800 dark:text-slate-200 font-mono text-[11px] tabular-nums">
                      {latest ? (
                        <span className={isCritical ? 'text-red-700 dark:text-red-400 font-bold' : ''}>
                          {latest.temperature.toFixed(1)}°C • {latest.smokeAdc} ADC • {latest.rssi.toFixed(0)} dBm
                        </span>
                      ) : isStandby ? (
                        <span className="text-slate-500 dark:text-slate-400 font-sans italic">Awaiting telemetry</span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400 font-sans">No signal</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {gateways.length === 0 && nodes.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500 text-xs italic">
                    No registered gateways or sensor nodes in database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
