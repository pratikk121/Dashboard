'use client';

import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX, RefreshCw } from 'lucide-react';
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
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const toggleMute = () => {
    setIsMuted(!isMuted);
    import('@/lib/audio').then(({ soundManager }) => {
      soundManager.setMuted(!isMuted);
    });
  };

  const hasCritical = (stats?.criticalAlerts || 0) > 0;
  const hasWarning = (stats?.warningAlerts || 0) > 0;

  let statusLabel = 'Operational';
  let statusDot = 'bg-emerald-500';

  if (hasCritical) {
    statusLabel = 'Active Fire Alert';
    statusDot = 'bg-red-500 animate-pulse';
  } else if (hasWarning) {
    statusLabel = 'Warning';
    statusDot = 'bg-amber-500';
  } else if (!isRealtimeConnected) {
    statusLabel = 'Disconnected';
    statusDot = 'bg-slate-400';
  } else if (stats.activeNodes === 0) {
    statusLabel = 'No Recent Telemetry';
    statusDot = 'bg-amber-500';
  }

  const lastTelStr = lastTelemetryAt
    ? lastTelemetryAt.toLocaleTimeString()
    : 'None';

  const totalActiveIncidents = (stats?.criticalAlerts || 0) + (stats?.warningAlerts || 0);

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Brand / Title */}
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-base font-bold tracking-tight text-white leading-none">
              WILDFIRE MONITORING
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Operations Center
            </p>
          </div>
        </div>

        {/* Middle: System Status Metrics */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full inline-block ${statusDot}`} />
            <span className="text-slate-400">System:</span>
            <span className="font-semibold text-white">{statusLabel}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Last telemetry:</span>
            <span className="font-mono font-medium text-white">{lastTelStr}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Active incidents:</span>
            <span className={`font-semibold ${totalActiveIncidents > 0 ? 'text-red-400' : 'text-white'}`}>
              {totalActiveIncidents}
            </span>
          </div>
        </div>

        {/* Right: Navigation & Utility Controls */}
        <div className="flex items-center gap-3">
          <nav className="flex items-center gap-1 bg-slate-800 p-0.5 rounded border border-slate-700 text-xs">
            <button
              onClick={() => setActiveTab('operations')}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                activeTab === 'operations'
                  ? 'bg-slate-950 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Operations
            </button>
            <button
              onClick={() => setActiveTab('devices')}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                activeTab === 'devices'
                  ? 'bg-slate-950 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Devices
            </button>
            <button
              onClick={() => setActiveTab('hardware')}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                activeTab === 'hardware'
                  ? 'bg-slate-950 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Hardware
            </button>
            <button
              onClick={() => setActiveTab('schema')}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                activeTab === 'schema'
                  ? 'bg-slate-950 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Database
            </button>
          </nav>

          <div className="flex items-center gap-1.5 border-l border-slate-800 pl-3">
            <button
              onClick={toggleMute}
              title={isMuted ? 'Unmute siren' : 'Mute siren'}
              className="p-1 rounded text-slate-400 hover:text-white transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onRefresh}
              title="Refresh all data"
              className="p-1 rounded text-slate-400 hover:text-white transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
