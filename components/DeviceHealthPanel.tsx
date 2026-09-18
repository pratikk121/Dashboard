'use client';

import React from 'react';
import { EdgeNode, GatewayWithNodes, TelemetryReading } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';

interface DeviceHealthPanelProps {
  gateways: GatewayWithNodes[];
  nodes: EdgeNode[];
  telemetry: TelemetryReading[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  getNodeHealth: (node: EdgeNode) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
  getGatewayHealth: (gw: GatewayWithNodes) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
}

export function DeviceHealthPanel({
  gateways,
  nodes,
  telemetry,
  selectedNodeId,
  setSelectedNodeId,
  getNodeHealth,
  getGatewayHealth,
}: DeviceHealthPanelProps) {
  const getLatestTelemetry = (nodeId: string) => {
    return telemetry.find((t) => t.nodeId === nodeId);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4 text-slate-800 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Device Health
          </h2>
          <p className="text-xs text-slate-500">
            Real-time status based on physical telemetry intervals
          </p>
        </div>
        <div className="text-xs text-slate-500">
          Thresholds: Online &le; 30s • Stale 30–90s • Offline &gt; 90s
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
              <th className="py-2 px-3 font-semibold">DEVICE</th>
              <th className="py-2 px-3 font-semibold">TYPE</th>
              <th className="py-2 px-3 font-semibold">STATUS</th>
              <th className="py-2 px-3 font-semibold">LAST SEEN</th>
              <th className="py-2 px-3 font-semibold">LOCATION / SECTOR</th>
              <th className="py-2 px-3 font-semibold">SIGNAL / SEQUENCE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* Gateways */}
            {gateways.map((gw) => {
              const health = getGatewayHealth(gw);
              const isOnline = health.state === 'ACTIVE';
              const isStale = health.state === 'STALE';

              return (
                <tr key={gw.gateway_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    <span className="font-mono font-semibold">{gw.gateway_id}</span>
                    <span className="text-slate-500 ml-1.5 font-normal">({gw.name})</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">Gateway</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full inline-block ${
                        isOnline ? 'bg-emerald-600' : isStale ? 'bg-amber-600' : 'bg-slate-400'
                      }`} />
                      <span className={`font-medium ${
                        isOnline ? 'text-emerald-700' : isStale ? 'text-amber-700' : 'text-slate-500'
                      }`}>
                        {isOnline ? 'Online' : isStale ? 'Stale' : 'Offline'}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono">
                    {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : 'Never'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {gw.location || 'Command Base'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 font-mono">
                    USB @ 115200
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

              return (
                <tr
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-sky-50/70 font-medium' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-2.5 px-3">
                    <span className="font-mono font-semibold text-slate-900">{node.id}</span>
                    <span className="text-slate-500 ml-1.5 font-normal">({node.name})</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">Sensor</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full inline-block ${
                        isCritical ? 'bg-red-600' : isOnline ? 'bg-emerald-600' : isStale ? 'bg-amber-600' : 'bg-slate-400'
                      }`} />
                      <span className={`font-medium ${
                        isCritical ? 'text-red-700 font-semibold' : isOnline ? 'text-emerald-700' : isStale ? 'text-amber-700' : 'text-slate-500'
                      }`}>
                        {isCritical ? 'Active Fire' : isOnline ? 'Online' : isStale ? 'Stale' : 'Offline'}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono">
                    {health.elapsedSeconds !== null ? `${health.elapsedSeconds}s ago` : 'Never'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {node.sector}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono">
                    {latest ? `${latest.rssi.toFixed(0)} dBm (Seq #${latest.packetSequence ?? '-'})` : 'No Signal'}
                  </td>
                </tr>
              );
            })}
            {gateways.length === 0 && nodes.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400 text-xs italic">
                  No registered hardware gateways or sensor nodes found in database.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
