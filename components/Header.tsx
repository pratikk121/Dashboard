'use client';

import React, { useState, useEffect } from 'react';
import { Flame, Volume2, VolumeX, RefreshCw, AlertTriangle, Radio } from 'lucide-react';
import { SystemStats } from '@/lib/types';

export type DashboardTab = 'overview' | 'incidents' | 'devices' | 'telemetry' | 'system';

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

  // Live operational clock (UTC & Local)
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

  // Normalize legacy tab names
  const currentTab = (activeTab === 'operations' ? 'overview' : activeTab === 'hardware' || activeTab === 'schema' ? 'system' : activeTab) as DashboardTab;

  return (
    <header className="bg-white border-b border-slate-200 text-slate-900 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Main Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between py-3 gap-3">
          {/* Left: Organization & Application Identity */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-slate-900 text-amber-400 flex items-center justify-center shrink-0 shadow-xs">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight leading-none">
                  Wildfire Operations Center
                </h1>
                <span className="text-slate-300 font-normal">|</span>
                <span className="text-xs text-slate-500 font-medium">
                  Field Monitoring
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Autonomous LoRa Physical Sensor Network
              </p>
            </div>
          </div>

          {/* Center: Essential Operational Metrics */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs">
            {/* Realtime Stream Status */}
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className={`w-2 h-2 rounded-full inline-block ${
                isRealtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`} />
              <span className="text-slate-500">Stream:</span>
              <span className="font-medium text-slate-800">
                {isRealtimeConnected ? 'Live updates connected' : 'Direct database'}
              </span>
            </div>

            {/* Last Telemetry */}
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className="text-slate-500">Last Telemetry:</span>
              <span className="font-mono font-medium text-slate-800">
                {lastTelemetryAt ? lastTelemetryAt.toLocaleTimeString() : 'None'}
              </span>
            </div>

            {/* Live UTC Clock */}
            {currentTime && (
              <div className="hidden md:flex items-center gap-1.5 text-slate-600">
                <span className="text-slate-500">Clock:</span>
                <span className="font-mono text-slate-700">{currentTime}</span>
              </div>
            )}

            {/* Critical Incident Alert Pill */}
            {hasFire ? (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-50 border border-red-300 text-red-700 font-semibold animate-pulse">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>{criticalCount} Active Fire Alert</span>
              </div>
            ) : activeIncidents > 0 ? (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>{activeIncidents} Warning Incident</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-slate-500">Incidents:</span>
                <span className="font-medium text-emerald-700">0 Active</span>
              </div>
            )}
          </div>

          {/* Right: Sound & Refresh Utilities */}
          <div className="flex items-center gap-1.5 self-end lg:self-center">
            <button
              onClick={toggleMute}
              title={isMuted ? 'Unmute siren' : 'Mute siren'}
              className={`p-1.5 rounded border transition-colors ${
                isMuted
                  ? 'border-slate-300 text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
              aria-label={isMuted ? 'Unmute siren audio' : 'Mute siren audio'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-slate-700" />}
            </button>

            <button
              onClick={handleRefreshClick}
              title="Refresh telemetry and device states"
              className="p-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
              aria-label="Refresh telemetry data"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-slate-900' : 'text-slate-600'}`} />
            </button>
          </div>
        </div>

        {/* Calm Secondary Navigation Bar */}
        <div className="flex items-center justify-between border-t border-slate-100 py-1.5">
          <nav className="flex items-center gap-1 text-xs" aria-label="Main Navigation">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded font-medium transition-colors ${
                currentTab === 'overview'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Overview
            </button>

            <button
              onClick={() => setActiveTab('incidents')}
              className={`px-3 py-1.5 rounded font-medium transition-colors flex items-center gap-1.5 ${
                currentTab === 'incidents'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>Incidents</span>
              {activeIncidents > 0 && (
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                  hasFire ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'
                }`}>
                  {activeIncidents}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('devices')}
              className={`px-3 py-1.5 rounded font-medium transition-colors flex items-center gap-1.5 ${
                currentTab === 'devices'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>Devices</span>
              <span className="text-[10px] text-slate-400 font-mono">({stats.totalNodes})</span>
            </button>

            <button
              onClick={() => setActiveTab('telemetry')}
              className={`px-3 py-1.5 rounded font-medium transition-colors ${
                currentTab === 'telemetry'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Telemetry
            </button>

            <button
              onClick={() => setActiveTab('system')}
              className={`px-3 py-1.5 rounded font-medium transition-colors ${
                currentTab === 'system'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              System & Specs
            </button>
          </nav>

          <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-400">
            <span>Hardware Model: SX1278 Ra-02 (433MHz)</span>
          </div>
        </div>
      </div>
    </header>
  );
}
