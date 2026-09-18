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
  Search,
  AlertCircle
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
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filter readings by selected node
  const filteredReadings = useMemo(() => {
    let list = telemetry;
    if (selectedNodeId && selectedNodeId !== 'ALL') {
      list = list.filter((r) => r.nodeId === selectedNodeId);
    }
    // Limit to latest 50 readings for chart performance & readability
    const bounded = list.slice(0, 50);
    // Sort chronologically (oldest to newest) for chart plotting
    return [...bounded].reverse();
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
        sequence: r.packetSequence,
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
        r.rawPayload?.toLowerCase().includes(q) ||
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

  const hasData = chartData.length > 0;

  return (
    <div className="space-y-6">
      {/* Chart Controls & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-slate-300 text-xs font-mono font-bold">
            <Filter className="w-3.5 h-3.5 text-amber-500" />
            <span>NODE FILTER:</span>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded border border-slate-800">
            <button
              id="chart-filter-all"
              onClick={() => setSelectedNodeId('ALL')}
              className={`px-2.5 py-1 rounded text-xs font-mono font-semibold transition-all ${
                selectedNodeId === 'ALL' || !selectedNodeId
                  ? 'bg-amber-600 text-white shadow-sm'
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
                    ? 'bg-amber-600 text-white shadow-sm'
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
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
            title="Refresh database records"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            id="btn-export-csv"
            onClick={handleExportCsv}
            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            id="btn-export-json"
            onClick={handleExportJson}
            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Grid of 4 Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: MQ-2 Smoke Sensor ADC Readings */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Wind className="w-4 h-4 text-orange-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                MQ-2 Particulate & Smoke Concentration (ADC)
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Clean ~1380 ADC</span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-slate-600" />
                <span>No telemetry available for this period.</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[1200, 3000]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <ReferenceLine y={1380} stroke="#10b981" strokeDasharray="3 3" label={{ value: 'Clean Air ~1380', fill: '#10b981', fontSize: 9, position: 'insideBottomRight' }} />
                  <ReferenceLine y={1600} stroke="#f59e0b" strokeDasharray="3 3" label={{ value: 'Warning >1600', fill: '#f59e0b', fontSize: 9, position: 'insideBottomRight' }} />
                  <ReferenceLine y={2200} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Critical >2200', fill: '#ef4444', fontSize: 9, position: 'insideTopRight' }} />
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
            )}
          </div>
        </div>

        {/* Chart 2: Optical IR Photodiode Flame Sensor */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                IR Photodiode Optical Combustion (ADC Raw)
              </h3>
            </div>
            <span className="text-[10px] text-rose-400 font-mono">Combustion: &lt; 100 ADC</span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-slate-600" />
                <span>No telemetry available for this period.</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[0, 260]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <ReferenceLine y={100} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Flame Threshold (<100)', fill: '#ef4444', fontSize: 9, position: 'insideTopLeft' }} />
                  <ReferenceLine y={220} stroke="#10b981" strokeDasharray="3 3" label={{ value: 'Ambient Daylight (220)', fill: '#10b981', fontSize: 9, position: 'insideBottomRight' }} />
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
            )}
          </div>
        </div>

        {/* Chart 3: DHT22 Temperature & Humidity */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                DHT22 Ambient Climate (Temp °C vs Humidity %)
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">GPIO 27</span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-slate-600" />
                <span>No telemetry available for this period.</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="temp" domain={[0, 80]} stroke="#f59e0b" tick={{ fontSize: 10, fill: '#f59e0b' }} />
                  <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} stroke="#06b6d4" tick={{ fontSize: 10, fill: '#06b6d4' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace' }} />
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
            )}
          </div>
        </div>

        {/* Chart 4: SX1278 Ra-02 LoRa RF Link (RSSI & SNR) */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Signal className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                LoRa 433 MHz RF Signal Quality (RSSI & SNR)
              </h3>
            </div>
            <span className="text-[10px] text-emerald-400 font-mono">SX1278 Link</span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-slate-600" />
                <span>No telemetry available for this period.</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="rssi" domain={[-120, -30]} stroke="#10b981" tick={{ fontSize: 10, fill: '#10b981' }} />
                  <YAxis yAxisId="snr" orientation="right" domain={[-20, 20]} stroke="#38bdf8" tick={{ fontSize: 10, fill: '#38bdf8' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace' }} />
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
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={false}
                    name="SNR (dB)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Raw Telemetry Data Log Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
              Authoritative Ingestion Log ({tableReadings.length} Packets)
            </h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search sequence, node, gateway..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded pl-8 pr-3 py-1 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                <th className="py-2 px-3">TIMESTAMP (UTC)</th>
                <th className="py-2 px-3">NODE</th>
                <th className="py-2 px-3">GATEWAY</th>
                <th className="py-2 px-3">SEQ</th>
                <th className="py-2 px-3">TEMP</th>
                <th className="py-2 px-3">HUM</th>
                <th className="py-2 px-3">SMOKE ADC</th>
                <th className="py-2 px-3">FLAME RAW</th>
                <th className="py-2 px-3">SIGNAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {tableReadings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 font-mono">
                    No physical telemetry readings recorded.
                  </td>
                </tr>
              ) : (
                tableReadings.slice(0, 30).map((r, idx) => {
                  const isFlame = r.flameDetected || r.flameRaw < 100;
                  const isSmoke = r.smokeAdc >= 2000;
                  return (
                    <tr
                      key={r.id || idx}
                      className={`hover:bg-slate-800/40 transition-colors ${
                        isFlame ? 'bg-rose-950/20 text-rose-200' : isSmoke ? 'bg-amber-950/20 text-amber-200' : ''
                      }`}
                    >
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {new Date(r.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-200">{r.nodeId}</td>
                      <td className="py-2 px-3 text-slate-400">{r.gatewayId}</td>
                      <td className="py-2 px-3 text-amber-400">
                        {r.packetSequence !== undefined ? `#${r.packetSequence}` : '-'}
                      </td>
                      <td className="py-2 px-3">{r.temperature.toFixed(1)}°C</td>
                      <td className="py-2 px-3">{r.humidity.toFixed(1)}%</td>
                      <td className="py-2 px-3">{r.smokeAdc}</td>
                      <td className="py-2 px-3">
                        <span className={isFlame ? 'text-rose-400 font-bold' : ''}>
                          {r.flameRaw} {isFlame && '🔥'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-400">
                        {r.rssi.toFixed(0)} dBm / {r.snr.toFixed(1)} dB
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
