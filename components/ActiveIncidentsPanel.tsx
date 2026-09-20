'use client';

import React, { useState, useEffect } from 'react';
import { IncidentAlert, EdgeNode } from '@/lib/types';
import { AlertTriangle, ShieldCheck, Check, MapPin } from 'lucide-react';

interface ActiveIncidentsPanelProps {
  alerts: IncidentAlert[];
  nodes: EdgeNode[];
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onSelectNode: (nodeId: string) => void;
}

export function ActiveIncidentsPanel({
  alerts,
  nodes,
  onAcknowledgeAlert,
  onResolveAlert,
  onSelectNode,
}: ActiveIncidentsPanelProps) {
  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');

  useEffect(() => {
    const update = () => {
      setCurrentTimeStr(new Date().toLocaleTimeString());
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const acknowledgedAlerts = alerts.filter((a) => a.status === 'ACKNOWLEDGED');

  const getNodeSector = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.sector || 'Field Sector';
  };

  const getNodeGateway = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.gatewayId || 'GW-DESK-01';
  };

  const formatElapsed = (isoTime: string) => {
    const sec = Math.max(0, Math.floor((Date.now() - new Date(isoTime).getTime()) / 1000));
    if (sec < 60) return `${sec}s ago`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    return `${Math.floor(min / 60)}h ago`;
  };

  // 1. Nominal State Banner when zero active alerts
  if (activeAlerts.length === 0 && acknowledgedAlerts.length === 0) {
    return (
      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 select-none shrink-0">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
            Zero Active Incidents
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-normal hidden sm:inline text-[11px]">
            • All monitored sectors nominal
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
          Checked {currentTimeStr}
        </span>
      </div>
    );
  }

  // 2. Active Incident Triage Rail
  return (
    <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c121e] shrink-0 flex flex-col max-h-[340px] overflow-hidden">
      {/* Incident Rail Header */}
      <div 
        className={`px-3 py-2 border-b flex items-center justify-between text-xs select-none ${
          activeAlerts.length > 0
            ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800/80 text-red-900 dark:text-red-200'
            : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200'
        }`}
      >
        <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[11px]">
          <AlertTriangle className={`w-4 h-4 shrink-0 ${activeAlerts.length > 0 ? 'text-red-600 dark:text-red-400 animate-pulse' : 'text-amber-600 dark:text-amber-400'}`} />
          <span>
            {activeAlerts.length > 0 ? `Active Fire Incidents (${activeAlerts.length})` : `Under Triage (${acknowledgedAlerts.length})`}
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
          Evaluated: {currentTimeStr}
        </span>
      </div>

      {/* Active Incident Feed */}
      <div className="overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
        {activeAlerts.map((incident) => {
          const isCritical = incident.severity === 'CRITICAL';
          const sector = getNodeSector(incident.nodeId);
          const gateway = getNodeGateway(incident.nodeId);
          const snap = incident.sensorSnapshot;

          return (
            <div
              key={incident.id}
              className={`p-3 text-xs transition-colors ${
                isCritical ? 'bg-red-50/70 dark:bg-red-950/30' : 'bg-amber-50/70 dark:bg-amber-950/20'
              }`}
            >
              {/* Header line with badge & elapsed time */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide text-white ${
                    isCritical ? 'bg-red-600' : 'bg-amber-600'
                  }`}>
                    {isCritical ? 'CRITICAL FIRE' : 'ELEVATED'}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white text-[12px]">
                    {incident.title}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap text-right tabular-nums">
                  <span className="font-bold text-red-600 dark:text-red-400">{formatElapsed(incident.triggeredAt)}</span>
                  <span className="text-slate-400 dark:text-slate-500 ml-1">({new Date(incident.triggeredAt).toLocaleTimeString()})</span>
                </div>
              </div>

              {/* Geographic Context & Node Selector */}
              <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 flex-wrap">
                <button
                  onClick={() => onSelectNode(incident.nodeId)}
                  className="font-mono font-bold text-sky-600 dark:text-sky-400 hover:text-sky-500 dark:hover:text-sky-300 hover:underline flex items-center gap-1"
                  title={`Focus map on sensor node ${incident.nodeId}`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{incident.nodeId}</span>
                </button>
                <span className="text-slate-400 dark:text-slate-600">•</span>
                <span className="text-slate-700 dark:text-slate-300">{sector}</span>
                <span className="text-slate-400 dark:text-slate-600">•</span>
                <span className="font-mono text-slate-500 dark:text-slate-400">GW: {gateway}</span>
              </div>

              {/* Incident Description */}
              <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                {incident.message}
              </p>

              {/* Real Telemetry Snapshot at Trigger Event */}
              {snap && (
                <div className="mt-2 grid grid-cols-4 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded divide-x divide-slate-200 dark:divide-slate-800 text-center text-[10px]">
                  <div className="py-1 px-1">
                    <span className="text-slate-500 dark:text-slate-400 uppercase text-[8px] font-semibold block">TEMP</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {snap.temperature > 0 ? `${snap.temperature.toFixed(1)}°C` : '—'}
                    </span>
                  </div>
                  <div className="py-1 px-1">
                    <span className="text-slate-500 dark:text-slate-400 uppercase text-[8px] font-semibold block">HUMIDITY</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {snap.humidity > 0 ? `${snap.humidity.toFixed(1)}%` : '—'}
                    </span>
                  </div>
                  <div className="py-1 px-1">
                    <span className="text-slate-500 dark:text-slate-400 uppercase text-[8px] font-semibold block">SMOKE</span>
                    <span className="font-mono font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {snap.smokeAdc} ADC
                    </span>
                  </div>
                  <div className="py-1 px-1">
                    <span className="text-slate-500 dark:text-slate-400 uppercase text-[8px] font-semibold block">FLAME</span>
                    <span className={`font-mono font-bold tabular-nums ${snap.flameDetected ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {snap.flameDetected ? 'FLAME' : `${snap.flameRaw} ADC`}
                    </span>
                  </div>
                </div>
              )}

              {/* Triage Action Controls */}
              <div className="flex items-center justify-end gap-2 mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => onAcknowledgeAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium border border-slate-300 dark:border-slate-700 transition-colors"
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => onResolveAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors shadow-xs"
                >
                  Resolve Incident
                </button>
              </div>
            </div>
          );
        })}

        {/* Acknowledged Incidents Under Triage */}
        {acknowledgedAlerts.map((incident) => (
          <div
            key={incident.id}
            className="p-2.5 bg-slate-50 dark:bg-slate-900/60 text-xs flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 truncate">
              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-bold text-[9px] uppercase tracking-wide">
                ACK
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate text-[11px]">
                {incident.title} ({incident.nodeId})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {formatElapsed(incident.triggeredAt)}
              </span>
              <button
                onClick={() => onResolveAlert(incident.id)}
                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-medium border border-slate-300 dark:border-slate-700"
              >
                Resolve
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
