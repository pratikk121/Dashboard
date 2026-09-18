'use client';

import React from 'react';
import { EdgeNode, TelemetryReading, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';

interface LiveTelemetryPanelProps {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  getNodeHealth: (node: EdgeNode) => { state: DeviceHealthState; label: string; elapsedSeconds: number | null };
}

export function LiveTelemetryPanel({
  nodes,
  gateways,
  telemetry,
  selectedNodeId,
  setSelectedNodeId,
  getNodeHealth,
}: LiveTelemetryPanelProps) {
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];
  const nodeReadings = telemetry.filter((t) => t.nodeId === selectedNode?.id);
  const latest = nodeReadings[0];

  const health = selectedNode ? getNodeHealth(selectedNode) : null;
  const isCritical = selectedNode?.status === 'CRITICAL';
  const isWarning = selectedNode?.status === 'WARNING';

  // Sensor reading values - never use fake synthetic fallbacks
  const hasTemp = latest && Number.isFinite(latest.temperature);
  const tempStr = hasTemp ? `${latest.temperature.toFixed(1)} °C` : 'N/A';

  const hasHum = latest && Number.isFinite(latest.humidity);
  const humStr = hasHum ? `${latest.humidity.toFixed(1)} %` : 'N/A';

  const hasSmoke = latest && latest.smokeAdc !== undefined && latest.smokeAdc !== null;
  const smokeStr = hasSmoke ? `${latest.smokeAdc} ADC` : 'N/A';

  const hasFlame = latest && latest.flameRaw !== undefined && latest.flameRaw !== null;
  const flameDetected = latest ? latest.flameDetected || (hasFlame && latest.flameRaw < 100) : false;
  const flameStr = latest ? (flameDetected ? 'Active Combustion' : `Clear (${latest.flameRaw} ADC)`) : 'N/A';

  const hasRssi = latest && Number.isFinite(latest.rssi);
  const rssiStr = hasRssi ? `${latest.rssi.toFixed(0)} dBm` : 'N/A';

  const hasSnr = latest && Number.isFinite(latest.snr);
  const snrStr = hasSnr ? `${latest.snr.toFixed(1)} dB` : 'N/A';

  const seqStr = latest && latest.packetSequence !== undefined ? `${latest.packetSequence}` : 'N/A';

  const lastReceivedStr = latest
    ? `${health?.elapsedSeconds !== null && health?.elapsedSeconds !== undefined ? `${health.elapsedSeconds} sec ago` : new Date(latest.timestamp).toLocaleTimeString()}`
    : 'No recent telemetry';

  const gateway = gateways.find((g) => g.gateway_id === selectedNode?.gatewayId);

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4 text-slate-800 space-y-4">
      {/* Node Selector & Summary Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-1">Sensor Node:</span>
          {nodes.length === 0 ? (
            <span className="text-xs text-slate-400 italic">No registered nodes in database</span>
          ) : (
            nodes.map((node) => {
              const isSelected = node.id === selectedNode?.id;
              const nodeHealth = getNodeHealth(node);
              const isCrit = node.status === 'CRITICAL';

              return (
                <button
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 border ${
                    isSelected
                      ? 'bg-slate-900 border-slate-900 text-white font-semibold shadow-sm'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full inline-block ${
                    isCrit ? 'bg-red-500' : nodeHealth.state === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                  }`} />
                  <span className="font-mono">{node.id}</span>
                  <span className="text-xs opacity-75 font-normal">({node.name})</span>
                </button>
              );
            })
          )}
        </div>

        {selectedNode && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Sector: <strong className="text-slate-700">{selectedNode.sector}</strong></span>
            <span>•</span>
            <span>Gateway: <strong className="text-slate-700 font-mono">{selectedNode.gatewayId || 'None'}</strong></span>
            <span>•</span>
            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
              isCritical
                ? 'bg-red-100 text-red-700'
                : health?.state === 'ACTIVE'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}>
              {isCritical ? 'Active Fire' : health?.label || 'Offline'}
            </span>
          </div>
        )}
      </div>

      {/* Compact Telemetry Presentation */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">Temperature</span>
          <span className="text-base font-bold text-slate-900 font-mono mt-0.5 block">{tempStr}</span>
          <span className="text-[10px] text-slate-400">DHT22 sensor</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">Humidity</span>
          <span className="text-base font-bold text-slate-900 font-mono mt-0.5 block">{humStr}</span>
          <span className="text-[10px] text-slate-400">RH percentage</span>
        </div>

        <div className={`p-2.5 rounded border ${
          hasSmoke && latest.smokeAdc >= 2000
            ? 'bg-red-50 border-red-300'
            : hasSmoke && latest.smokeAdc >= 1600
            ? 'bg-amber-50 border-amber-300'
            : 'bg-slate-50 border-slate-200'
        }`}>
          <span className="text-[11px] font-medium text-slate-500 block">Smoke</span>
          <span className={`text-base font-bold font-mono mt-0.5 block ${
            hasSmoke && latest.smokeAdc >= 2000 ? 'text-red-700' : 'text-slate-900'
          }`}>
            {smokeStr}
          </span>
          <span className="text-[10px] text-slate-400">MQ-2 ADC (0–4095)</span>
        </div>

        <div className={`p-2.5 rounded border ${
          flameDetected ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-slate-200'
        }`}>
          <span className="text-[11px] font-medium text-slate-500 block">Flame</span>
          <span className={`text-base font-bold font-mono mt-0.5 block ${
            flameDetected ? 'text-red-700' : 'text-slate-900'
          }`}>
            {flameStr}
          </span>
          <span className="text-[10px] text-slate-400">IR photodiode</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">RSSI</span>
          <span className="text-base font-bold text-slate-900 font-mono mt-0.5 block">{rssiStr}</span>
          <span className="text-[10px] text-slate-400">LoRa signal</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">SNR</span>
          <span className="text-base font-bold text-slate-900 font-mono mt-0.5 block">{snrStr}</span>
          <span className="text-[10px] text-slate-400">Signal-to-noise</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">Sequence</span>
          <span className="text-base font-bold text-slate-900 font-mono mt-0.5 block">#{seqStr}</span>
          <span className="text-[10px] text-slate-400">Packet counter</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
          <span className="text-[11px] font-medium text-slate-500 block">Last Received</span>
          <span className="text-sm font-semibold text-slate-900 font-mono mt-0.5 block truncate">
            {lastReceivedStr}
          </span>
          <span className="text-[10px] text-slate-400">Physical receipt</span>
        </div>
      </div>

      {/* Timestamp & Latency Trace */}
      <div className="bg-slate-50 border border-slate-200 rounded p-2.5 text-xs text-slate-600 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-slate-800">Timestamp Breakdown:</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
          <div>
            <span className="text-slate-500 font-sans">Server Received (UTC): </span>
            <span className="font-medium text-slate-800">
              {latest ? new Date(latest.timestamp).toISOString().slice(11, 19) + ' UTC' : 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 font-sans">Gateway Monotonic Uptime: </span>
            <span className="font-medium text-slate-800">
              {latest?.gatewayReceivedMs !== null && latest?.gatewayReceivedMs !== undefined ? `${latest.gatewayReceivedMs} ms` : 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 font-sans">Sensor Node Monotonic Uptime: </span>
            <span className="font-medium text-slate-800">
              {latest?.deviceTimestampMs !== null && latest?.deviceTimestampMs !== undefined ? `${latest.deviceTimestampMs} ms` : 'N/A'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
