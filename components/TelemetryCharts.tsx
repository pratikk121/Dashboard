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
    // Limit to latest 50 readings for chart performance & clarity
    const bounded = list.slice(0, 50);
    // Sort chronologically (oldest to newest)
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

  // Search filtered table readings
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
    <div className="space-y-4">
      {/* Chart Filter & Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-md shadow-sm p-3 flex flex-wrap items-center justify-between gap-3 text-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-1">Node Filter:</span>
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded border border-slate-200">
            <button
              onClick={() => setSelectedNodeId('ALL')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                selectedNodeId === 'ALL' || !selectedNodeId
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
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
                    ? 'bg-white text-slate-900 font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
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
            className="p-1.5 rounded bg-white hover:bg-slate-50 text-slate-600 text-xs border border-slate-200 transition-colors"
            title="Refresh database records"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleExportCsv}
            className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportJson}
            className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Grid of Restrained Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Temperature & Humidity */}
        <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Temperature & Humidity
            </h3>
            <span className="text-[11px] text-slate-500">DHT22 Digital</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-500">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="temp" domain={[0, 60]} stroke="#ea580c" tick={{ fontSize: 10, fill: '#ea580c' }} />
                  <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} stroke="#0284c7" tick={{ fontSize: 10, fill: '#0284c7' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '4px', fontSize: '11px', color: '#0f172a' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temperature"
                    stroke="#ea580c"
                    strokeWidth={1.5}
                    dot={false}
                    name="Temp (°C)"
                  />
                  <Line
                    yAxisId="hum"
                    type="monotone"
                    dataKey="humidity"
                    stroke="#0284c7"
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
        <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900">
              MQ-2 Smoke Density (ADC)
            </h3>
            <span className="text-[11px] text-slate-500">Clean ~1380 • Critical &gt;2000</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-500">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[1200, 3000]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '4px', fontSize: '11px', color: '#0f172a' }}
                  />
                  <ReferenceLine y={1600} stroke="#d97706" strokeDasharray="3 3" label={{ value: 'Warning 1600', fill: '#d97706', fontSize: 9, position: 'insideBottomRight' }} />
                  <ReferenceLine y={2200} stroke="#dc2626" strokeDasharray="3 3" label={{ value: 'Critical 2200', fill: '#dc2626', fontSize: 9, position: 'insideTopRight' }} />
                  <Line
                    type="monotone"
                    dataKey="smokeAdc"
                    stroke="#d97706"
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
        <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900">
              IR Photodiode Optical Flame (ADC Raw)
            </h3>
            <span className="text-[11px] text-slate-500">Combustion: &lt; 100 ADC</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-500">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis domain={[0, 260]} stroke="#64748b" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '4px', fontSize: '11px', color: '#0f172a' }}
                  />
                  <ReferenceLine y={100} stroke="#dc2626" strokeDasharray="3 3" label={{ value: 'Combustion (<100)', fill: '#dc2626', fontSize: 9, position: 'insideTopLeft' }} />
                  <Line
                    type="monotone"
                    dataKey="flameRaw"
                    stroke="#dc2626"
                    strokeWidth={1.5}
                    dot={false}
                    name="Flame ADC"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 4: LoRa RF Signal Quality */}
        <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900">
              LoRa 433 MHz RF Signal (RSSI & SNR)
            </h3>
            <span className="text-[11px] text-slate-500">SX1278 Link</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {!hasData ? (
              <div className="text-xs text-slate-500">
                No telemetry available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis yAxisId="rssi" domain={[-120, -30]} stroke="#16a34a" tick={{ fontSize: 10, fill: '#16a34a' }} />
                  <YAxis yAxisId="snr" orientation="right" domain={[-20, 20]} stroke="#0284c7" tick={{ fontSize: 10, fill: '#0284c7' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '4px', fontSize: '11px', color: '#0f172a' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    yAxisId="rssi"
                    type="monotone"
                    dataKey="rssi"
                    stroke="#16a34a"
                    strokeWidth={1.5}
                    dot={false}
                    name="RSSI (dBm)"
                  />
                  <Line
                    yAxisId="snr"
                    type="monotone"
                    dataKey="snr"
                    stroke="#0284c7"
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
      <div className="bg-white border border-slate-200 rounded-md shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Telemetry Ingestion Log ({tableReadings.length} Packets)
            </h3>
            <p className="text-[11px] text-slate-500">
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
              className="w-full bg-slate-50 border border-slate-200 rounded pl-8 pr-3 py-1 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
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
            <tbody className="divide-y divide-slate-100 font-mono">
              {tableReadings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 font-sans">
                    No telemetry records logged.
                  </td>
                </tr>
              ) : (
                tableReadings.slice(0, 30).map((r, idx) => (
                  <tr
                    key={r.id || idx}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap font-sans">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{r.nodeId}</td>
                    <td className="py-2 px-3 text-slate-600">{r.gatewayId}</td>
                    <td className="py-2 px-3 text-slate-700">
                      {r.packetSequence !== undefined ? `#${r.packetSequence}` : '-'}
                    </td>
                    <td className="py-2 px-3 text-slate-800">{r.temperature.toFixed(1)} °C</td>
                    <td className="py-2 px-3 text-slate-800">{r.humidity.toFixed(1)} %</td>
                    <td className="py-2 px-3 text-slate-800">{r.smokeAdc}</td>
                    <td className="py-2 px-3 text-slate-800">{r.flameRaw}</td>
                    <td className="py-2 px-3 text-slate-600">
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
