'use client';

import React, { useState, useMemo } from 'react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  ReferenceLine,
  Legend
} from 'recharts';
import { 
  Download, 
  Filter, 
  Activity, 
  Wind, 
  Flame, 
  Thermometer, 
  Signal, 
  RefreshCw,
  Search
} from 'lucide-react';
import { TelemetryReading, EdgeNode } from '@/lib/types';

interface TelemetryChartsProps {
  telemetry: TelemetryReading[];
  nodes: EdgeNode[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  onRefresh: () => void;
}

export function TelemetryCharts({
  telemetry,
  nodes,
  selectedNodeId,
  setSelectedNodeId,
  onRefresh,
}: TelemetryChartsProps) {
  const [timeWindow, setTimeWindow] = useState<'30m' | '1h' | 'all'>('1h');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filter readings by selected node
  const filteredReadings = useMemo(() => {
    let list = telemetry;
    if (selectedNodeId && selectedNodeId !== 'ALL') {
      list = list.filter((r) => r.nodeId === selectedNodeId);
    }
    // Sort chronologically for charting (oldest to newest)
    return [...list].reverse();
  }, [telemetry, selectedNodeId]);

  // Chart data formatted
  const chartData = useMemo(() => {
    return filteredReadings.map((r) => {
      const d = new Date(r.timestamp);
      const timeLabel = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
      return {
        time: timeLabel,
        temperature: r.temperature,
        humidity: r.humidity,
        smokeAdc: r.smokeAdc,
        flameRaw: r.flameRaw,
        flameDetected: r.flameDetected ? 1 : 0,
        rssi: r.rssi,
        snr: r.snr,
        battery: r.batteryVoltage,
        nodeId: r.nodeId,
      };
    });
  }, [filteredReadings]);

  // Table search filtered readings (newest first)
  const tableReadings = useMemo(() => {
    return telemetry.filter((r) => {
      if (selectedNodeId && selectedNodeId !== 'ALL' && r.nodeId !== selectedNodeId) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.rawPayload.toLowerCase().includes(q) ||
        r.nodeId.toLowerCase().includes(q) ||
        r.gatewayId.toLowerCase().includes(q)
      );
    });
  }, [telemetry, selectedNodeId, searchQuery]);

  const handleExportCsv = () => {
    window.location.href = '/api/export?format=csv';
  };

  const handleExportJson = () => {
    window.location.href = '/api/export?format=json';
  };

