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
    <div className="border-t border-slate-200 bg-white flex flex-col shrink-0 select-none text-xs">
      {/* Dock Bar Header (28px) */}
      <div className="h-7 px-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-900 uppercase tracking-wider">
            Fleet Status Matrix
          </span>
          <span className="text-slate-400 font-mono text-[10px]">
            ({totalDevices} Registered Entities: {gateways.length} GW, {nodes.length} Nodes)
          </span>
        </div>

        <div className="hidden md:flex items-center gap-4 text-slate-400 text-[10px]">
          <span>Online &le; 30s</span>
          <span>•</span>
          <span>Stale 30–90s</span>
          <span>•</span>
          <span>Link Lost &gt; 90s</span>
          <span>•</span>
          <span>Registered: Standby / Awaiting link</span>
        </div>

        <button
          onClick={toggleCollapse}
          className="flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium py-0.5 px-1.5 rounded hover:bg-slate-200/60 transition-colors"
          title={isCollapsed ? 'Expand Fleet Dock' : 'Collapse Fleet Dock to maximize map'}
        >
          {isCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
              <span>Expand Matrix</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>

      {/* Dock Table Body (170px when expanded, 0px when collapsed) */}
      {!isCollapsed && (
        <div className="h-[170px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/80 sticky top-0 border-b border-slate-200 text-slate-500 font-semibold text-[10px] uppercase tracking-wider z-10">
              <tr>
                <th className="py-1.5 px-3">Device / ID</th>
                <th className="py-1.5 px-2">Type</th>
                <th className="py-1.5 px-3">Operational State</th>
                <th className="py-1.5 px-3">Last Seen</th>
                <th className="py-1.5 px-3">Location / Sector</th>
                <th className="py-1.5 px-2">Gateway</th>
                <th className="py-1.5 px-3">Key Telemetry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800 font-sans">
              {/* Gateways */}
              {gateways.map((gw) => {
                const health = getGatewayHealth(gw);
                const isOnline = health.state === 'ACTIVE';
                const isStale = health.state === 'STALE';
                const isStandby = health.state === 'REGISTERED';

                return (
                  <tr
                    key={gw.gateway_id}
                    className="hover:bg-slate-50/80 transition-colors text-[11px]"
                  >
                    <td className="py-1.5 px-3 font-medium text-slate-900 flex items-center gap-1.5">
                      <Server className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="font-mono font-bold text-slate-900">{gw.gateway_id}</span>
                      <span className="text-slate-500 font-normal truncate max-w-[140px]">({gw.name})</span>
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 font-medium">Gateway</td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                          isOnline ? 'bg-emerald-600' :
                          isStale ? 'bg-amber-600' :
                          isStandby ? 'bg-slate-400' :
                          'bg-slate-800'
                        }`} />
                        <span className={`font-medium ${
                          isOnline ? 'text-emerald-700' :
                          isStale ? 'text-amber-700' :
                          isStandby ? 'text-slate-600' :
                          'text-slate-700'
                        }`}>
                          {isOnline ? 'Online (Reporting)' : isStale ? 'Stale Link' : isStandby ? 'Registered (Standby)' : 'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 font-mono text-[11px]">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Standby' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 truncate max-w-[180px]">
                      {gw.location || 'Monitoring Desk Base'}
                    </td>
                    <td className="py-1.5 px-2 text-slate-400 font-mono text-[10px]">
                      Local Host
                    </td>
                    <td className="py-1.5 px-3 text-slate-500 font-mono text-[11px]">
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
                    className={`cursor-pointer transition-colors text-[11px] ${
                      isSelected
                        ? 'bg-sky-50 font-medium border-l-2 border-sky-600'
                        : 'hover:bg-slate-50/80 border-l-2 border-transparent'
                    }`}
                  >
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="font-mono font-bold text-slate-900">{node.id}</span>
                        <span className="text-slate-500 font-normal truncate max-w-[140px]">({node.name})</span>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 font-medium">Sensor</td>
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
                          isCritical ? 'text-red-700' :
                          isOnline ? 'text-emerald-700' :
                          isStale ? 'text-amber-700' :
                          isStandby ? 'text-slate-600' :
                          'text-slate-700'
                        }`}>
                          {isCritical ? 'Active Fire' :
                           isOnline ? 'Online (Reporting)' :
                           isStale ? 'Stale Link' :
                           isStandby ? 'Registered (Standby)' :
                           'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 font-mono text-[11px]">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Awaiting link' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 truncate max-w-[180px]">
                      {node.sector}
                    </td>
                    <td className="py-1.5 px-2 text-slate-600 font-mono text-[10px]">
                      {node.gatewayId || 'None'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 font-mono text-[11px]">
                      {latest ? (
                        <span className={isCritical ? 'text-red-700 font-bold' : ''}>
                          {latest.temperature.toFixed(1)}°C • {latest.smokeAdc} ADC • {latest.rssi.toFixed(0)} dBm
                        </span>
                      ) : isStandby ? (
                        <span className="text-slate-400 font-sans italic">Awaiting telemetry</span>
                      ) : (
                        <span className="text-slate-400 font-sans">No signal</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {gateways.length === 0 && nodes.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400 text-xs italic">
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
