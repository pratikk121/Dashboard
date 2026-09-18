'use client';

import React, { useState, useEffect } from 'react';
import { 
  Flame, 
  Radio, 
  Volume2, 
  VolumeX, 
  Server, 
  Cpu, 
  Database, 
  Clock, 
  RefreshCw,
  MapPin,
  CheckCircle,
  AlertTriangle,
  Wifi,
  WifiOff
} from 'lucide-react';
import { SystemStats } from '@/lib/types';

interface HeaderProps {
  activeTab: 'operations' | 'devices' | 'hardware' | 'schema';
  setActiveTab: (tab: 'operations' | 'devices' | 'hardware' | 'schema') => void;
  stats: SystemStats;
  isRealtimeConnected: boolean;
  lastTelemetryAt: Date | null;
  onRefresh: () => void;
}

export function Header({
  activeTab,
  setActiveTab,
  stats,
  isRealtimeConnected,
  lastTelemetryAt,
  onRefresh,
}: HeaderProps) {
  const [clockTime, setClockTime] = useState<string>('');
  const [isMuted, setIsMuted] = useState<boolean>(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setClockTime(now.toISOString().slice(11, 19) + ' UTC');
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleMute = () => {
    setIsMuted(!isMuted);
    // dynamically access soundManager to avoid hydration mismatch
    import('@/lib/audio').then(({ soundManager }) => {
      soundManager.setMuted(!isMuted);
    });
  };

  const hasCriticalIncidents = (stats?.criticalAlerts || 0) > 0;
  const hasWarningIncidents = (stats?.warningAlerts || 0) > 0;

  // Determine Overall Operational State
  let systemStatusText = 'SYSTEM OPERATIONAL';
  let systemStatusColor = 'bg-emerald-500';
  let systemStatusBadge = 'bg-emerald-950 text-emerald-300 border-emerald-800';

  if (hasCriticalIncidents) {
    systemStatusText = 'ACTIVE FIRE ALARM';
    systemStatusColor = 'bg-rose-500 animate-pulse';
    systemStatusBadge = 'bg-rose-950 text-rose-200 border-rose-700 font-black';
  } else if (hasWarningIncidents) {
    systemStatusText = 'ENVIRONMENTAL WARNING';
    systemStatusColor = 'bg-amber-500';
    systemStatusBadge = 'bg-amber-950 text-amber-300 border-amber-800';
  } else if (!isRealtimeConnected) {
    systemStatusText = 'REALTIME DISCONNECTED';
    systemStatusColor = 'bg-slate-500';
    systemStatusBadge = 'bg-slate-800 text-slate-400 border-slate-700';
  } else if (stats.activeNodes === 0) {
    systemStatusText = 'NO RECENT TELEMETRY';
    systemStatusColor = 'bg-amber-500';
    systemStatusBadge = 'bg-amber-950 text-amber-300 border-amber-800';
  }

  const lastTelStr = lastTelemetryAt
    ? lastTelemetryAt.toLocaleTimeString()
    : 'No telemetry';

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-slate-100 sticky top-0 z-50">
      {/* Top EOC Operational Status Bar */}
      <div className="px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 bg-slate-950/80 border-b border-slate-800/80 text-xs font-mono">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full inline-block ${systemStatusColor}`} />
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider border ${systemStatusBadge}`}>
              {systemStatusText}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-slate-400">
            <span>Last Telemetry:</span>
            <span className="font-bold text-slate-200">{lastTelStr}</span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-slate-400">
            <span>Gateways:</span>
            <span className="font-bold text-slate-200">
              {stats.activeGateways} active / {stats.totalGateways} total
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-slate-400">
            <span>Sensor Nodes:</span>
            <span className="font-bold text-slate-200">
              {stats.activeNodes} reporting / {stats.totalNodes} total
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Active Incident Summary */}
          {hasCriticalIncidents ? (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-700 text-white font-bold text-[11px] animate-pulse">
              <Flame className="w-3.5 h-3.5 fill-white" />
              <span>{stats.criticalAlerts} CRITICAL FIRE</span>
            </div>
          ) : (
            <div className="text-slate-400 text-[11px]">
              Active Incidents: <span className="text-slate-200 font-bold">{(stats?.criticalAlerts || 0) + (stats?.warningAlerts || 0)}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-slate-400">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{clockTime || 'LIVE'}</span>
          </div>

          {/* Audio Siren Mute Toggle */}
          <button
            onClick={toggleMute}
            title={isMuted ? 'Unmute Emergency Alarm Siren' : 'Mute Emergency Alarm Siren'}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-500" /> : <Volume2 className="w-3.5 h-3.5 text-amber-400" />}
          </button>

          {/* Manual Refresh */}
          <button
            onClick={onRefresh}
            title="Refresh All Database Records"
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-slate-800 border border-slate-700 flex items-center justify-center">
            <Flame className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white uppercase font-mono">
                Wildfire Emergency Operations
              </h1>
              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-mono">
                LoRa 433 MHz
              </span>
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-2 font-mono">
              <span>Physical Hardware Demonstration</span>
              <span className="text-slate-600">•</span>
              <span className="text-emerald-400 flex items-center gap-1">
                {isRealtimeConnected ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-slate-500" />}
                <span>{isRealtimeConnected ? 'Live Realtime Active' : 'Polling Sync'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <nav className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-md border border-slate-800 font-mono">
          <button
            id="nav-tab-operations"
            onClick={() => setActiveTab('operations')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition-colors ${
              activeTab === 'operations'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Operations Center</span>
          </button>

          <button
            id="nav-tab-devices"
            onClick={() => setActiveTab('devices')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition-colors ${
              activeTab === 'devices'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Device Inventory</span>
          </button>

          <button
            id="nav-tab-hardware"
            onClick={() => setActiveTab('hardware')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition-colors ${
              activeTab === 'hardware'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Hardware Wiring & Pinouts</span>
          </button>

          <button
            id="nav-tab-schema"
            onClick={() => setActiveTab('schema')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition-colors ${
              activeTab === 'schema'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>PostgreSQL Schema</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
