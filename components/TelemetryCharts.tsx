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
import { Download, RefreshCw, Search } from 'lucide-react';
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
    const bounded = list.slice(0, 50);
    return [...bounded].reverse();
  }, [telemetry, selectedNodeId]);

  // Formatted chart data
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

  // Filter table data
  const tableReadings = useMemo(() => {
    let list = telemetry;
    if (selectedNodeId && selectedNodeId !== 'ALL') {
      list = list.filter((r) => r.nodeId === selectedNodeId);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.nodeId.toLowerCase().includes(q) ||
          (r.gatewayId && r.gatewayId.toLowerCase().includes(q)) ||
          (r.packetSequence !== undefined && r.packetSequence.toString().includes(q))
      );
    }
    return list;
  }, [telemetry, selectedNodeId, searchQuery]);

  const handleExportCsv = () => {
    window.location.href = '/api/export?format=csv';
  };

  const handleExportJson = () => {
    window.location.href = '/api/export?format=json';
  };

  const hasData = chartData.length > 0;

  return (
    <div className="space-y-4 text-slate-800 dark:text-slate-200">
      {/* Chart Filter & Controls Bar */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-1">Node Filter:</span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-0.5 rounded border border-slate-300 dark:border-slate-800">
            <button
              onClick={() => setSelectedNodeId('ALL')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                selectedNodeId === 'ALL' || !selectedNodeId
                  ? 'bg-sky-600 text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All Nodes
            </button>
            {nodes.map((n) => (
              <button
                key={n.id}
                onClick={() => setSelectedNodeId(n.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  selectedNodeId === n.id
                    ? 'bg-sky-600 text-white font-semibold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {n.id}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs border border-slate-300 dark:border-slate-700 transition-colors"
            title="Refresh database records"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleExportCsv}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportJson}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Grid of Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Temperature & Humidity */}
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Temperature &amp; Humidity
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">DHT22 Digital</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" className="dark:stroke-slate-800" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="temp" domain={[0, 60]} stroke="#f97316" tick={{ fontSize: 10, fill: '#f97316' }} />
                  <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} stroke="#38bdf8" tick={{ fontSize: 10, fill: '#38bdf8' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#64748b' }} />
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temperature"
                    stroke="#f97316"
                    strokeWidth={1.5}
                    dot={false}
                    name="Temp (°C)"
                  />
                  <Line
                    yAxisId="hum"
                    type="monotone"
                    dataKey="humidity"
                    stroke="#38bdf8"
                    strokeWidth={1.5}
                    dot={false}
                    name="Humidity (%)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: MQ-2 Smoke ADC */}
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              MQ-2 Smoke Density (ADC)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">Clean ~1380 • Critical &gt;2200</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" className="dark:stroke-slate-800" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[1200, 3000]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <ReferenceLine y={1600} stroke="#d97706" strokeDasharray="3 3" label={{ value: 'Warning 1600', fill: '#d97706', fontSize: 9, position: 'insideBottomRight' }} />
                  <ReferenceLine y={2200} stroke="#dc2626" strokeDasharray="3 3" label={{ value: 'Critical 2200', fill: '#dc2626', fontSize: 9, position: 'insideTopRight' }} />
                  <Line
                    type="monotone"
                    dataKey="smokeAdc"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    dot={false}
                    name="Smoke ADC"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 3: Optical Flame Raw */}
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              IR Photodiode Optical Flame (ADC Raw)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">Combustion: &lt; 100 ADC</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" className="dark:stroke-slate-800" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[0, 260]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <ReferenceLine y={100} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Flame Threshold (100)', fill: '#ef4444', fontSize: 9, position: 'insideTopRight' }} />
                  <Line
                    type="monotone"
                    dataKey="flameRaw"
                    stroke="#ef4444"
                    strokeWidth={1.5}
                    dot={false}
                    name="Flame ADC"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 4: LoRa RF Signal */}
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              LoRa 433 MHz RF Signal (RSSI &amp; SNR)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">SX1278 Link</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" className="dark:stroke-slate-800" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="rssi" domain={[-120, -30]} stroke="#10b981" tick={{ fontSize: 10, fill: '#10b981' }} />
                  <YAxis yAxisId="snr" orientation="right" domain={[-20, 20]} stroke="#38bdf8" tick={{ fontSize: 10, fill: '#38bdf8' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '4px', fontSize: '11px', color: '#f8fafc' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#64748b' }} />
                  <Line
                    yAxisId="rssi"
                    type="monotone"
                    dataKey="rssi"
                    stroke="#10b981"
                    strokeWidth={1.5}
                    dot={false}
                    name="RSSI (dBm)"
                  />
                  <Line
                    yAxisId="snr"
                    type="monotone"
                    dataKey="snr"
                    stroke="#38bdf8"
                    strokeWidth={1.5}
                    dot={false}
                    name="SNR (dB)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Authoritative Telemetry Ingestion Log Table */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Telemetry Ingestion Log ({tableReadings.length} Packets)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Authoritative records persisted in Supabase PostgreSQL
            </p>
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter sequence, node, gateway..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded pl-8 pr-3 py-1 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-sky-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
                <th className="py-2 px-3 font-semibold">TIMESTAMP</th>
                <th className="py-2 px-3 font-semibold">NODE</th>
                <th className="py-2 px-3 font-semibold">GATEWAY</th>
                <th className="py-2 px-3 font-semibold">SEQ</th>
                <th className="py-2 px-3 font-semibold">TEMP</th>
                <th className="py-2 px-3 font-semibold">HUM</th>
                <th className="py-2 px-3 font-semibold">SMOKE ADC</th>
                <th className="py-2 px-3 font-semibold">FLAME RAW</th>
                <th className="py-2 px-3 font-semibold">SIGNAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-slate-700 dark:text-slate-200">
              {tableReadings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 dark:text-slate-500 font-sans">
                    No telemetry records logged.
                  </td>
                </tr>
              ) : (
                tableReadings.slice(0, 30).map((r, idx) => (
                  <tr
                    key={r.id || idx}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-sans">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-3 font-semibold text-sky-700 dark:text-sky-400">{r.nodeId}</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{r.gatewayId}</td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                      {r.packetSequence !== undefined ? `#${r.packetSequence}` : '-'}
                    </td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.temperature.toFixed(1)} °C</td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.humidity.toFixed(1)} %</td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.smokeAdc}</td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.flameRaw}</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                      {r.rssi.toFixed(0)} dBm / {r.snr.toFixed(1)} dB
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
