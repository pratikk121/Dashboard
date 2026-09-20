'use client';

import React from 'react';
import { EdgeNode, TelemetryReading, GatewayWithNodes } from '@/lib/types';
import { DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Radio, Signal, Cpu, Zap, MapPin, AlertTriangle, ShieldCheck, Flame, Droplets, Thermometer, Wind } from 'lucide-react';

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

  // Real sensor readings — never fabricate values
  const hasTemp = latest && Number.isFinite(latest.temperature);
  const tempVal = hasTemp ? latest.temperature : null;
  const tempStr = hasTemp ? `${latest.temperature.toFixed(1)}°C` : '—';
  const isTempCritical = hasTemp && latest.temperature >= 55;
  const isTempWarning = hasTemp && latest.temperature >= 45 && latest.temperature < 55;

  const hasHum = latest && Number.isFinite(latest.humidity);
  const humVal = hasHum ? latest.humidity : null;
  const humStr = hasHum ? `${latest.humidity.toFixed(1)}%` : '—';
  const isLowHumidityRisk = hasHum && latest.humidity < 25;

  const hasSmoke = latest && latest.smokeAdc !== undefined && latest.smokeAdc !== null && !isNaN(latest.smokeAdc);
  const smokeVal = hasSmoke ? latest.smokeAdc : null;
  const smokeStr = hasSmoke ? `${latest.smokeAdc}` : '—';
  const isSmokeCritical = hasSmoke && latest.smokeAdc >= 2200;
  const isSmokeWarning = hasSmoke && latest.smokeAdc >= 1600 && latest.smokeAdc < 2200;

  const hasFlame = latest && latest.flameRaw !== undefined && latest.flameRaw !== null && !isNaN(latest.flameRaw);
  const flameDetected = latest ? latest.flameDetected || (hasFlame && latest.flameRaw < 100) : false;

  const hasRssi = latest && Number.isFinite(latest.rssi);
  const rssiVal = hasRssi ? latest.rssi : null;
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

  // Calculate LoRa RF Signal Bar count (1 to 4 bars) based on real RSSI
  const signalBars = (() => {
    if (!hasRssi || rssiVal === null) return 0;
    if (rssiVal >= -75) return 4;
    if (rssiVal >= -90) return 3;
    if (rssiVal >= -105) return 2;
    return 1;
  })();

  const getStatusBadge = () => {
    if (isCritical) {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-600 flex items-center gap-1 shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
          Active Fire
        </span>
      );
    }
    if (isRegisteredStandby) {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-medium uppercase bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
          Standby
        </span>
      );
    }
    if (health?.state === 'ACTIVE') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-600/70 flex items-center gap-1 shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
          Online
        </span>
      );
    }
    if (health?.state === 'STALE') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-600 flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
          Stale Link
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-medium uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
        Link Lost
      </span>
    );
  };

  return (
    <div className="flex-1 flex flex-col p-3 overflow-y-auto space-y-3 select-auto text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-[#0c121e]">
      {/* Node Quick-Selector & Identity Header */}
      <div className="space-y-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Node Telemetry Inspector
          </span>
          {/* Quick Node Pills */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-0.5 rounded">
            {nodes.map((n) => {
              const isSel = n.id === selectedNode?.id;
              const nHealth = getNodeHealth(n);
              const nCrit = n.status === 'CRITICAL';
              const shortId = n.id.replace('NODE-', '');

              return (
                <button
                  key={n.id}
                  onClick={() => setSelectedNodeId(n.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors flex items-center gap-1 ${
                    isSel
                      ? 'bg-sky-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                  title={`${n.name} (${n.id})`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    nCrit ? 'bg-red-500 animate-pulse' :
                    !n.lastTelemetryAt ? 'bg-slate-400 dark:bg-slate-500' :
                    nHealth.state === 'ACTIVE' ? 'bg-emerald-500' :
                    nHealth.state === 'STALE' ? 'bg-amber-500' :
                    'bg-slate-400 dark:bg-slate-600'
                  }`} />
                  <span>{shortId}</span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedNode && (
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">
                  {selectedNode.name}
                </span>
                <span className="font-mono text-xs text-sky-600 dark:text-sky-400 font-medium">
                  ({selectedNode.id})
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                <span>Sector: <strong className="text-slate-800 dark:text-slate-200 font-medium">{selectedNode.sector}</strong></span>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span>Gateway: <strong className="font-mono text-slate-800 dark:text-slate-200 font-medium">{selectedNode.gatewayId || 'None'}</strong></span>
              </div>
            </div>
            <div>{getStatusBadge()}</div>
          </div>
        )}
      </div>

      {/* Primary Telemetry Presentation */}
      {isRegisteredStandby ? (
        <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs space-y-1.5">
          <div className="font-medium text-slate-900 dark:text-slate-200 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Hardware Provisioned • Awaiting Field Telemetry</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Node <span className="font-mono text-slate-900 dark:text-slate-200 font-medium">{selectedNode?.id}</span> is registered to Base Gateway <span className="font-mono text-slate-900 dark:text-slate-200">{selectedNode?.gatewayId}</span> in <span className="text-slate-900 dark:text-slate-200">{selectedNode?.sector}</span>. Live sensor metrics will populate upon LoRa packet ingestion.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Tactical 2x2 Sensor Metric Cards with Real Threshold Gauges */}
          <div className="grid grid-cols-2 gap-2">
            {/* 1. Temperature Gauge */}
            <div className={`p-2.5 rounded bg-slate-50 dark:bg-slate-900/80 border transition-colors ${
              isTempCritical ? 'border-red-500 dark:border-red-600/80 bg-red-50 dark:bg-red-950/20' :
              isTempWarning ? 'border-amber-500 dark:border-amber-600/70 bg-amber-50 dark:bg-amber-950/20' :
              'border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <Thermometer className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  Temperature
                </span>
                <span className="font-mono text-[9px] text-slate-500">DHT22</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className={`text-xl font-bold font-mono tabular-nums ${
                  isTempCritical ? 'text-red-600 dark:text-red-400' :
                  isTempWarning ? 'text-amber-600 dark:text-amber-400' :
                  'text-slate-900 dark:text-white'
                }`}>
                  {tempStr}
                </span>
                {isTempCritical && (
                  <span className="text-[9px] font-bold text-red-600 dark:text-red-400 uppercase">Critical</span>
                )}
                {isTempWarning && (
                  <span className="text-[9px] font-semibold text-amber-600 dark:text-amber-400 uppercase">High</span>
                )}
              </div>
              {/* Range bar (0 to 60°C) with logic thresholds */}
              {tempVal !== null && (
                <div className="mt-2">
                  <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex">
                    <div 
                      className={`h-full transition-all duration-300 ${
                        isTempCritical ? 'bg-red-500' : isTempWarning ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, (tempVal / 60) * 100))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[8px] font-mono text-slate-500 mt-1">
                    <span>0°C</span>
                    <span className="text-amber-600 dark:text-amber-500/80">Warn 45°</span>
                    <span className="text-red-600 dark:text-red-500/80">Crit 55°</span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Humidity Gauge */}
            <div className={`p-2.5 rounded bg-slate-50 dark:bg-slate-900/80 border transition-colors ${
              isLowHumidityRisk ? 'border-amber-500 dark:border-amber-600/70 bg-amber-50 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <Droplets className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                  Humidity
                </span>
                <span className="font-mono text-[9px] text-slate-500">RH %</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {humStr}
                </span>
                {isLowHumidityRisk && (
                  <span className="text-[9px] font-semibold text-amber-600 dark:text-amber-400 uppercase">Dry Fuel</span>
                )}
              </div>
              {/* Range bar (0 to 100%) */}
              {humVal !== null && (
                <div className="mt-2">
                  <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${
                        isLowHumidityRisk ? 'bg-amber-500' : 'bg-sky-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, humVal))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[8px] font-mono text-slate-500 mt-1">
                    <span className="text-amber-600 dark:text-amber-500/80">&lt;25% Dry</span>
                    <span>100%</span>
                  </div>
                </div>
              )}
            </div>

            {/* 3. MQ-2 Smoke Density Gauge */}
            <div className={`p-2.5 rounded bg-slate-50 dark:bg-slate-900/80 border transition-colors ${
              isSmokeCritical ? 'border-red-500 dark:border-red-600/80 bg-red-50 dark:bg-red-950/20' :
              isSmokeWarning ? 'border-amber-500 dark:border-amber-600/70 bg-amber-50 dark:bg-amber-950/20' :
              'border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <Wind className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  Smoke ADC
                </span>
                <span className="font-mono text-[9px] text-slate-500">MQ-2</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className={`text-xl font-bold font-mono tabular-nums ${
                  isSmokeCritical ? 'text-red-600 dark:text-red-400' :
                  isSmokeWarning ? 'text-amber-600 dark:text-amber-400' :
                  'text-slate-900 dark:text-white'
                }`}>
                  {smokeStr}
                </span>
                {isSmokeCritical && (
                  <span className="text-[9px] font-bold text-red-600 dark:text-red-400 uppercase">Smoke Alert</span>
                )}
                {isSmokeWarning && (
                  <span className="text-[9px] font-semibold text-amber-600 dark:text-amber-400 uppercase">Elevated</span>
                )}
              </div>
              {/* Range bar (1000 to 3000 ADC) */}
              {smokeVal !== null && (
                <div className="mt-2">
                  <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${
                        isSmokeCritical ? 'bg-red-500' : isSmokeWarning ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, ((smokeVal - 1000) / 2000) * 100))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[8px] font-mono text-slate-500 mt-1">
                    <span>Base ~1380</span>
                    <span className="text-amber-600 dark:text-amber-500/80">Warn 1600</span>
                    <span className="text-red-600 dark:text-red-500/80">Crit 2200</span>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Optical Flame Photodiode */}
            <div className={`p-2.5 rounded bg-slate-50 dark:bg-slate-900/80 border transition-colors ${
              flameDetected ? 'border-red-500 dark:border-red-600/90 bg-red-50 dark:bg-red-950/30' : 'border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <Flame className={`w-3.5 h-3.5 ${flameDetected ? 'text-red-500 animate-pulse' : 'text-slate-400'}`} />
                  Flame Sensor
                </span>
                <span className="font-mono text-[9px] text-slate-500">Optical IR</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className={`text-base font-bold font-mono tracking-tight tabular-nums ${
                  flameDetected ? 'text-red-600 dark:text-red-400 font-black' : 'text-emerald-600 dark:text-emerald-400'
                }`}>
                  {flameDetected ? '🔥 FLAME DETECTED' : 'CLEAR'}
                </span>
              </div>
              <div className="mt-2 text-[9px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Reading: {hasFlame ? `${latest.flameRaw} ADC` : '—'}</span>
                <span className="text-slate-500">&lt;100 ADC = Fire</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secondary Hardware & RF Diagnostics (Strictly authentic) */}
      <div className="border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-900/80 divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
        {/* LoRa RF Link Quality */}
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Signal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>LoRa Link Quality</span>
          </span>
          <div className="flex items-center gap-2">
            {/* Visual Signal Bars */}
            <div className="flex items-end gap-0.5 h-3">
              <span className={`w-1 rounded-xs ${signalBars >= 1 ? 'bg-sky-500 dark:bg-sky-400 h-1.5' : 'bg-slate-300 dark:bg-slate-700 h-1.5'}`} />
              <span className={`w-1 rounded-xs ${signalBars >= 2 ? 'bg-sky-500 dark:bg-sky-400 h-2' : 'bg-slate-300 dark:bg-slate-700 h-2'}`} />
              <span className={`w-1 rounded-xs ${signalBars >= 3 ? 'bg-sky-500 dark:bg-sky-400 h-2.5' : 'bg-slate-300 dark:bg-slate-700 h-2.5'}`} />
              <span className={`w-1 rounded-xs ${signalBars >= 4 ? 'bg-sky-500 dark:bg-sky-400 h-3' : 'bg-slate-300 dark:bg-slate-700 h-3'}`} />
            </div>
            <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums text-[11px]">
              {rssiStr} / {snrStr}
            </span>
          </div>
        </div>

        {/* Packet Sequence */}
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Packet Sequence</span>
          </span>
          <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums text-[11px]">
            {seqStr}
          </span>
        </div>

        {/* Last Receipt */}
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="text-slate-500 dark:text-slate-400">Last Telemetry Receipt</span>
          <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums text-[11px]">
            {lastReceivedStr}
          </span>
        </div>

        {/* Coordinates & Elevation */}
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Coordinates &amp; Elev</span>
          </span>
          <span className="font-mono text-[11px] font-medium text-slate-900 dark:text-white tabular-nums">
            {selectedNode ? `${selectedNode.latitude.toFixed(5)}°, ${selectedNode.longitude.toFixed(5)}° (${selectedNode.elevationMeters}m)` : '—'}
          </span>
        </div>

        {/* Power Architecture (Hardware Design: Continuous 5V DC Bus, Zero Battery Telemetry) */}
        <div className="p-2 flex items-center justify-between text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>Power Architecture</span>
          </span>
          <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums text-[11px]">
            Continuous Bus (5V DC)
          </span>
        </div>
      </div>
    </div>
  );
}
