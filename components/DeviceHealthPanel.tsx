'use client';

import React, { useState, useMemo } from 'react';
import { EdgeNode, GatewayWithNodes, TelemetryReading } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { ChevronDown, ChevronUp, Server, Cpu, Filter, Radio, AlertTriangle } from 'lucide-react';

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
  const [filterMode, setFilterMode] = useState<'all' | 'gateways' | 'nodes' | 'alerts'>('all');

  const isCollapsed = controlledIsCollapsed !== undefined ? controlledIsCollapsed : internalCollapsed;
  const toggleCollapse = controlledOnToggleCollapse || (() => setInternalCollapsed(!internalCollapsed));

  const getLatestTelemetry = (nodeId: string) => {
    return telemetry.find((t) => t.nodeId === nodeId);
  };

  const criticalNodesCount = useMemo(() => {
    return nodes.filter((n) => n.status === 'CRITICAL').length;
  }, [nodes]);

  const totalDevices = gateways.length + nodes.length;

  const showGateways = filterMode === 'all' || filterMode === 'gateways';
  const showNodes = filterMode === 'all' || filterMode === 'nodes' || filterMode === 'alerts';

  const filteredNodes = useMemo(() => {
    if (filterMode === 'alerts') {
      return nodes.filter((n) => n.status === 'CRITICAL');
    }
    return nodes;
  }, [nodes, filterMode]);

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d16] flex flex-col shrink-0 select-auto text-xs">
      {/* Dock Bar Header (32px) */}
      <div className="h-8 px-3 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300 select-none">
        <div className="flex items-center gap-2 overflow-hidden">
          <span className="font-semibold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] hidden sm:inline shrink-0">
            Fleet Health Matrix
          </span>
          <span className="font-semibold text-slate-900 dark:text-white uppercase tracking-wider text-[10px] sm:hidden shrink-0">
            Fleet
          </span>
          <span className="text-slate-500 dark:text-slate-500 font-mono text-[10px] tabular-nums hidden md:inline shrink-0">
            ({totalDevices} Registered)
          </span>

          {/* Filter Pills */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-200/80 dark:bg-slate-950 p-0.5 rounded border border-slate-300 dark:border-slate-800 shrink-0">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] transition-colors ${
                filterMode === 'all' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All ({totalDevices})
            </button>
            <button
              onClick={() => setFilterMode('gateways')}
              className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] transition-colors ${
                filterMode === 'gateways' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              GW ({gateways.length})
            </button>
            <button
              onClick={() => setFilterMode('nodes')}
              className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] transition-colors ${
                filterMode === 'nodes' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Nodes ({nodes.length})
            </button>
            {criticalNodesCount > 0 && (
              <button
                onClick={() => setFilterMode('alerts')}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors flex items-center gap-1 ${
                  filterMode === 'alerts' ? 'bg-red-600 dark:bg-red-900 text-white font-bold' : 'text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300'
                }`}
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                <span>Alerts ({criticalNodesCount})</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-3 text-slate-500 dark:text-slate-400 text-[10px]">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
              <span>&le; 30s Online</span>
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
              <span>30–90s Stale</span>
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 inline-block" />
              <span>&gt; 90s Link Lost</span>
            </span>
          </div>

          <button
            onClick={toggleCollapse}
            className="flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium py-0.5 px-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            title={isCollapsed ? 'Expand Fleet Dock' : 'Collapse Fleet Dock'}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Expand</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Dock Table Body with Scrolling */}
      {!isCollapsed && (
        <div className="h-[165px] overflow-y-auto overflow-x-auto bg-white dark:bg-[#0a0e17]">
          <table className="w-full text-left text-xs border-collapse min-w-[760px]">
            <thead className="bg-slate-50 dark:bg-slate-900/90 sticky top-0 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold text-[10px] uppercase tracking-wider z-10 backdrop-blur-xs">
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
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-sans">
              {/* Gateways */}
              {showGateways && gateways.map((gw) => {
                const health = getGatewayHealth(gw);
                const isOnline = health.state === 'ACTIVE';
                const isStale = health.state === 'STALE';
                const isStandby = health.state === 'REGISTERED';

                return (
                  <tr
                    key={gw.gateway_id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-[11px]"
                  >
                    <td className="py-1.5 px-3 font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Server className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="font-mono font-bold text-sky-700 dark:text-sky-300">{gw.gateway_id}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-normal truncate max-w-[140px]">({gw.name})</span>
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400 font-medium">Gateway</td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                          isOnline ? 'bg-emerald-500' :
                          isStale ? 'bg-amber-500' :
                          isStandby ? 'bg-slate-400 dark:bg-slate-500' :
                          'bg-slate-300 dark:bg-slate-700'
                        }`} />
                        <span className={`font-medium ${
                          isOnline ? 'text-emerald-700 dark:text-emerald-400' :
                          isStale ? 'text-amber-700 dark:text-amber-400' :
                          isStandby ? 'text-slate-600 dark:text-slate-400' :
                          'text-slate-400 dark:text-slate-500'
                        }`}>
                          {isOnline ? 'Online (Reporting)' : isStale ? 'Stale Link' : isStandby ? 'Registered' : 'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300 font-mono text-[11px] tabular-nums">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Standby' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {gw.location || 'Monitoring Base'}
                    </td>
                    <td className="py-1.5 px-2 text-slate-400 dark:text-slate-500 font-mono text-[10px]">
                      Host Station
                    </td>
                    <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                      USB Serial @ 115200
                    </td>
                  </tr>
                );
              })}

              {/* Sensor Nodes */}
              {showNodes && filteredNodes.map((node) => {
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
                    tabIndex={0}
                    role="button"
                    className={`cursor-pointer transition-colors text-[11px] ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-l-2 border-sky-500 dark:border-sky-400'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 border-l-2 border-transparent'
                    }`}
                  >
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className={`font-mono font-bold ${isSelected ? 'text-sky-700 dark:text-sky-300' : 'text-slate-900 dark:text-white'}`}>
                          {node.id}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-normal truncate max-w-[140px]">({node.name})</span>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400 font-medium">Sensor</td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                          isCritical ? 'bg-red-500 animate-pulse' :
                          isOnline ? 'bg-emerald-500' :
                          isStale ? 'bg-amber-500' :
                          isStandby ? 'bg-slate-400 dark:bg-slate-500' :
                          'bg-slate-300 dark:bg-slate-700'
                        }`} />
                        <span className={`font-medium ${
                          isCritical ? 'text-red-600 dark:text-red-400 font-bold' :
                          isOnline ? 'text-emerald-700 dark:text-emerald-400' :
                          isStale ? 'text-amber-700 dark:text-amber-400' :
                          isStandby ? 'text-slate-600 dark:text-slate-400' :
                          'text-slate-400 dark:text-slate-500'
                        }`}>
                          {isCritical ? 'Active Fire' :
                           isOnline ? 'Online (Reporting)' :
                           isStale ? 'Stale Link' :
                           isStandby ? 'Standby' :
                           'Link Lost'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300 font-mono text-[11px] tabular-nums">
                      {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : isStandby ? 'Awaiting link' : 'Never'}
                    </td>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {node.sector}
                    </td>
                    <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                      {node.gatewayId || 'None'}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-[11px] tabular-nums">
                      {latest ? (
                        <span className={isCritical ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-800 dark:text-slate-200'}>
                          {latest.temperature.toFixed(1)}°C • {latest.humidity.toFixed(0)}% RH • {latest.smokeAdc} ADC • {latest.rssi.toFixed(0)} dBm
                        </span>
                      ) : isStandby ? (
                        <span className="text-slate-400 dark:text-slate-500 italic font-sans">Awaiting telemetry</span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500 font-sans">No signal</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {gateways.length === 0 && nodes.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs italic">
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
