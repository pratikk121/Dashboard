'use client';

import React, { useState, useEffect } from 'react';
import { IncidentAlert, EdgeNode } from '@/lib/types';
import { AlertTriangle, ShieldCheck, Check } from 'lucide-react';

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
      <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 select-none shrink-0">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider text-[11px]">
            Zero Active Incidents
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-normal hidden sm:inline">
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
    <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] shrink-0 flex flex-col max-h-[340px] overflow-hidden">
      {/* Incident Rail Header */}
      <div 
        className={`px-3 py-2 border-b flex items-center justify-between text-xs select-none ${
          activeAlerts.length > 0
            ? 'bg-red-50 border-red-200 text-red-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
          <AlertTriangle className={`w-4 h-4 shrink-0 ${activeAlerts.length > 0 ? 'text-red-600' : 'text-amber-600'}`} />
          <span>
            {activeAlerts.length > 0 ? `Active Fire Incidents (${activeAlerts.length})` : `Under Triage (${acknowledgedAlerts.length})`}
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-600 tabular-nums">
          Evaluated: {currentTimeStr}
        </span>
      </div>

      {/* Active Incident Feed */}
      <div className="overflow-y-auto divide-y divide-slate-200">
        {activeAlerts.map((incident) => {
          const isCritical = incident.severity === 'CRITICAL';
          const sector = getNodeSector(incident.nodeId);
          const gateway = getNodeGateway(incident.nodeId);
          const snap = incident.sensorSnapshot;

          return (
            <div
              key={incident.id}
              className={`p-3 text-xs transition-colors ${
                isCritical ? 'bg-red-50/40' : 'bg-amber-50/30'
              }`}
            >
              {/* Header line with badge & elapsed time */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className={`px-1.5 py-0.5 rounded-xs text-[10px] font-bold uppercase tracking-wide text-white ${
                    isCritical ? 'bg-red-600' : 'bg-amber-600'
                  }`}>
                    {isCritical ? 'CRITICAL FIRE' : 'ELEVATED'}
                  </span>
                  <span className="font-bold text-slate-900 text-[12px]">
                    {incident.title}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-600 whitespace-nowrap text-right tabular-nums">
                  <span className="font-bold text-red-700">{formatElapsed(incident.triggeredAt)}</span>
                  <span className="text-slate-500 ml-1">({new Date(incident.triggeredAt).toLocaleTimeString()})</span>
                </div>
              </div>

              {/* Geographic Context & Node Selector */}
              <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-700 flex-wrap">
                <button
                  onClick={() => onSelectNode(incident.nodeId)}
                  className="font-mono font-bold text-slate-900 hover:underline hover:text-sky-700 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-sky-500 rounded-xs"
                  title={`Focus map on sensor node ${incident.nodeId}`}
                  aria-label={`Locate sensor node ${incident.nodeId} on map`}
                >
                  {incident.nodeId}
                </button>
                <span className="text-slate-400">•</span>
                <span className="font-medium text-slate-800">{sector}</span>
                <span className="text-slate-400">•</span>
                <span className="font-mono text-slate-600">GW: {gateway}</span>
              </div>

              {/* Incident Description */}
              <p className="text-[11px] text-slate-700 mt-1.5 leading-relaxed">
                {incident.message}
              </p>

              {/* Telemetry Snapshot at Trigger Event */}
              {snap && (
                <div className="mt-2 grid grid-cols-4 bg-white border border-slate-200 rounded-xs divide-x divide-slate-200 text-center text-[10px] shadow-2xs">
                  <div className="py-1 px-0.5">
                    <span className="text-slate-500 uppercase text-[9px] font-semibold block">TEMP</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {snap.temperature > 0 ? `${snap.temperature.toFixed(1)}°C` : 'N/A'}
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-500 uppercase text-[9px] font-semibold block">HUMIDITY</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {snap.humidity > 0 ? `${snap.humidity.toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-500 uppercase text-[9px] font-semibold block">SMOKE</span>
                    <span className="font-mono font-bold text-red-700 tabular-nums">
                      {snap.smokeAdc} ADC
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-500 uppercase text-[9px] font-semibold block">FLAME</span>
                    <span className={`font-mono font-bold tabular-nums ${snap.flameDetected ? 'text-red-700' : 'text-slate-800'}`}>
                      {snap.flameDetected ? 'FLAME' : `${snap.flameRaw} ADC`}
                    </span>
                  </div>
                </div>
              )}

              {/* Triage Action Controls with Contextual Accessibility */}
              <div className="flex items-center justify-end gap-2 mt-2.5 pt-2 border-t border-slate-200/80">
                <button
                  onClick={() => onAcknowledgeAlert(incident.id)}
                  className="px-2.5 py-1 rounded-xs bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-medium border border-slate-300 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 shadow-2xs"
                  aria-label={`Acknowledge fire incident for node ${incident.nodeId}`}
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => onResolveAlert(incident.id)}
                  className="px-2.5 py-1 rounded-xs bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-500 shadow-2xs"
                  aria-label={`Resolve incident for node ${incident.nodeId}`}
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
            className="p-2.5 bg-slate-50 text-xs flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 truncate">
              <span className="px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[9px] uppercase tracking-wide">
                ACK
              </span>
              <span className="font-medium text-slate-800 truncate text-[11px]">
                {incident.title} ({incident.nodeId})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                {formatElapsed(incident.triggeredAt)}
              </span>
              <button
                onClick={() => onResolveAlert(incident.id)}
                className="px-2 py-0.5 rounded-xs bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-medium border border-slate-300 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-sky-500"
                aria-label={`Resolve acknowledged incident for node ${incident.nodeId}`}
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
