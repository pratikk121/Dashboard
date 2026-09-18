'use client';

import React from 'react';
import { EdgeNode, GatewayWithNodes, TelemetryReading } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Radio, Server, Cpu, Signal, Clock, MapPin, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';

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

  const getGatewayLastPacket = (gatewayId: string) => {
    return telemetry.find((t) => t.gatewayId === gatewayId);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden space-y-4 p-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200">
            Network & Physical Hardware Fleet Status
          </h2>
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          Thresholds: Active &le; 30s • Stale 30-90s • Offline &gt; 90s
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Gateways Table */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-300">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-amber-500" />
              <span>LORA BASE STATION GATEWAYS ({gateways.length})</span>
            </div>
            <span className="text-[10px] text-slate-500">USB Serial @ 115200</span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {gateways.length === 0 ? (
              <div className="py-6 text-center text-xs font-mono text-slate-500">
                No gateways registered in database.
              </div>
            ) : (
              gateways.map((gw) => {
                const health = getGatewayHealth(gw);
                const lastPacket = getGatewayLastPacket(gw.gateway_id);
                const assignedCount = nodes.filter((n) => n.gatewayId === gw.gateway_id).length;

                return (
                  <div key={gw.gateway_id} className="py-2.5 flex items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5">
                        {health.state === 'ACTIVE' ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400" />
                        ) : health.state === 'STALE' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400" />
                        ) : (
                          <XCircle className="w-4 h-4 text-slate-600" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-slate-200 flex items-center gap-2">
                          <span>{gw.gateway_id}</span>
                          <span className="text-slate-400 font-normal">({gw.name})</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Location: {gw.location || 'Command Post Alpha'} • Nodes: {assignedCount}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Last Heartbeat: {gw.last_heartbeat ? new Date(gw.last_heartbeat).toLocaleTimeString() : 'Never'}
                          {lastPacket && ` • Last LoRa Rx: ${new Date(lastPacket.timestamp).toLocaleTimeString()}`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        health.state === 'ACTIVE'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : health.state === 'STALE'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}>
                        {health.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Sensor Nodes Table */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-300">
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              <span>SENSOR TRANSMITTER NODES ({nodes.length})</span>
            </div>
            <span className="text-[10px] text-slate-500">LoRa 433 MHz</span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {nodes.length === 0 ? (
              <div className="py-6 text-center text-xs font-mono text-slate-500">
                No sensor nodes registered in database.
              </div>
            ) : (
              nodes.map((node) => {
                const health = getNodeHealth(node);
                const latest = getLatestTelemetry(node.id);
                const isSelected = node.id === selectedNodeId;
                const isCrit = node.status === 'CRITICAL';

                return (
                  <div
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`py-2.5 px-2 -mx-2 rounded cursor-pointer transition-colors flex items-center justify-between gap-2 text-xs font-mono ${
                      isSelected ? 'bg-slate-900 border border-amber-500/40' : 'hover:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5">
                        {isCrit ? (
                          <AlertTriangle className="w-4 h-4 text-rose-500 animate-pulse" />
                        ) : health.state === 'ACTIVE' ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400" />
                        ) : health.state === 'STALE' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400" />
                        ) : (
                          <XCircle className="w-4 h-4 text-slate-600" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-slate-200 flex items-center gap-2">
                          <span>{node.id}</span>
                          <span className="text-slate-400 font-normal">({node.name})</span>
                          {isSelected && (
                            <span className="text-[10px] bg-amber-500 text-slate-950 font-bold px-1.5 rounded">
                              ACTIVE SELECTION
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {node.sector} • Gateway: {node.gatewayId || 'None'}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Seq: {latest?.packetSequence !== undefined ? `#${latest.packetSequence}` : 'N/A'} • 
                          Signal: {latest ? `${latest.rssi.toFixed(0)} dBm / ${latest.snr.toFixed(1)} dB` : 'N/A'} • 
                          Last: {node.lastTelemetryAt ? new Date(node.lastTelemetryAt).toLocaleTimeString() : 'Never'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isCrit
                          ? 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
                          : health.state === 'ACTIVE'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : health.state === 'STALE'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}>
                        {isCrit ? 'CRITICAL FIRE' : health.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