  return (
    <div className="space-y-6">
      {/* Chart Controls & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-slate-300 text-xs font-mono font-bold">
            <Filter className="w-3.5 h-3.5 text-amber-500" />
            <span>NODE FILTER:</span>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              id="chart-filter-all"
              onClick={() => setSelectedNodeId('ALL')}
              className={`px-2.5 py-1 rounded text-xs font-mono font-semibold transition-all ${
                selectedNodeId === 'ALL' || !selectedNodeId
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Nodes
            </button>
            {nodes.map((n) => (
              <button
                key={n.id}
                id={`chart-filter-node-${n.id}`}
                onClick={() => setSelectedNodeId(n.id)}
                className={`px-2.5 py-1 rounded text-xs font-mono font-semibold transition-all ${
                  selectedNodeId === n.id
                    ? 'bg-amber-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {n.id}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="btn-refresh-charts"
            onClick={onRefresh}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
            title="Refresh telemetry buffer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            id="btn-export-csv"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Export</span>
          </button>

          <button
            id="btn-export-json"
            onClick={handleExportJson}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Grid of 2x2 Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: MQ-2 Smoke Sensor ADC Readings */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Wind className="w-4 h-4 text-orange-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                MQ-2 Smoke & Gas Concentration (ADC)
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Clean Baseline: ~1380 ADC</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis domain={[1200, 3000]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px', color: '#f8fafc' }}
                />
                <ReferenceLine y={1380} stroke="#10b981" strokeDasharray="3 3" label={{ value: 'Clean Air ~1380', fill: '#10b981', fontSize: 10, position: 'insideBottomRight' }} />
                <ReferenceLine y={1600} stroke="#f59e0b" strokeDasharray="3 3" label={{ value: 'Warning >1600', fill: '#f59e0b', fontSize: 10, position: 'insideBottomRight' }} />
                <ReferenceLine y={2200} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Critical >2200', fill: '#ef4444', fontSize: 10, position: 'insideTopRight' }} />
                <Line
                  type="monotone"
                  dataKey="smokeAdc"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={false}
                  name="MQ-2 ADC"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Optical IR Photodiode Flame Sensor */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                IR Photodiode Optical Flame (ADC Raw)
              </h3>
            </div>
            <span className="text-[10px] text-rose-400 font-mono">Flame Drop: &lt; 100 ADC</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis domain={[0, 260]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px', color: '#f8fafc' }}
                />
                <ReferenceLine y={100} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'FLAME THRESHOLD (<100)', fill: '#ef4444', fontSize: 10, position: 'insideTopLeft' }} />
                <ReferenceLine y={220} stroke="#10b981" strokeDasharray="3 3" label={{ value: 'Ambient Daylight (200-240)', fill: '#10b981', fontSize: 10, position: 'insideBottomRight' }} />
                <Line
                  type="monotone"
                  dataKey="flameRaw"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={false}
                  name="Flame ADC Raw"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: DHT22 Temperature & Humidity */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                DHT22 Ambient Climate (Temp °C vs Humidity %)
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">1-Wire Digital Bus (GPIO 27)</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis yAxisId="temp" domain={[10, 60]} stroke="#f59e0b" tick={{ fontSize: 10, fill: '#f59e0b' }} />
                <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} stroke="#06b6d4" tick={{ fontSize: 10, fill: '#06b6d4' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px', color: '#f8fafc' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="temp"
                  type="monotone"
                  dataKey="temperature"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                  name="Temp (°C)"
                />
                <Line
                  yAxisId="hum"
                  type="monotone"
                  dataKey="humidity"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={false}
                  name="Humidity (%)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: SX1278 Ra-02 LoRa RF Link (RSSI & SNR) */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Signal className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                LoRa 433 MHz Signal Quality (RSSI & SNR)
              </h3>
            </div>
            <span className="text-[10px] text-emerald-400 font-mono">SF10 • BW 125 kHz</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis yAxisId="rssi" domain={[-120, -50]} stroke="#10b981" tick={{ fontSize: 10, fill: '#10b981' }} />
                <YAxis yAxisId="snr" orientation="right" domain={[-10, 15]} stroke="#8b5cf6" tick={{ fontSize: 10, fill: '#8b5cf6' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px', color: '#f8fafc' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="rssi"
                  type="monotone"
                  dataKey="rssi"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  name="RSSI (dBm)"
                />
                <Line
                  yAxisId="snr"
                  type="monotone"
                  dataKey="snr"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  dot={false}
                  name="SNR (dB)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live LoRa Ingestion Log Stream Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">
              Live LoRa Packet Ingestion Feed ({tableReadings.length} Packets)
            </h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Search packet or node..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-3">Seq / Time</th>
                <th className="py-2.5 px-3">Node</th>
                <th className="py-2.5 px-3">Temp (°C)</th>
                <th className="py-2.5 px-3">Humidity</th>
                <th className="py-2.5 px-3">MQ-2 Smoke</th>
                <th className="py-2.5 px-3">Flame State</th>
                <th className="py-2.5 px-3">LoRa RF</th>
                <th className="py-2.5 px-3">Raw Payload (UART)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {tableReadings.slice(0, 15).map((r) => {
                const isFlame = r.flameDetected;
                const isSmokeWarn = r.smokeAdc >= 1600;
                return (
                  <tr key={r.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                      <span className="text-amber-500 font-bold">#{r.packetSequence ?? '—'}</span>
                      <span className="text-slate-500 ml-2">{new Date(r.timestamp).toLocaleTimeString()}</span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">
                      Node {r.nodeId}
                    </td>
                    <td className="py-2.5 px-3 text-amber-400 whitespace-nowrap">
                      {r.temperature.toFixed(1)}°C
                    </td>
                    <td className="py-2.5 px-3 text-cyan-400 whitespace-nowrap">
                      {r.humidity.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={isSmokeWarn ? 'text-orange-400 font-bold' : 'text-slate-300'}>
                        {r.smokeAdc} ADC
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {isFlame ? (
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px] animate-pulse">
                          🔥 FLAME
                        </span>
                      ) : (
                        <span className="text-emerald-400 text-[11px]">
                          Secure ({r.flameRaw})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                      <span className="text-emerald-400">{r.rssi} dBm</span>
                      <span className="text-slate-600 mx-1">|</span>
                      <span>{r.snr} dB</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px] max-w-xs truncate">
                      <code className="bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 text-emerald-400">
                        {r.rawPayload}
                      </code>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
