'use client';

import React from 'react';
import { EdgeNode, TelemetryReading, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Radio, Signal, Cpu, Zap, MapPin } from 'lucide-react';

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
  const isRegisteredStandby = !selectedNode?.lastTelemetryAt;

  // Sensor reading values - strictly authentic, zero fake fallbacks
  const hasTemp = latest && Number.isFinite(latest.temperature);
  const tempStr = hasTemp ? `${latest.temperature.toFixed(1)} °C` : '—';

  const hasHum = latest && Number.isFinite(latest.humidity);
  const humStr = hasHum ? `${latest.humidity.toFixed(1)} %` : '—';

  const hasSmoke = latest && latest.smokeAdc !== undefined && latest.smokeAdc !== null;
  const smokeStr = hasSmoke ? `${latest.smokeAdc} ADC` : '—';
  const isSmokeSpike = hasSmoke && latest.smokeAdc >= 1600;

  const hasFlame = latest && latest.flameRaw !== undefined && latest.flameRaw !== null;
  const flameDetected = latest ? latest.flameDetected || (hasFlame && latest.flameRaw < 100) : false;
  const flameStr = latest ? (flameDetected ? 'FLAME DETECTED' : `CLEAR (${latest.flameRaw} ADC)`) : '—';

  const hasRssi = latest && Number.isFinite(latest.rssi);
  const rssiStr = hasRssi ? `${latest.rssi.toFixed(0)} dBm` : '—';

  const hasSnr = latest && Number.isFinite(latest.snr);
  const snrStr = hasSnr ? `${latest.snr.toFixed(1)} dB` : '—';

  const seqStr = latest && latest.packetSequence !== undefined ? `#${latest.packetSequence}` : '—';

  const lastReceivedStr = latest
    ? `${health?.elapsedSeconds !== null && health?.elapsedSeconds !== undefined ? `${health.elapsedSeconds}s ago` : new Date(latest.timestamp).toLocaleTimeString()}`
    : isRegisteredStandby
    ? 'Awaiting telemetry'
    : 'No recent telemetry';

  const gateway = gateways.find((g) => g.gateway_id === selectedNode?.gatewayId);

  // Operational State badge styling
  const getBadge = () => {
    if (isCritical) {
      return (
        <span className="px-2 py-0.5 rounded-xs text-[10px] font-bold uppercase bg-red-600 text-white tracking-wide shadow-2xs">
          ACTIVE FIRE
        </span>
      );
    }
    if (isRegisteredStandby) {
      return (
        <span className="px-2 py-0.5 rounded-xs text-[10px] font-semibold uppercase bg-slate-100 text-slate-700 border border-slate-300">
          STANDBY / REGISTERED
        </span>
      );
    }
    if (health?.state === 'ACTIVE') {
      return (
        <span className="px-2 py-0.5 rounded-xs text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
          ONLINE (REPORTING)
        </span>
      );
    }
    if (health?.state === 'STALE') {
      return (
        <span className="px-2 py-0.5 rounded-xs text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 border border-amber-300">
          STALE LINK
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-xs text-[10px] font-semibold uppercase bg-slate-200 text-slate-800 border border-slate-300">
        LINK LOST
      </span>
    );
  };

  return (
    <div className="flex-1 flex flex-col p-3 overflow-y-auto space-y-3 select-auto text-xs text-slate-800 dark:text-slate-200">
      {/* Node Quick-Selector & Header */}
      <div className="space-y-1.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Selected Node Inspector
          </span>
          <div className="flex items-center gap-1 text-[11px] flex-wrap">
            {nodes.map((n) => {
              const isSel = n.id === selectedNode?.id;
              const nHealth = getNodeHealth(n);
              const nCrit = n.status === 'CRITICAL';
              return (
                <button
                  key={n.id}
                  onClick={() => setSelectedNodeId(n.id)}
                  className={`px-2 py-0.5 rounded-xs font-mono font-medium transition-colors border focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-sky-500 ${
                    isSel
                      ? 'bg-slate-900 dark:bg-sky-950 dark:border-sky-500 border-slate-900 text-white font-bold shadow-2xs'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                  title={n.name}
                  aria-label={`Select sensor node ${n.id}`}
                >
                  <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${
                    nCrit ? 'bg-red-500' :
                    !n.lastTelemetryAt ? 'bg-slate-400' :
                    nHealth.state === 'ACTIVE' ? 'bg-emerald-500' :
                    nHealth.state === 'STALE' ? 'bg-amber-500' :
                    'bg-slate-700 dark:bg-slate-500'
                  }`} />
                  {n.id}
                </button>
              );
            })}
          </div>
        </div>

        {selectedNode && (
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5 pt-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {selectedNode.name}
                </span>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400 font-medium">
                  ({selectedNode.id})
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                <span>Sector: <strong className="text-slate-800 dark:text-slate-200 font-semibold">{selectedNode.sector}</strong></span>
                <span>•</span>
                <span>GW: <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedNode.gatewayId || 'None'}</strong></span>
              </div>
            </div>
            <div className="self-start sm:self-auto shrink-0">{getBadge()}</div>
          </div>
        )}
      </div>

      {/* Primary Telemetry Presentation */}
      {isRegisteredStandby ? (
        <div className="p-3 rounded-xs bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs shadow-2xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>Hardware Provisioned • Awaiting Field Telemetry</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Node <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedNode?.id}</strong> is registered to Base Station <span className="font-mono text-slate-800 dark:text-slate-200">{selectedNode?.gatewayId}</span> in <span className="font-medium text-slate-800 dark:text-slate-200">{selectedNode?.sector}</span>. Telemetry metrics will stream dynamically upon LoRa packet ingestion.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xs divide-x divide-slate-200 dark:divide-slate-800 text-center shadow-2xs">
          <div className="py-2 px-1">
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">TEMP</span>
            <span className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5 block tabular-nums">{tempStr}</span>
            <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">DHT22 Digital</span>
          </div>

          <div className="py-2 px-1">
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">HUMIDITY</span>
            <span className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5 block tabular-nums">{humStr}</span>
            <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">RH %</span>
          </div>

          <div className={`py-2 px-1 ${isSmokeSpike ? 'bg-amber-50 dark:bg-amber-950/40' : ''}`}>
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">SMOKE</span>
            <span className={`text-base font-bold font-mono mt-0.5 block tabular-nums ${isSmokeSpike ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'}`}>
              {smokeStr}
            </span>
            <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">MQ-2 ADC</span>
          </div>

          <div className={`py-2 px-1 ${flameDetected ? 'bg-red-50 dark:bg-red-950/40' : ''}`}>
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">FLAME</span>
            <span className={`text-xs font-bold font-mono mt-1 block truncate tabular-nums ${flameDetected ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
              {flameStr}
            </span>
            <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">Photodiode</span>
          </div>
        </div>
      )}

      {/* Secondary Diagnostics Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xs bg-white dark:bg-slate-900 text-xs divide-y divide-slate-100 dark:divide-slate-800 shadow-2xs">
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Signal className="w-3.5 h-3.5" />
            <span>LoRa Link Quality</span>
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {rssiStr} / {snrStr}
          </span>
        </div>

        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>Packet Sequence</span>
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {seqStr}
          </span>
        </div>

        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="text-slate-600 dark:text-slate-400">Last Telemetry Receipt</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {lastReceivedStr}
          </span>
        </div>

        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5" />
            <span>Coordinates &amp; Elev</span>
          </span>
          <span className="font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100 tabular-nums">
            {selectedNode ? `${selectedNode.latitude.toFixed(5)}°, ${selectedNode.longitude.toFixed(5)}° (${selectedNode.elevationMeters}m)` : '—'}
          </span>
        </div>

        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Zap className="w-3.5 h-3.5" />
            <span>Power &amp; Battery</span>
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {selectedNode?.batteryVoltage ? `${selectedNode.batteryVoltage.toFixed(2)}V (${selectedNode.batteryPercentage ?? '-'}%)` : isRegisteredStandby ? 'Standby' : 'Nominal'}
          </span>
        </div>
      </div>
    </div>
  );
}
