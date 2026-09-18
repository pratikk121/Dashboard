'use client';

import React from 'react';
import { EdgeNode, TelemetryReading, GatewayWithNodes } from '@/lib/types';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { 
  Thermometer, 
  Droplets, 
  Wind, 
  Flame, 
  Signal, 
  Clock, 
  Radio, 
  Cpu, 
  Zap, 
  MapPin, 
  AlertCircle,
  Activity,
  Layers
} from 'lucide-react';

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

  // Smoke calculations (no synthetic defaults)
  const hasSmoke = latest && latest.smokeAdc !== undefined && latest.smokeAdc !== null;
  const smokeAdc = hasSmoke ? latest.smokeAdc : null;
  const isSmokeCritical = smokeAdc !== null && smokeAdc >= 2000;
  const isSmokeWarning = smokeAdc !== null && smokeAdc >= 1600 && smokeAdc < 2000;

  // Flame calculations (no synthetic defaults)
  const hasFlame = latest && latest.flameRaw !== undefined && latest.flameRaw !== null;
  const flameRaw = hasFlame ? latest.flameRaw : null;
  const flameDetected = latest ? latest.flameDetected || (flameRaw !== null && flameRaw < 100) : false;

  // Formatting helpers - strictly display 'N/A' or 'No recent telemetry', never synthetic fallbacks
  const tempDisplay = latest && Number.isFinite(latest.temperature) ? `${latest.temperature.toFixed(1)}°C` : 'N/A';
  const humDisplay = latest && Number.isFinite(latest.humidity) ? `${latest.humidity.toFixed(1)}%` : 'N/A';
  const smokeDisplay = smokeAdc !== null ? `${smokeAdc} ADC` : 'N/A';
  const flameRawDisplay = flameRaw !== null ? `${flameRaw} ADC` : 'N/A';
  const rssiDisplay = latest && Number.isFinite(latest.rssi) ? `${latest.rssi.toFixed(1)} dBm` : 'N/A';
  const snrDisplay = latest && Number.isFinite(latest.snr) ? `${latest.snr.toFixed(1)} dB` : 'N/A';
  const seqDisplay = latest && latest.packetSequence !== undefined ? `#${latest.packetSequence}` : 'N/A';
  const timestampDisplay = latest ? new Date(latest.timestamp).toLocaleTimeString() : 'No recent telemetry';

  const gateway = gateways.find((g) => g.gateway_id === selectedNode?.gatewayId);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden space-y-4 p-4">
      {/* Node Selector & Device Info Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-300 mr-2">
            <Cpu className="w-4 h-4 text-amber-500" />
            <span>SELECT SENSOR NODE:</span>
          </div>
          {nodes.map((node) => {
            const isSelected = node.id === selectedNode?.id;
            const nodeHealth = getNodeHealth(node);
            const isCrit = node.status === 'CRITICAL';
            return (
              <button
                key={node.id}
                id={`btn-select-node-${node.id}`}
                onClick={() => setSelectedNodeId(node.id)}
                className={`px-3 py-1.5 rounded text-xs font-mono font-semibold transition-all flex items-center gap-2 border ${
                  isSelected
                    ? 'bg-amber-600 border-amber-500 text-white shadow-md'
                    : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${
                  isCrit 
                    ? 'bg-rose-500 animate-pulse' 
                    : nodeHealth.state === 'ACTIVE' 
                    ? 'bg-emerald-500' 
                    : nodeHealth.state === 'STALE'
                    ? 'bg-amber-500'
                    : 'bg-slate-600'
                }`} />
                <span>{node.id}</span>
                <span className="text-[10px] opacity-80">({node.name})</span>
              </button>
            );
          })}
        </div>

        {selectedNode && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
            <div className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-500" />
              <span>{selectedNode.sector} ({selectedNode.elevationMeters}m)</span>
            </div>
            <span className="text-slate-700">•</span>
            <div className="flex items-center gap-1">
              <Radio className="w-3.5 h-3.5 text-slate-500" />
              <span>Gateway: {selectedNode.gatewayId || 'Unassigned'}</span>
            </div>
            <span className="text-slate-700">•</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
              isCritical
                ? 'bg-rose-950 text-rose-300 border border-rose-800 animate-pulse'
                : health?.state === 'ACTIVE'
                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                : health?.state === 'STALE'
                ? 'bg-amber-950 text-amber-300 border border-amber-800'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}>
              {health?.label || 'UNKNOWN'}
            </span>
          </div>
        )}
      </div>

      {/* Grid of 6 Physical Sensor Gauges */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* 1. Ambient Temperature */}
        <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>TEMPERATURE</span>
            <Thermometer className="w-4 h-4 text-rose-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-black font-mono text-slate-100">{tempDisplay}</div>
            <div className="text-[10px] text-slate-500 font-mono">DHT22 Ambient (-40 to 80°C)</div>
          </div>
          <div className="text-[10px] font-mono text-slate-500 truncate">
            {latest ? `Recv: ${timestampDisplay}` : 'No signal'}
          </div>
        </div>

        {/* 2. Relative Humidity */}
        <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>HUMIDITY</span>
            <Droplets className="w-4 h-4 text-sky-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-black font-mono text-slate-100">{humDisplay}</div>
            <div className="text-[10px] text-slate-500 font-mono">DHT22 RH (0 - 100%)</div>
          </div>
          <div className="text-[10px] font-mono text-slate-500 truncate">
            {latest ? `Recv: ${timestampDisplay}` : 'No signal'}
          </div>
        </div>

        {/* 3. MQ-2 Smoke & Gas Concentration */}
        <div className={`p-3 rounded-lg border flex flex-col justify-between ${
          isSmokeCritical
            ? 'bg-rose-950/40 border-rose-700'
            : isSmokeWarning
            ? 'bg-amber-950/40 border-amber-700'
            : 'bg-slate-950/80 border-slate-800'
        }`}>
          <div className="flex items-center justify-between text-xs font-mono">
            <span className={isSmokeCritical ? 'text-rose-300 font-bold' : isSmokeWarning ? 'text-amber-300 font-bold' : 'text-slate-400'}>
              SMOKE DENSITY
            </span>
            <Wind className={`w-4 h-4 ${isSmokeCritical ? 'text-rose-400 animate-bounce' : isSmokeWarning ? 'text-amber-400' : 'text-orange-400'}`} />
          </div>
          <div className="my-2">
            <div className={`text-2xl font-black font-mono ${
              isSmokeCritical ? 'text-rose-300' : isSmokeWarning ? 'text-amber-300' : 'text-slate-100'
            }`}>
              {smokeDisplay}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              Clean ~1380 • Crit &gt;2000
            </div>
          </div>
          <div className="text-[10px] font-mono truncate font-bold">
            {isSmokeCritical ? (
              <span className="text-rose-400">CRITICAL SPIKE</span>
            ) : isSmokeWarning ? (
              <span className="text-amber-400">WARNING THRESHOLD</span>
            ) : (
              <span className="text-emerald-500">NORMAL AIR QUALITY</span>
            )}
          </div>
        </div>

        {/* 4. IR Photodiode Flame Sensor */}
        <div className={`p-3 rounded-lg border flex flex-col justify-between ${
          flameDetected
            ? 'bg-rose-950/50 border-rose-600 shadow-lg shadow-rose-950/50'
            : 'bg-slate-950/80 border-slate-800'
        }`}>
          <div className="flex items-center justify-between text-xs font-mono">
            <span className={flameDetected ? 'text-rose-300 font-bold' : 'text-slate-400'}>
              OPTICAL FLAME
            </span>
            <Flame className={`w-4 h-4 ${flameDetected ? 'text-rose-400 fill-rose-500 animate-pulse' : 'text-slate-500'}`} />
          </div>
          <div className="my-2">
            <div className={`text-lg font-black font-mono ${
              flameDetected ? 'text-rose-200' : 'text-emerald-400'
            }`}>
              {flameDetected ? '🔥 CONFIRMED' : 'CLEAR'}
            </div>
            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
              Raw: {flameRawDisplay}
            </div>
          </div>
          <div className="text-[10px] font-mono truncate">
            {flameDetected ? (
              <span className="text-rose-300 font-bold uppercase tracking-wider">ACTIVE COMBUSTION</span>
            ) : (
              <span className="text-slate-500">No Flame Detected</span>
            )}
          </div>
        </div>

        {/* 5. LoRa Radio RF Link Quality */}
        <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>LORA RF SIGNAL</span>
            <Signal className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="my-2">
            <div className="text-lg font-black font-mono text-slate-100">{rssiDisplay}</div>
            <div className="text-[10px] font-mono text-slate-400">SNR: {snrDisplay}</div>
          </div>
          <div className="text-[10px] font-mono text-slate-500 truncate">
            SX1278 (433.0 MHz)
          </div>
        </div>

        {/* 6. Ingestion Sequence Counter & Flow */}
        <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>PACKET SEQUENCE</span>
            <Activity className="w-4 h-4 text-amber-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-black font-mono text-amber-400">{seqDisplay}</div>
            <div className="text-[10px] text-slate-500 font-mono">
              Total Stream: {nodeReadings.length}
            </div>
          </div>
          <div className="text-[10px] font-mono text-slate-500 truncate">
            {latest ? `Received ${timestampDisplay}` : 'Awaiting packet'}
          </div>
        </div>
      </div>

      {/* Latency & Timestamp Architecture Trace (Part 9 - Clear Truthful Labeling) */}
      <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-3 text-xs font-mono text-slate-400">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-bold text-slate-300">TELEMETRY INGESTION TIMESTAMPS:</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <div>
              <span className="text-slate-500">Server Ingested (UTC): </span>
              <span className="text-slate-200 font-bold">
                {latest ? new Date(latest.timestamp).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Gateway Monotonic Uptime: </span>
              <span className="text-slate-200 font-bold">
                {latest?.gatewayReceivedMs !== null && latest?.gatewayReceivedMs !== undefined
                  ? `${latest.gatewayReceivedMs} ms`
                  : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Node Monotonic Uptime: </span>
              <span className="text-slate-200 font-bold">
                {latest?.deviceTimestampMs !== null && latest?.deviceTimestampMs !== undefined
                  ? `${latest.deviceTimestampMs} ms`
                  : 'N/A'}
              </span>
            </div>
          </div>
        </div>
        <div className="text-[10px] text-slate-600 mt-1.5">
          * Note on latency: ESP32 node and gateway record local hardware millis() uptime. Wall-clock ordering is authoritative at the Next.js server receive timestamp.
        </div>
      </div>
    </div>
  );
}
