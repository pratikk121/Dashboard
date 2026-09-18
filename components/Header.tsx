'use client';

import React, { useState, useEffect } from 'react';
import { 
  Flame, 
  Radio, 
  ShieldAlert, 
  Volume2, 
  VolumeX, 
  Activity, 
  Cpu, 
  Database, 
  Terminal,
  MapPin,
  Clock,
  Server
} from 'lucide-react';
import { SystemStats } from '@/lib/types';
import { soundManager } from '@/lib/audio';

interface HeaderProps {
  activeTab: 'tactical' | 'charts' | 'hardware' | 'bridge' | 'schema' | 'devices';
  setActiveTab: (tab: 'tactical' | 'charts' | 'hardware' | 'bridge' | 'schema' | 'devices') => void;
  stats: SystemStats | null;
  autoIngest: boolean;
  setAutoIngest: (val: boolean) => void;
  onQuickSimulate: () => void;
}

export function Header({
  activeTab,
  setActiveTab,
  stats,
  autoIngest,
  setAutoIngest,
  onQuickSimulate,
}: HeaderProps) {
  const [timeStr, setTimeStr] = useState<string>('');
  const [isMuted, setIsMuted] = useState<boolean>(false);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeStr(now.toISOString().slice(11, 19) + ' UTC');
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundManager.setMuted(next);
  };

  const dangerColor = 
    stats?.fireDangerLevel === 'EXTREME' 
      ? 'bg-rose-600 text-white animate-pulse' 
      : stats?.fireDangerLevel === 'HIGH' 
      ? 'bg-amber-600 text-white' 
      : stats?.fireDangerLevel === 'MODERATE' 
      ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40' 
      : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40';

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-slate-100 sticky top-0 z-50">
      {/* Top Critical Status Bar */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-3 bg-slate-950/70 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-mono text-emerald-400 font-semibold tracking-wider">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            LORA RX GATEWAY: CONNECTED (433.00 MHz)
          </div>
          <span className="text-slate-600 hidden sm:inline">|</span>
          <div className="hidden sm:flex items-center gap-1.5 text-slate-400 font-mono">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{timeStr || 'LIVE'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Fire Danger Level Badge */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 text-[11px] uppercase tracking-wider font-semibold">Danger Index:</span>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono tracking-wide ${dangerColor}`}>
              {stats?.fireDangerLevel || 'MODERATE'}
            </span>
          </div>

          {/* Active alerts count */}
          {stats && stats.criticalAlerts > 0 && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white font-bold font-mono animate-bounce text-[11px]">
              <Flame className="w-3.5 h-3.5 fill-white" />
              {stats.criticalAlerts} CRITICAL
            </div>
          )}

          {/* Audio toggle button */}
          <button
            id="btn-toggle-audio-siren"
            onClick={toggleMute}
            title={isMuted ? 'Unmute Audio Siren' : 'Mute Audio Siren'}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-500" /> : <Volume2 className="w-3.5 h-3.5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Brand identity */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 flex items-center justify-center shadow-lg shadow-orange-900/30 border border-amber-400/30">
            <Flame className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-white uppercase font-mono">
                Wildfire Command Center
              </h1>
              <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[10px] font-mono uppercase tracking-widest font-semibold">
                SX1278 Ra-02
              </span>
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span>Sierra Edge Fleet (1-2 Node Demo)</span>
              <span className="text-slate-600">•</span>
              <span className="text-emerald-400 font-mono">Node 1-2 Deployment</span>
            </p>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <nav className="flex flex-wrap items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
          <button
            id="nav-tab-tactical"
            onClick={() => setActiveTab('tactical')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'tactical'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Operator Map</span>
          </button>

          <button
            id="nav-tab-charts"
            onClick={() => setActiveTab('charts')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'charts'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Live Telemetry</span>
          </button>

          <button
            id="nav-tab-devices"
            onClick={() => setActiveTab('devices')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'devices'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Devices</span>
          </button>

          <button
            id="nav-tab-hardware"
            onClick={() => setActiveTab('hardware')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'hardware'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Hardware & Pinouts</span>
          </button>

          <button
            id="nav-tab-bridge"
            onClick={() => setActiveTab('bridge')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'bridge'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Bridge & Sim</span>
          </button>

          <button
            id="nav-tab-schema"
            onClick={() => setActiveTab('schema')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'schema'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>SQL Schema</span>
          </button>
        </nav>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            id="btn-toggle-auto-stream"
            onClick={() => setAutoIngest(!autoIngest)}
            className={`px-2.5 py-1.5 rounded text-xs font-mono font-semibold border transition-colors flex items-center gap-1.5 ${
              autoIngest 
                ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/50' 
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
            }`}
            title="Toggle simulated continuous LoRa stream from edge nodes"
          >
            <Radio className={`w-3.5 h-3.5 ${autoIngest ? 'animate-spin text-emerald-400' : ''}`} />
            <span>{autoIngest ? 'AUTO RX (2s)' : 'PAUSED'}</span>
          </button>

          <button
            id="btn-quick-packet"
            onClick={onQuickSimulate}
            className="px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-600/90 hover:bg-amber-500 text-white shadow transition-colors flex items-center gap-1"
          >
            <span>+ Packet</span>
          </button>
        </div>
      </div>
    </header>
  );
}
