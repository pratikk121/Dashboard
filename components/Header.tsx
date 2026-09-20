'use client';

import React, { useState, useEffect } from 'react';
import { Flame, Volume2, VolumeX, RefreshCw, AlertTriangle, ShieldCheck } from 'lucide-react';
import { SystemStats } from '@/lib/types';

export type DashboardTab = 'operations' | 'telemetry' | 'system' | 'overview' | 'incidents' | 'devices';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: any) => void;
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
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Live operational UTC clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const utc = now.toISOString().slice(11, 19) + ' UTC';
      setCurrentTime(utc);
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleMute = () => {
    setIsMuted(!isMuted);
    import('@/lib/audio').then(({ soundManager }) => {
      soundManager.setMuted(!isMuted);
    });
  };

  const handleRefreshClick = () => {
    setIsRefreshing(true);
    onRefresh();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const criticalCount = stats?.criticalAlerts || 0;
  const activeIncidents = stats?.activeIncidents || 0;
  const hasFire = criticalCount > 0;

  // Normalize active tab to 3 primary views
  const currentTab: 'operations' | 'telemetry' | 'system' =
    activeTab === 'telemetry' ? 'telemetry' :
    activeTab === 'system' || activeTab === 'devices' || activeTab === 'hardware' || activeTab === 'schema' ? 'system' :
    'operations';

  return (
    <header className="h-11 bg-slate-950 border-b border-slate-800 text-slate-100 flex items-center justify-between px-3 sm:px-4 shrink-0 z-30 select-none text-xs">
      {/* Left: Organization & EOC Station Identity */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="w-6 h-6 rounded bg-slate-800 border border-slate-700 text-amber-400 flex items-center justify-center shrink-0">
          <Flame className="w-3.5 h-3.5" />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold tracking-tight text-white uppercase text-[12px]">
            Wildfire Operations Center
          </span>
          <span className="text-slate-600 font-normal">|</span>
          <span className="hidden sm:inline text-slate-400 text-[11px] font-medium">
            Field Monitoring
          </span>
        </div>
      </div>

      {/* Center: Live Threat Condition & Operational Indicators */}
      <div className="hidden md:flex items-center gap-4 lg:gap-6 text-[11px]">
        {/* Threat Condition */}
        {hasFire ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-950 border border-red-700 text-red-300 font-bold tracking-wide">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>CRITICAL FIRE ALERT ({criticalCount})</span>
          </div>
        ) : activeIncidents > 0 ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700 text-amber-300 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>ELEVATED THREAT ({activeIncidents})</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-slate-300 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400">Threat:</span>
            <span className="text-emerald-400 font-semibold tracking-wide">NOMINAL</span>
          </div>
        )}

        {/* Stream Heartbeat */}
        <div className="flex items-center gap-1.5 text-slate-400">
          <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
            isRealtimeConnected ? 'bg-emerald-400' : 'bg-amber-400'
          }`} />
          <span>Stream:</span>
          <span className="text-slate-200 font-mono font-medium">
            {isRealtimeConnected ? 'Live' : 'Direct DB'}
          </span>
        </div>

        {/* Last Packet Receipt */}
        <div className="flex items-center gap-1.5 text-slate-400">
          <span>Last Update:</span>
          <span className="text-slate-200 font-mono font-medium">
            {lastTelemetryAt ? lastTelemetryAt.toLocaleTimeString() : 'None'}
          </span>
        </div>

        {/* Operational UTC Clock */}
        {currentTime && (
          <div className="hidden xl:flex items-center gap-1.5 text-slate-400">
            <span>Clock:</span>
            <span className="text-slate-200 font-mono tracking-wider font-semibold">{currentTime}</span>
          </div>
        )}
      </div>

      {/* Right: Audio Siren, Refresh & Primary View Switcher */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Siren Mute Toggle */}
        <button
          onClick={toggleMute}
          title={isMuted ? 'Unmute Emergency Siren' : 'Mute Emergency Siren'}
          className={`p-1.5 rounded border transition-colors ${
            isMuted
              ? 'border-slate-800 text-slate-500 hover:text-slate-300 hover:bg-slate-900'
              : 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          aria-label={isMuted ? 'Unmute emergency audio' : 'Mute emergency audio'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        {/* Refresh Trigger */}
        <button
          onClick={handleRefreshClick}
          title="Refresh telemetry stream and device states"
          className="p-1.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          aria-label="Refresh telemetry data"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-white' : 'text-slate-400'}`} />
        </button>

        {/* Three Primary Views Segmented Control */}
        <nav className="flex items-center bg-slate-900 border border-slate-800 rounded p-0.5 gap-0.5 text-[11px]" aria-label="Main Navigation">
          <button
            onClick={() => setActiveTab('operations')}
            className={`px-2.5 py-1 rounded transition-colors font-medium ${
              currentTab === 'operations'
                ? 'bg-slate-700 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            Operations
          </button>

          <button
            onClick={() => setActiveTab('telemetry')}
            className={`px-2.5 py-1 rounded transition-colors font-medium ${
              currentTab === 'telemetry'
                ? 'bg-slate-700 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            Telemetry
          </button>

          <button
            onClick={() => setActiveTab('system')}
            className={`px-2.5 py-1 rounded transition-colors font-medium ${
              currentTab === 'system'
                ? 'bg-slate-700 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            System
          </button>
        </nav>
      </div>
    </header>
  );
}
