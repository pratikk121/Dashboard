'use client';

import React, { useState, useEffect } from 'react';
import { Flame, Volume2, VolumeX, RefreshCw, AlertTriangle, ShieldCheck, Sun, Moon } from 'lucide-react';
import { SystemStats } from '@/lib/types';

export type DashboardTab = 'operations' | 'telemetry' | 'system' | 'overview' | 'incidents' | 'devices';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: any) => void;
  stats: SystemStats;
  isRealtimeConnected: boolean;
  lastTelemetryAt: Date | null;
  onRefresh: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: (theme: 'light' | 'dark') => void;
}

export function Header({
  activeTab,
  setActiveTab,
  stats,
  isRealtimeConnected,
  lastTelemetryAt,
  onRefresh,
  theme: controlledTheme,
  onToggleTheme,
}: HeaderProps) {
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [internalTheme, setInternalTheme] = useState<'light' | 'dark'>('dark');

  const currentTheme = controlledTheme !== undefined ? controlledTheme : internalTheme;

  const handleToggleTheme = (newTheme: 'light' | 'dark') => {
    if (onToggleTheme) {
      onToggleTheme(newTheme);
    } else {
      setInternalTheme(newTheme);
      document.documentElement.setAttribute('data-theme', newTheme);
      document.documentElement.classList.toggle('dark', newTheme === 'dark');
    }
  };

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
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    import('@/lib/audio').then(({ soundManager }) => {
      soundManager.setMuted(nextMuted);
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

  const currentTab: 'operations' | 'telemetry' | 'system' =
    activeTab === 'telemetry' ? 'telemetry' :
    activeTab === 'system' || activeTab === 'devices' || activeTab === 'hardware' || activeTab === 'schema' ? 'system' :
    'operations';

  return (
    <header className="h-11 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 flex items-center justify-between px-3 sm:px-4 shrink-0 z-30 select-none text-xs transition-colors">
      {/* Left: Organization & EOC Station Identity */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <div className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-amber-500 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Flame className="w-3.5 h-3.5" />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold tracking-tight text-slate-900 dark:text-white uppercase text-[12px]">
            Wildfire EOC
          </span>
          <span className="text-slate-300 dark:text-slate-600 font-normal hidden xs:inline">|</span>
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            Operations Center
          </span>
        </div>

        {/* 🚨 Mobile Threat Indicator: Always Visible on Small Viewports */}
        <div className="flex md:hidden items-center ml-1">
          {hasFire ? (
            <div 
              role="alert"
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white font-bold text-[10px] animate-pulse"
              aria-label={`${criticalCount} Critical Fire Incidents Active`}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>FIRE ({criticalCount})</span>
            </div>
          ) : activeIncidents > 0 ? (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-600 text-white font-semibold text-[10px]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>ALERT ({activeIncidents})</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-medium text-[10px]">
              <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>OK</span>
            </div>
          )}
        </div>
      </div>

      {/* Center: Live Threat Condition & Stream Diagnostics (Tablet / Desktop) */}
      <div className="hidden md:flex items-center gap-4 lg:gap-6 text-[11px]">
        {/* Threat Condition Banner */}
        {hasFire ? (
          <div 
            role="alert"
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-red-50 dark:bg-red-950 border border-red-300 dark:border-red-600 text-red-700 dark:text-red-200 font-bold tracking-wide animate-pulse"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
            <span>CRITICAL FIRE ALERT ({criticalCount})</span>
          </div>
        ) : activeIncidents > 0 ? (
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-600 text-amber-700 dark:text-amber-200 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>ELEVATED THREAT ({activeIncidents})</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-slate-500 dark:text-slate-400">Threat:</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold tracking-wide">NOMINAL</span>
          </div>
        )}

        {/* Real-time Stream Heartbeat */}
        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
            isRealtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'
          }`} />
          <span>Stream:</span>
          <span className="text-slate-800 dark:text-slate-200 font-mono font-medium">
            {isRealtimeConnected ? 'Live Realtime' : 'Database Fetch'}
          </span>
        </div>

        {/* Last Packet Receipt */}
        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <span>Packet:</span>
          <span className="text-slate-800 dark:text-slate-200 font-mono font-medium tabular-nums">
            {lastTelemetryAt ? lastTelemetryAt.toLocaleTimeString() : 'Awaiting'}
          </span>
        </div>

        {/* Operational UTC Clock */}
        {currentTime && (
          <div className="hidden xl:flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <span>Clock:</span>
            <span className="text-slate-800 dark:text-slate-200 font-mono tracking-wider font-semibold tabular-nums">
              {currentTime}
            </span>
          </div>
        )}
      </div>

      {/* Right: Theme Toggle, Audio Siren, Refresh & View Switcher */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Day / Night Theme Switcher */}
        <div 
          className="flex items-center bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded p-0.5" 
          role="radiogroup" 
          aria-label="Workstation visual theme"
        >
          <button
            onClick={() => handleToggleTheme('light')}
            className={`p-1 rounded transition-colors ${
              currentTheme === 'light'
                ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-300 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            role="radio"
            aria-checked={currentTheme === 'light'}
            title="Day Mode (Light)"
            aria-label="Switch to Day Mode"
          >
            <Sun className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => handleToggleTheme('dark')}
            className={`p-1 rounded transition-colors ${
              currentTheme === 'dark'
                ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-300 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            role="radio"
            aria-checked={currentTheme === 'dark'}
            title="Night Mode (Dark)"
            aria-label="Switch to Night Mode"
          >
            <Moon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Siren Mute Toggle */}
        <button
          onClick={toggleMute}
          title={isMuted ? 'Unmute Emergency Siren' : 'Mute Emergency Siren'}
          className={`p-1.5 rounded border transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 ${
            isMuted
              ? 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
          aria-label={isMuted ? 'Unmute emergency siren audio' : 'Mute emergency siren audio'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        {/* Manual Refresh Trigger */}
        <button
          onClick={handleRefreshClick}
          title="Force refresh database telemetry and alerts"
          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500"
          aria-label="Refresh telemetry data"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`} />
        </button>

        {/* Primary Views Segmented Control */}
        <nav 
          className="flex items-center bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded p-0.5 gap-0.5 text-[11px]" 
          aria-label="Operations Navigation"
        >
          <button
            onClick={() => setActiveTab('operations')}
            className={`px-2.5 py-1 rounded transition-colors font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 ${
              currentTab === 'operations'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
            }`}
            aria-current={currentTab === 'operations' ? 'page' : undefined}
          >
            Operations
          </button>

          <button
            onClick={() => setActiveTab('telemetry')}
            className={`px-2.5 py-1 rounded transition-colors font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 ${
              currentTab === 'telemetry'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
            }`}
            aria-current={currentTab === 'telemetry' ? 'page' : undefined}
          >
            Telemetry
          </button>

          <button
            onClick={() => setActiveTab('system')}
            className={`px-2.5 py-1 rounded transition-colors font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 ${
              currentTab === 'system'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
            }`}
            aria-current={currentTab === 'system' ? 'page' : undefined}
          >
            System
          </button>
        </nav>
      </div>
    </header>
  );
}
