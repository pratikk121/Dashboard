'use client';

import React, { useState, useEffect } from 'react';
import { IncidentAlert, EdgeNode } from '@/lib/types';
import { AlertTriangle, ShieldCheck, Check, Clock } from 'lucide-react';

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

  // 1. COLLAPSED NOMINAL STATE WHEN ZERO ACTIVE ALERTS
  if (activeAlerts.length === 0 && acknowledgedAlerts.length === 0) {
    return (
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600 select-none shrink-0">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
            Incidents: 0 Active
          </span>
          <span className="text-slate-400 font-normal hidden sm:inline">
            • All sectors nominal
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-400">
          Evaluated {currentTimeStr}
        </span>
      </div>
    );
  }

  // 2. ACTIVE TRIAGE RAIL
  return (
    <div className="border-b border-slate-200 bg-white shrink-0 flex flex-col max-h-[340px] overflow-hidden">
      {/* Incident Rail Header */}
      <div className={`px-3 py-1.5 border-b flex items-center justify-between text-xs select-none ${
        activeAlerts.length > 0
          ? 'bg-red-50 border-red-200 text-red-900'
          : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}>
        <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
          <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${activeAlerts.length > 0 ? 'text-red-600' : 'text-amber-600'}`} />
          <span>
            {activeAlerts.length > 0 ? `Active Fire Incidents (${activeAlerts.length})` : `Under Triage (${acknowledgedAlerts.length})`}
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-500">
          Last evaluated: {currentTimeStr}
        </span>
      </div>

      {/* Active Incident List */}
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
              {/* Top metadata line */}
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
                <div className="text-[10px] font-mono text-slate-500 whitespace-nowrap text-right">
                  <span className="font-semibold text-red-700">{formatElapsed(incident.triggeredAt)}</span>
                  <span className="text-slate-400 ml-1">({new Date(incident.triggeredAt).toLocaleTimeString()})</span>
                </div>
              </div>

              {/* Location & Node Target */}
              <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-600 flex-wrap">
                <button
                  onClick={() => onSelectNode(incident.nodeId)}
                  className="font-mono font-bold text-slate-900 hover:underline hover:text-blue-700"
                  title="Locate sensor node on map"
                >
                  {incident.nodeId}
                </button>
                <span className="text-slate-400">•</span>
                <span className="font-medium text-slate-700">{sector}</span>
                <span className="text-slate-400">•</span>
                <span className="font-mono text-slate-500">GW: {gateway}</span>
              </div>

              {/* Incident Description */}
              <p className="text-[11px] text-slate-700 mt-1 leading-normal">
                {incident.message}
              </p>

              {/* High-density Telemetry Snapshot Ribbon */}
              {snap && (
                <div className="mt-2 grid grid-cols-4 bg-white border border-slate-200 rounded-xs divide-x divide-slate-200 text-center text-[10px]">
                  <div className="py-1 px-0.5">
                    <span className="text-slate-400 uppercase text-[9px] block">TEMP</span>
                    <span className="font-mono font-bold text-slate-800">
                      {snap.temperature > 0 ? `${snap.temperature.toFixed(1)}°C` : 'N/A'}
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-400 uppercase text-[9px] block">HUMIDITY</span>
                    <span className="font-mono font-bold text-slate-800">
                      {snap.humidity > 0 ? `${snap.humidity.toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-400 uppercase text-[9px] block">SMOKE</span>
                    <span className="font-mono font-bold text-red-700">
                      {snap.smokeAdc} ADC
                    </span>
                  </div>
                  <div className="py-1 px-0.5">
                    <span className="text-slate-400 uppercase text-[9px] block">FLAME</span>
                    <span className={`font-mono font-bold ${snap.flameDetected ? 'text-red-700' : 'text-slate-700'}`}>
                      {snap.flameDetected ? 'FLAME' : `${snap.flameRaw} ADC`}
                    </span>
                  </div>
                </div>
              )}

              {/* Triage Action Controls */}
              <div className="flex items-center justify-end gap-1.5 mt-2.5 pt-2 border-t border-slate-200/80">
                <button
                  onClick={() => onAcknowledgeAlert(incident.id)}
                  className="px-2.5 py-1 rounded-xs bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-300 transition-colors"
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => onResolveAlert(incident.id)}
                  className="px-2.5 py-1 rounded-xs bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors"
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
            <div className="flex items-center gap-1.5 truncate">
              <span className="px-1.5 py-0.2 rounded-xs bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9px] uppercase tracking-wide">
                ACK
              </span>
              <span className="font-medium text-slate-800 truncate text-[11px]">
                {incident.title} ({incident.nodeId})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[10px] text-slate-400">
                {formatElapsed(incident.triggeredAt)}
              </span>
              <button
                onClick={() => onResolveAlert(incident.id)}
                className="px-2 py-0.5 rounded-xs bg-white hover:bg-slate-100 text-slate-700 text-[10px] border border-slate-300"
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
