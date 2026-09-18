'use client';

import React, { useState } from 'react';
import { 
  Terminal, 
  Send, 
  Check, 
  Play, 
  RefreshCw, 
  Flame, 
  Wind, 
  Sun, 
  ShieldAlert, 
  FileCode, 
  Radio, 
  Copy,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { PYTHON_BRIDGE_SCRIPT, RECEIVER_GATEWAY_INO } from '@/lib/hardware_firmware';
import { TelemetryReading } from '@/lib/types';

interface BridgeSimulatorProps {
  onTelemetryIngested: (reading: TelemetryReading) => void;
  onRefreshAll: () => void;
}

export function BridgeSimulator({ onTelemetryIngested, onRefreshAll }: BridgeSimulatorProps) {
  const [rawPacketInput, setRawPacketInput] = useState<string>('1,28.4,45.2,1390,0');
  const [nodeIdInput, setNodeIdInput] = useState<number>(1);
  const [tempInput, setTempInput] = useState<number>(28.4);
  const [humInput, setHumInput] = useState<number>(45.2);
  const [smokeInput, setSmokeInput] = useState<number>(1390);
  const [flameRawInput, setFlameRawInput] = useState<number>(220);
  const [flameDetectedInput, setFlameDetectedInput] = useState<boolean>(false);
  const [rssiInput, setRssiInput] = useState<number>(-75);
  const [snrInput, setSnrInput] = useState<number>(8.5);

  const [inputMode, setInputMode] = useState<'raw' | 'builder'>('raw');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastResponse, setLastResponse] = useState<any>(null);
  const [copiedBridge, setCopiedBridge] = useState<boolean>(false);
  const [copiedGateway, setCopiedGateway] = useState<boolean>(false);
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);

  // Sync builder values into raw string
  const handleUpdateBuilder = (key: string, val: any) => {
    let n = nodeIdInput;
    let t = tempInput;
    let h = humInput;
    let s = smokeInput;
    let f = flameDetectedInput;

    if (key === 'nodeId') { n = val; setNodeIdInput(val); }
    if (key === 'temp') { t = val; setTempInput(val); }
    if (key === 'hum') { h = val; setHumInput(val); }
    if (key === 'smoke') { s = val; setSmokeInput(val); }
    if (key === 'flameRaw') {
      setFlameRawInput(val);
      f = val < 100;
      setFlameDetectedInput(f);
    }
    if (key === 'flameDetected') {
      f = val;
      setFlameDetectedInput(val);
      if (val) setFlameRawInput(42);
      else setFlameRawInput(220);
    }

    setRawPacketInput(`${n},${t.toFixed(1)},${h.toFixed(1)},${s},${f ? 1 : 0}`);
  };

  const handleSendPacket = async () => {
    setIsSubmitting(true);
    setLastResponse(null);
    try {
      let body: any = {};
      if (inputMode === 'raw') {
        body = { rawPayload: rawPacketInput.trim() };
      } else {
        body = {
          nodeId: nodeIdInput,
          temperature: tempInput,
          humidity: humInput,
          smokeAdc: smokeInput,
          flameDetected: flameDetectedInput || flameRawInput < 100,
          flameRaw: flameRawInput,
          rssi: rssiInput,
          snr: snrInput,
          gatewayId: 'GW-DESK-01',
          rawPayload: rawPacketInput,
        };
      }

      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      setLastResponse(data);
      if (data.reading) {
        onTelemetryIngested(data.reading);
      }
      onRefreshAll();
    } catch (err: any) {
      setLastResponse({ error: err.message || 'Failed to dispatch packet' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleScenario = async (scenario: string, nodeId: number = 1) => {
    setIsSubmitting(true);
    setLastResponse(null);
    try {
      let body: any = {
        nodeId,
        gatewayId: 'GW-DESK-01',
      };

      if (scenario === 'fire_detected') {
        body = {
          ...body,
          temperature: 56.4,
          humidity: 19.5,
          smokeAdc: 2380,
          flameDetected: true,
          flameRaw: 45,
          rssi: -72,
          snr: 9.0,
          rawPayload: `${nodeId},56.4,19.5,2380,1`,
        };
      } else if (scenario === 'smoke_spike') {
        body = {
          ...body,
          temperature: 36.8,
          humidity: 32.0,
          smokeAdc: 2150,
          flameDetected: false,
          flameRaw: 215,
          rssi: -76,
          snr: 8.2,
          rawPayload: `${nodeId},36.8,32.0,2150,0`,
        };
      } else if (scenario === 'normal_reading') {
        body = {
          ...body,
          temperature: 23.5,
          humidity: 45.0,
          smokeAdc: 1380,
          flameDetected: false,
          flameRaw: 222,
          rssi: -74,
          snr: 8.8,
          rawPayload: `${nodeId},23.5,45.0,1380,0`,
        };
      } else {
        body = {
          ...body,
          temperature: 24.0,
          humidity: 44.0,
          smokeAdc: 1385,
          flameDetected: false,
          flameRaw: 220,
          rssi: -75,
          snr: 8.5,
          rawPayload: `${nodeId},24.0,44.0,1385,0`,
        };
      }

      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setLastResponse(data);
      if (data.reading) {
        onTelemetryIngested(data.reading);
      }
      onRefreshAll();
    } catch (err: any) {
      setLastResponse({ error: err.message || 'Dispatch failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyText = (text: string, setCopied: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const sampleCurl = `curl -X POST https://your-command-center.vercel.app/api/telemetry \\
  -H "Content-Type: application/json" \\
  -d '{"rawPayload": "1,28.4,45.2,1390,0"}'`;

  return (
    <div className="space-y-6">
      {/* Test Bench Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">
                Hardware Ingestion Bridge & Telemetry Test Bench
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Simulate or verify incoming serial packets from the Python local bridge script (bridge.py) hitting <code className="text-amber-400 font-mono">POST /api/telemetry</code>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleScenario('reset_fleet')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 border border-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Fleet Status</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col: Interactive Packet Injector (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Live Edge Packet Injector
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono">
                <button
                  id="tab-input-raw"
                  onClick={() => setInputMode('raw')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    inputMode === 'raw' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Raw LoRa String
                </button>
                <button
                  id="tab-input-builder"
                  onClick={() => setInputMode('builder')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    inputMode === 'builder' ? 'bg-amber-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Parameter Builder
                </button>
              </div>
            </div>

            {inputMode === 'raw' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">
                    LoRa String Format: <code className="text-emerald-400">NODE_ID,temp,hum,smokeADC,flameDetected</code>
                  </label>
                  <input
                    type="text"
                    value={rawPacketInput}
                    onChange={(e) => setRawPacketInput(e.target.value)}
                    placeholder="e.g. 1,28.4,45.2,1390,0"
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-emerald-400 font-mono text-sm focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mt-1">
                    <span>Example: 1,58.2,19.5,2250,1 (Active Fire Alert)</span>
                    <span>1,24.0,42.0,1380,0 (Normal Ambient)</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 font-mono text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-slate-400 text-[11px]">Node ID</label>
                    <select
                      value={nodeIdInput}
                      onChange={(e) => handleUpdateBuilder('nodeId', parseInt(e.target.value, 10))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    >
                      <option value={1}>Node 1 (Ridge)</option>
                      <option value={2}>Node 2 (Pine)</option>
                      <option value={3}>Node 3 (Summit)</option>
                      <option value={4}>Node 4 (Echo)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={tempInput}
                      onChange={(e) => handleUpdateBuilder('temp', parseFloat(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">Humidity (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={humInput}
                      onChange={(e) => handleUpdateBuilder('hum', parseFloat(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">MQ-2 Smoke ADC</label>
                    <input
                      type="number"
                      value={smokeInput}
                      onChange={(e) => handleUpdateBuilder('smoke', parseInt(e.target.value, 10))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-slate-400 text-[11px]">IR Flame Raw</label>
                    <input
                      type="number"
                      value={flameRawInput}
                      onChange={(e) => handleUpdateBuilder('flameRaw', parseInt(e.target.value, 10))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">Flame Boolean</label>
                    <select
                      value={flameDetectedInput ? '1' : '0'}
                      onChange={(e) => handleUpdateBuilder('flameDetected', e.target.value === '1')}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    >
                      <option value="0">0 (No Flame)</option>
                      <option value="1">1 (Flame!)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">RSSI (dBm)</label>
                    <input
                      type="number"
                      value={rssiInput}
                      onChange={(e) => setRssiInput(parseInt(e.target.value, 10))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 text-[11px]">SNR (dB)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={snrInput}
                      onChange={(e) => setSnrInput(parseFloat(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between">
              <button
                id="btn-post-telemetry-packet"
                onClick={handleSendPacket}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs font-mono shadow flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{isSubmitting ? 'DISPATCHING...' : 'DISPATCH PACKET TO /API/TELEMETRY'}</span>
              </button>

              <span className="text-[11px] font-mono text-slate-400">Gateway: GW-DESK-01</span>
            </div>

            {/* Ingestion Response View */}
            {lastResponse && (
              <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Cloud Ingestion Response:</span>
                  {lastResponse.error ? (
                    <span className="text-rose-400 font-bold flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> ERROR
                    </span>
                  ) : (
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> HTTP 200 SUCCESS
                    </span>
                  )}
                </div>
                <pre className="text-emerald-400 overflow-x-auto text-[11px] max-h-36">
                  {JSON.stringify(lastResponse, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Quick Scenario Triggers */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
              Hardware Scenario Presets (1-Click Verification)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                id="btn-scenario-fire"
                onClick={() => handleScenario('fire_detected', 1)}
                className="p-3 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/50 text-left transition-colors group"
              >
                <div className="flex items-center gap-2 text-rose-400 font-mono font-bold text-xs">
                  <Flame className="w-4 h-4 fill-rose-500" />
                  <span>Optical Flame Ignition</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Node 1: Flame Raw 48 (&lt; 100), Smoke 2380 ADC, Temp 56.4°C. Triggers immediate CRITICAL alert.
                </p>
              </button>

              <button
                id="btn-scenario-smoke"
                onClick={() => handleScenario('smoke_spike', 2)}
                className="p-3 rounded-lg bg-amber-950/40 hover:bg-amber-900/50 border border-amber-500/50 text-left transition-colors group"
              >
                <div className="flex items-center gap-2 text-amber-400 font-mono font-bold text-xs">
                  <Wind className="w-4 h-4" />
                  <span>Smoke Spike (Dry Brush)</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Node 2: Smoke 1940 ADC (&gt; 1600), Flame 212 (Safe), Temp 36.8°C. Triggers HIGH warning.
                </p>
              </button>

              <button
                id="btn-scenario-ambient"
                onClick={() => handleScenario('normal_reading', 3)}
                className="p-3 rounded-lg bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/40 text-left transition-colors group"
              >
                <div className="flex items-center gap-2 text-emerald-400 font-mono font-bold text-xs">
                  <Sun className="w-4 h-4" />
                  <span>Clean Forest Air Baseline</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Node 3: Smoke ~1380 ADC, Flame ~222, Temp 23.5°C, Hum 45%. Normal status.
                </p>
              </button>

              <button
                id="btn-scenario-reset"
                onClick={() => handleScenario('reset_fleet')}
                className="p-3 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-left transition-colors group"
              >
                <div className="flex items-center gap-2 text-slate-300 font-mono font-bold text-xs">
                  <RefreshCw className="w-4 h-4 text-cyan-400" />
                  <span>Clear Incidents & Reset</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Resolves active alarms and restores all fleet nodes to ONLINE.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Right Col: Python Bridge Script & Gateway Firmware Code Hub (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Python Bridge File Viewer */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Python Local Bridge Script (bridge.py)
                </h3>
              </div>
              <button
                id="btn-copy-bridge"
                onClick={() => copyText(PYTHON_BRIDGE_SCRIPT, setCopiedBridge)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1 border border-slate-700"
              >
                {copiedBridge ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedBridge ? 'COPIED!' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mb-2 font-mono">
              Runs on the monitoring desk PC. Reads USB serial (115200 baud) and dispatches HTTP POST requests to <code className="text-amber-400 font-semibold">/api/telemetry</code>.
            </p>
            <pre className="p-3 bg-slate-950 rounded-lg text-emerald-400 font-mono text-xs overflow-x-auto max-h-56 border border-slate-800">
              <code>{PYTHON_BRIDGE_SCRIPT}</code>
            </pre>
          </div>

          {/* Base Station ESP32 Gateway Firmware */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Base Station Gateway ESP32 Receiver (.ino)
                </h3>
              </div>
              <button
                id="btn-copy-gateway"
                onClick={() => copyText(RECEIVER_GATEWAY_INO, setCopiedGateway)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1 border border-slate-700"
              >
                {copiedGateway ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedGateway ? 'COPIED!' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mb-2 font-mono">
              USB-connected ESP32 receiver firmware. Captures 433 MHz SX1278 LoRa packets and outputs formatted JSON to serial.
            </p>
            <pre className="p-3 bg-slate-950 rounded-lg text-cyan-400 font-mono text-xs overflow-x-auto max-h-56 border border-slate-800">
              <code>{RECEIVER_GATEWAY_INO}</code>
            </pre>
          </div>

          {/* Direct cURL Command */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                Direct cURL Ingestion Test
              </span>
              <button
                onClick={() => copyText(sampleCurl, setCopiedCurl)}
                className="text-amber-400 hover:text-amber-300 text-xs font-mono flex items-center gap-1"
              >
                {copiedCurl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCurl ? 'Copied' : 'Copy cURL'}</span>
              </button>
            </div>
            <pre className="p-2.5 bg-slate-950 rounded text-slate-300 font-mono text-[11px] overflow-x-auto border border-slate-800">
              <code>{sampleCurl}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
