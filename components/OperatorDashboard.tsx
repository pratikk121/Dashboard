'use client';

import React, { useState } from 'react';
import { 
  Flame, 
  AlertTriangle, 
  Wind, 
  Droplets, 
  Sun, 
  Battery, 
  Signal, 
  CheckCircle2, 
  MapPin, 
  Radio, 
  ExternalLink,
  ShieldCheck,
  Bell,
  Compass,
  Zap
} from 'lucide-react';
import { EdgeNode, TelemetryReading, IncidentAlert } from '@/lib/types';

interface OperatorDashboardProps {
  nodes: EdgeNode[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onTriggerFireTest: (nodeId: string) => void;
  onTriggerSmokeTest: (nodeId: string) => void;
}

export function OperatorDashboard({
  nodes,
  telemetry,
  alerts,
  selectedNodeId,
  setSelectedNodeId,
  onAcknowledgeAlert,
  onResolveAlert,
  onTriggerFireTest,
  onTriggerSmokeTest,
}: OperatorDashboardProps) {
  const [dispatchNote, setDispatchNote] = useState<string>('');

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0] || {
    id: 'NODE-DEMO-01',
    nodeKey: 'NODE-DEMO-01',
    name: 'Sensor Node 1',
    gatewayId: 'GW-DESK-01',
    sector: 'Sector Alpha',
    latitude: 37.75,
    longitude: -119.53,
    elevationMeters: 1800,
    status: 'ONLINE' as const,
    batteryVoltage: null,
    batteryPercentage: null,
    solarCharging: false,
    solarCurrentMa: 0,
    lastTelemetryAt: null,
    firmwareVersion: 'v1.4.2',
  };
  const nodeTelemetry = telemetry.filter((t) => t.nodeId === selectedNode?.id);
  const latestReading = nodeTelemetry[0] || telemetry[0];

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');

  // MQ-2 Smoke status computation
  const smokeAdc = latestReading ? latestReading.smokeAdc : 1380;
  const isSmokeCritical = smokeAdc >= 2000;
  const isSmokeWarning = smokeAdc >= 1600 && smokeAdc < 2000;

  // Optical Flame status computation
  const isFlameDetected = latestReading ? latestReading.flameDetected : false;
  const flameRaw = latestReading ? latestReading.flameRaw : 220;

