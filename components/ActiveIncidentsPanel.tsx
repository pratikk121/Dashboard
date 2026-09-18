'use client';

import React from 'react';
import { IncidentAlert, EdgeNode } from '@/lib/types';
import { 
  Flame, 
  AlertTriangle, 
  CheckCircle2, 
  Bell, 
  Clock, 
  Radio, 
  ShieldCheck, 
  MapPin, 
  Thermometer, 
  Droplets, 
  Wind,
  Check
} from 'lucide-react';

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
  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const acknowledgedAlerts = alerts.filter((a) => a.status === 'ACKNOWLEDGED');
  const resolvedAlerts = alerts.filter((a) => a.status === 'RESOLVED').slice(0, 5);

  const getNodeSector = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.sector || 'Forest Sector';
  };

  const getNodeGateway = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.gatewayId || 'GW-DEMO-01';
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg flex flex-col h-full overflow-hidden">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
        <div className="flex items-center gap-2">
          <div className={`w-2.5 h-2.5 rounded-full ${
            activeAlerts.length > 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
          }`} />
          <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200">
            Emergency Incidents & Alarms
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
            activeAlerts.length > 0 
              ? 'bg-rose-950 text-rose-300 border border-rose-800' 
              : 'bg-slate-800 text-slate-400'
          }`}>
            {activeAlerts.length} Active
          </span>
          {acknowledgedAlerts.length > 0 && (
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-950 text-amber-300 border border-amber-800">
              {acknowledgedAlerts.length} Acked
            </span>
          )}
        </div>
      </div>

      {/* Incident List Body */}
      <div className="flex-1 p-3 overflow-y-auto space-y-3 max-h-[460px]">
        {/* State A: Zero Active Incidents */}
        {activeAlerts.length === 0 && acknowledgedAlerts.length === 0 && (
          <div className="py-12 px-4 text-center border border-dashed border-slate-800 rounded-lg bg-slate-950/30">
            <ShieldCheck className="w-8 h-8 text-emerald-500/70 mx-auto mb-2" />
            <div className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
              No Active Wildfire Incidents
            </div>
            <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
              All reporting sensor nodes are within safe operational limits. Continuous LoRa radio telemetry stream active.
            </p>
          </div>
        )}

        {/* State B: Active Unacknowledged Incidents */}
        {activeAlerts.map((incident) => {
          const isCritical = incident.severity === 'CRITICAL';
          const isFlame = incident.type === 'FLAME_DETECTED' || incident.sensorSnapshot.flameDetected;
          const sector = getNodeSector(incident.nodeId);
          const gateway = getNodeGateway(incident.nodeId);

          return (
            <div
              key={incident.id}
              className={`p-3.5 rounded-lg border transition-all ${
                isCritical
                  ? 'bg-rose-950/40 border-rose-700/80 shadow-md shadow-rose-950/40'
                  : 'bg-amber-950/30 border-amber-700/80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className={`p-2 rounded mt-0.5 ${
                    isCritical ? 'bg-rose-900/60 text-rose-300 border border-rose-700' : 'bg-amber-900/60 text-amber-300 border border-amber-700'
                  }`}>
                    {isFlame ? <Flame className="w-4 h-4 text-rose-400" /> : <AlertTriangle className="w-4 h-4 text-amber-400" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                        isCritical ? 'bg-rose-700 text-white' : 'bg-amber-700 text-white'
                      }`}>
                        {isFlame ? 'ACTIVE FIRE' : 'SMOKE ALARM'}
                      </span>
                      <span className="text-xs font-bold font-mono text-slate-100">
                        {incident.title}
                      </span>
                    </div>
                    <button
                      onClick={() => onSelectNode(incident.nodeId)}
                      className="text-xs text-amber-400 hover:underline font-mono font-bold mt-1 block text-left"
                    >
                      {incident.nodeName || incident.nodeId} — {sector}
                    </button>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                      {incident.message}
                    </p>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-400 whitespace-nowrap text-right">
                  <div className="flex items-center gap-1 justify-end">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span>{new Date(incident.triggeredAt).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">GW: {gateway}</div>
                </div>
              </div>

              {/* Sensor Reading Snapshot Grid */}
              <div className="grid grid-cols-4 gap-1.5 mt-3 pt-2.5 border-t border-slate-800/80 text-[10px] font-mono">
                <div className="bg-slate-900/90 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-500 block">TEMP</span>
                  <span className="text-slate-200 font-bold">
                    {incident.sensorSnapshot.temperature > 0 ? `${incident.sensorSnapshot.temperature.toFixed(1)}°C` : 'N/A'}
                  </span>
                </div>
                <div className="bg-slate-900/90 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-500 block">HUMIDITY</span>
                  <span className="text-slate-200 font-bold">
                    {incident.sensorSnapshot.humidity > 0 ? `${incident.sensorSnapshot.humidity.toFixed(1)}%` : 'N/A'}
                  </span>
                </div>
                <div className="bg-slate-900/90 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-500 block">SMOKE ADC</span>
                  <span className={`font-bold ${
                    incident.sensorSnapshot.smokeAdc >= 2000 ? 'text-rose-400' : 'text-amber-400'
                  }`}>
                    {incident.sensorSnapshot.smokeAdc}
                  </span>
                </div>
                <div className="bg-slate-900/90 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-500 block">FLAME RAW</span>
                  <span className={`font-bold ${
                    incident.sensorSnapshot.flameRaw < 100 ? 'text-rose-400' : 'text-slate-200'
                  }`}>
                    {incident.sensorSnapshot.flameRaw} ADC
                  </span>
                </div>
              </div>

              {/* Operator Action Buttons */}
              <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-slate-800/60">
                <button
                  onClick={() => onAcknowledgeAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-amber-700/80 hover:bg-amber-600 text-white text-[11px] font-mono font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Bell className="w-3 h-3" />
                  <span>Acknowledge</span>
                </button>
                <button
                  onClick={() => onResolveAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] font-mono font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Resolve & Clear</span>
                </button>
              </div>
            </div>
          );
        })}

        {/* State C: Acknowledged Incidents */}
        {acknowledgedAlerts.map((incident) => (
          <div
            key={incident.id}
            className="p-3 rounded-lg border border-amber-900/50 bg-amber-950/20 text-xs font-mono"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-amber-800 text-white text-[10px] font-bold">
                  ACKNOWLEDGED
                </span>
                <span className="font-bold text-slate-200">{incident.title}</span>
              </div>
              <span className="text-[10px] text-slate-400">
                {new Date(incident.triggeredAt).toLocaleTimeString()}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Node: {incident.nodeId} • Operator responding
            </p>
            <div className="flex justify-end mt-2">
              <button
                onClick={() => onResolveAlert(incident.id)}
                className="px-2.5 py-1 rounded bg-emerald-800/80 hover:bg-emerald-700 text-white text-[11px] font-mono font-semibold flex items-center gap-1 transition-colors"
              >
                <Check className="w-3 h-3" />
                <span>Mark Resolved</span>
              </button>
            </div>
          </div>
        ))}

        {/* Historical Resolved Incidents Accordion/Footer */}
        {resolvedAlerts.length > 0 && (
          <div className="pt-2 border-t border-slate-800">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
              Recently Resolved ({resolvedAlerts.length})
            </div>
            <div className="space-y-1">
              {resolvedAlerts.map((r) => (
                <div key={r.id} className="text-[11px] font-mono text-slate-500 flex items-center justify-between py-0.5">
                  <span className="truncate">{r.title} ({r.nodeId})</span>
                  <span className="text-[10px] text-slate-600 shrink-0">
                    {new Date(r.triggeredAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