  return (
    <div className="space-y-6">
      {/* Active Incidents Emergency Banner if active alerts exist */}
      {activeAlerts.length > 0 && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4 shadow-lg shadow-rose-950/50 backdrop-blur-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-lg bg-rose-600/30 text-rose-400 border border-rose-500/40 animate-pulse">
                <Flame className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono text-xs font-bold uppercase tracking-wider">
                    {activeAlerts[0].severity} ALARM
                  </span>
                  <h3 className="font-bold text-white text-base font-mono">
                    {activeAlerts[0].title} — {activeAlerts[0].nodeName} ({activeAlerts[0].sector})
                  </h3>
                </div>
                <p className="text-sm text-rose-200/90 mt-1">
                  {activeAlerts[0].message}
                </p>
                <div className="text-xs text-rose-400/80 font-mono mt-1">
                  Triggered at: {new Date(activeAlerts[0].triggeredAt).toLocaleTimeString()}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-end md:self-center">
              <button
                id="btn-ack-top-alert"
                onClick={() => onAcknowledgeAlert(activeAlerts[0].id)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow transition-colors flex items-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Acknowledge</span>
              </button>
              <button
                id="btn-resolve-top-alert"
                onClick={() => onResolveAlert(activeAlerts[0].id)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Clear Incident</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grid: Tactical Sector Map + Selected Node Live Gauges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col: Tactical Sector Map & Fleet Overview (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Tactical Fleet Topology // 433 MHz Coverage
                </h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">Sierra National Forest Grid</span>
            </div>

            {/* Tactical Sector Visual Map */}
            <div className="relative w-full h-80 bg-slate-950 rounded-lg border border-slate-800 overflow-hidden select-none">
              {/* Topographical grid lines */}
              <div 
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage: `
                    linear-gradient(to right, #334155 1px, transparent 1px),
                    linear-gradient(to bottom, #334155 1px, transparent 1px)
                  `,
                  backgroundSize: '40px 40px'
                }}
              />

              {/* Contour lines representation */}
              <svg className="absolute inset-0 w-full h-full opacity-15 pointer-events-none">
                <circle cx="50%" cy="50%" r="140" fill="none" stroke="#64748b" strokeWidth="1" strokeDasharray="4 4" />
                <circle cx="50%" cy="50%" r="90" fill="none" stroke="#64748b" strokeWidth="1" strokeDasharray="6 6" />
                <circle cx="50%" cy="50%" r="40" fill="none" stroke="#64748b" strokeWidth="1" />
                <path d="M 0 160 Q 200 80, 400 160 T 800 160" fill="none" stroke="#475569" strokeWidth="1" />
                <path d="M 0 240 Q 200 180, 500 250 T 800 240" fill="none" stroke="#475569" strokeWidth="1" />
              </svg>

              {/* Central Base Station Desk Gateway Marker */}
              <div 
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
                style={{ zIndex: 10 }}
              >
                <div className="w-9 h-9 rounded-full bg-slate-800/90 border-2 border-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-400 bg-slate-900/90 px-1.5 py-0.5 rounded border border-emerald-500/30 mt-1 whitespace-nowrap">
                  BASE GATEWAY (USB)
                </span>
              </div>

              {/* Node Position Markers */}
              {nodes.map((node) => {
                // Layout positions on the tactical radar map
                const positions: Record<string, { left: string; top: string }> = {
                  'NODE-DEMO-01': { left: '26%', top: '22%' },
                  'NODE-DEMO-02': { left: '74%', top: '30%' },
                  'NODE-DEMO-03': { left: '80%', top: '75%' },
                  'NODE-DEMO-04': { left: '20%', top: '72%' },
                  '1': { left: '26%', top: '22%' },
                  '2': { left: '74%', top: '30%' },
                };
                const pos = positions[node.id] || { left: '50%', top: '30%' };

                const isSelected = node.id === selectedNodeId;
                const isCritical = node.status === 'CRITICAL';
                const isWarning = node.status === 'WARNING';

                const markerColor = isCritical
                  ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                  : isWarning
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-emerald-600 border-emerald-400 text-white';

                return (
                  <button
                    key={node.id}
                    id={`map-node-${node.id}`}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ left: pos.left, top: pos.top }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer transition-transform ${
                      isSelected ? 'scale-110 z-30' : 'hover:scale-105 z-20'
                    }`}
                  >
                    {/* Pulsing ring for critical nodes */}
                    {isCritical && (
                      <span className="absolute -inset-2 rounded-full bg-rose-500/40 animate-ping" />
                    )}

                    {/* Radio propagation link to base station */}
                    <svg className="absolute -z-10 overflow-visible pointer-events-none">
                      <line
                        x1="0"
                        y1="0"
                        x2={node.id === 'NODE-DEMO-01' || node.id === '1' ? '110' : node.id === 'NODE-DEMO-02' || node.id === '2' ? '-90' : '-110'}
                        y2={node.id === 'NODE-DEMO-01' || node.id === '1' ? '90' : node.id === 'NODE-DEMO-02' || node.id === '2' ? '65' : '-75'}
                        stroke={isCritical ? '#f43f5e' : isSelected ? '#f59e0b' : '#334155'}
                        strokeWidth={isSelected ? '2' : '1'}
                        strokeDasharray="3 3"
                      />
                    </svg>

                    <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center shadow-lg transition-all ${markerColor} ${
                      isSelected ? 'ring-4 ring-amber-400/50' : ''
                    }`}>
                      {isCritical ? (
                        <Flame className="w-4 h-4 fill-white animate-bounce" />
                      ) : (
                        <span className="font-mono font-bold text-xs">{node.id.replace('NODE-DEMO-0', '')}</span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-col items-center">
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap ${
                        isSelected 
                          ? 'bg-amber-500 text-slate-950 font-black' 
                          : 'bg-slate-900/90 text-slate-200 border border-slate-700'
                      }`}>
                        {node.name}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">
                        {node.batteryPercentage !== null ? `${node.batteryPercentage}%` : 'N/A'} • {node.status}
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* Map Legend */}
              <div className="absolute bottom-2 left-2 bg-slate-900/90 border border-slate-800 rounded p-2 text-[10px] font-mono text-slate-300 space-y-1 pointer-events-none">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  <span>NORMAL (MQ-2 ~1380 ADC)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span>WARNING (Smoke &gt; 1600 ADC)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                  <span>CRITICAL (Flame &lt; 100 ADC)</span>
                </div>
              </div>
            </div>

            {/* Quick Node Selector Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {nodes.map((n) => {
                const isSel = n.id === selectedNodeId;
                const statusBadge = n.status === 'CRITICAL' 
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                  : n.status === 'WARNING'
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                  : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';

                return (
                  <button
                    key={n.id}
                    id={`btn-select-node-${n.id}`}
                    onClick={() => setSelectedNodeId(n.id)}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSel 
                        ? 'bg-slate-800 border-amber-500 shadow-md ring-1 ring-amber-500/40' 
                        : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-300">
                      <span>Node {n.id}</span>
                      <span className={`px-1.5 py-0.2 text-[10px] rounded border ${statusBadge}`}>
                        {n.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-1">{n.name}</div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-1">
                      <span>Batt: {n.batteryPercentage !== null ? `${n.batteryPercentage}%` : 'N/A'}</span>
                      <span>{n.batteryVoltage !== null ? `${n.batteryVoltage.toFixed(2)}V` : '--'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Edge Simulation Triggers */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                Live Edge Scenario Injector (Target: Node {selectedNode?.id} - {selectedNode?.name})
              </span>
              <span className="text-[10px] text-amber-500 font-mono">Interactive Edge Verification</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btn-sim-fire"
                onClick={() => onTriggerFireTest(selectedNode.id)}
                className="px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold shadow flex items-center gap-1.5 transition-colors"
              >
                <Flame className="w-3.5 h-3.5 fill-white" />
                <span>Trigger Optical Flame (ADC &lt; 100)</span>
              </button>
              <button
                id="btn-sim-smoke"
                onClick={() => onTriggerSmokeTest(selectedNode.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-600 text-white text-xs font-semibold shadow flex items-center gap-1.5 transition-colors"
              >
                <Wind className="w-3.5 h-3.5" />
                <span>Simulate Smoke Spike (1940 ADC)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Col: Selected Node Telemetry Gauges (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-mono text-xs font-bold border border-amber-500/30">
                    {selectedNode.nodeKey}
                  </span>
                  <h3 className="font-bold text-white text-base font-mono">
                    {selectedNode.name}
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedNode.sector} • Elevation: {selectedNode.elevationMeters}m
                </p>
              </div>
              <div className="text-right">
                <span className={`px-2 py-1 rounded text-xs font-bold font-mono ${
                  selectedNode.status === 'CRITICAL'
                    ? 'bg-rose-600 text-white animate-pulse'
                    : selectedNode.status === 'WARNING'
                    ? 'bg-amber-600 text-white'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                }`}>
                  {selectedNode.status}
                </span>
                <div className="text-[10px] text-slate-500 font-mono mt-1">
                  Last seen: {latestReading ? new Date(latestReading.timestamp).toLocaleTimeString() : 'N/A'}
                </div>
              </div>
            </div>

            {/* 4 Mission-Critical Sensor Reading Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 1. MQ-2 Smoke Sensor Card */}
              <div className={`p-3 rounded-lg border transition-all ${
                isSmokeCritical
                  ? 'bg-rose-950/50 border-rose-500/60 shadow-md'
                  : isSmokeWarning
                  ? 'bg-amber-950/40 border-amber-500/50'
                  : 'bg-slate-950/80 border-slate-800'
              }`}>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Wind className="w-3.5 h-3.5 text-orange-400" />
                    MQ-2 Smoke / Gas
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">GPIO 34</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-black font-mono text-white">
                    {smokeAdc} <span className="text-xs font-normal text-slate-400">ADC</span>
                  </span>
                  <span className={`text-[11px] font-bold font-mono uppercase ${
                    isSmokeCritical ? 'text-rose-400' : isSmokeWarning ? 'text-amber-400' : 'text-emerald-400'
                  }`}>
                    {isSmokeCritical ? 'CRITICAL' : isSmokeWarning ? 'ELEVATED' : 'CLEAN AIR'}
                  </span>
                </div>
                {/* Progress bar with baseline indicator */}
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden relative">
                  <div 
                    className={`h-full transition-all ${
                      isSmokeCritical ? 'bg-rose-500' : isSmokeWarning ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(5, (smokeAdc / 3000) * 100))}%` }}
                  />
                </div>
                <div className="flex justify-between text-[9px] font-mono text-slate-500 mt-1">
                  <span>Baseline: ~1380</span>
                  <span>Warn: &gt;1600</span>
                  <span>Crit: &gt;2200</span>
                </div>
              </div>

              {/* 2. IR Photodiode Flame Card */}
              <div className={`p-3 rounded-lg border transition-all ${
                isFlameDetected
                  ? 'bg-rose-950/60 border-rose-500/70 shadow-lg shadow-rose-950/60 animate-pulse'
                  : 'bg-slate-950/80 border-slate-800'
              }`}>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Flame className={`w-3.5 h-3.5 ${isFlameDetected ? 'text-rose-400 fill-rose-400' : 'text-amber-400'}`} />
                    IR Flame Sensor
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">GPIO 35</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-black font-mono text-white">
                    {flameRaw} <span className="text-xs font-normal text-slate-400">ADC</span>
                  </span>
                  <span className={`text-[11px] font-bold font-mono uppercase ${
                    isFlameDetected ? 'text-rose-400 animate-bounce' : 'text-emerald-400'
                  }`}>
                    {isFlameDetected ? '🔥 FLAME DETECTED' : 'SECURE'}
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden relative">
                  <div 
                    className={`h-full transition-all ${isFlameDetected ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.min(100, (flameRaw / 250) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[9px] font-mono text-slate-500 mt-1">
                  <span>Threshold: &lt; 100</span>
                  <span>Ambient: 200-240</span>
                </div>
              </div>

              {/* 3. DHT22 Temperature & Humidity */}
              <div className="p-3 rounded-lg border bg-slate-950/80 border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    DHT22 Climate
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">GPIO 27</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-xs text-slate-500 font-mono">Ambient Temp</span>
                    <div className="text-xl font-black font-mono text-white">
                      {latestReading ? latestReading.temperature.toFixed(1) : '24.0'}°C
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 font-mono">Humidity</span>
                    <div className="text-xl font-black font-mono text-cyan-400 flex items-center gap-1">
                      <Droplets className="w-3 h-3" />
                      {latestReading ? latestReading.humidity.toFixed(1) : '45.0'}%
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-2">
                  Single-bus 1-Wire protocol
                </div>
              </div>

              {/* 4. SX1278 LoRa Telemetry & RF Link */}
              <div className="p-3 rounded-lg border bg-slate-950/80 border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Signal className="w-3.5 h-3.5 text-emerald-400" />
                    LoRa RF Link
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">SPI 18/19/23</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-xs text-slate-500 font-mono">RSSI</span>
                    <div className="text-xl font-black font-mono text-white">
                      {latestReading ? latestReading.rssi : -76} <span className="text-xs text-slate-400 font-normal">dBm</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 font-mono">SNR</span>
                    <div className="text-xl font-black font-mono text-emerald-400">
                      {latestReading ? latestReading.snr : 8.5} <span className="text-xs text-slate-400 font-normal">dB</span>
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-2 flex items-center justify-between">
                  <span>SF10 • BW 125 kHz</span>
                  <span>433.00 MHz</span>
                </div>
              </div>
            </div>

            {/* Power Bus Subsystem Status */}
            <div className="mt-4 p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
                <span className="flex items-center gap-1 font-semibold text-slate-300">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Power Harvest Bus (Solar + 18650)
                </span>
                <span className="text-emerald-400 font-bold">
                  {selectedNode.batteryPercentage !== null ? `${selectedNode.batteryPercentage}%` : 'N/A'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500 text-[10px]">18650 Cell</div>
                  <div className="font-bold text-slate-200 mt-0.5">
                    {selectedNode.batteryVoltage !== null ? `${selectedNode.batteryVoltage.toFixed(2)}V` : 'N/A'}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500 text-[10px]">Solar 6W Loop</div>
                  <div className="font-bold text-emerald-400 mt-0.5">
                    {selectedNode.solarCurrentMa !== undefined && selectedNode.solarCurrentMa !== null 
                      ? `+${selectedNode.solarCurrentMa} mA` 
                      : 'N/A'}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500 text-[10px]">MT3608 Boost</div>
                  <div className="font-bold text-amber-400 mt-0.5">5.0V Active</div>
                </div>
              </div>
            </div>

            {/* Raw Serial / Packet Snapshot */}
            <div className="mt-3 p-2 rounded bg-slate-950 border border-slate-800/80 font-mono text-[11px]">
              <div className="text-slate-500 text-[10px] mb-1">Raw LoRa TX Packet Payload:</div>
              <code className="text-emerald-400 break-all select-all font-semibold">
                {latestReading?.rawPayload || `${selectedNode.id},24.5,42.0,1380,0`}
              </code>
            </div>
          </div>

          {/* Active Incidents & Operator Log */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Incident Management ({alerts.length})
                </h3>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 font-mono bg-slate-950/40 rounded-lg border border-slate-800">
                  No active incidents recorded. All forest sectors secure.
                </div>
              ) : (
                alerts.slice(0, 5).map((alt) => {
                  const isCrit = alt.severity === 'CRITICAL';
                  return (
                    <div
                      key={alt.id}
                      className={`p-2.5 rounded-lg border text-xs font-mono transition-all ${
                        alt.status === 'ACTIVE'
                          ? isCrit
                            ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                            : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                          : 'bg-slate-950/40 border-slate-800/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold flex items-center gap-1.5">
                          {isCrit && <Flame className="w-3 h-3 fill-rose-500 text-rose-500" />}
                          {alt.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700">
                          {alt.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
                        {alt.message}
                      </p>
                      <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-800/60 text-[10px] text-slate-500">
                        <span>Node {alt.nodeId} ({alt.sector})</span>
                        <div className="flex items-center gap-2">
                          {alt.status === 'ACTIVE' && (
                            <button
                              onClick={() => onAcknowledgeAlert(alt.id)}
                              className="text-amber-400 hover:underline font-semibold"
                            >
                              Ack
                            </button>
                          )}
                          {alt.status !== 'RESOLVED' && (
                            <button
                              onClick={() => onResolveAlert(alt.id)}
                              className="text-emerald-400 hover:underline font-semibold"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
