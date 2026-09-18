'use client';

import React from 'react';
import { IncidentAlert, EdgeNode } from '@/lib/types';
import { CheckCircle2, Clock } from 'lucide-react';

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

  const currentTimeStr = new Date().toLocaleTimeString();

  const getNodeSector = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.sector || 'Unknown Location';
  };

  const getNodeGateway = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.gatewayId || 'Unassigned';
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm flex flex-col h-full overflow-hidden text-slate-800">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Incidents
          </h2>
          <span className={`px-2 py-0.2 rounded text-xs font-semibold ${
            activeAlerts.length > 0
              ? 'bg-red-100 text-red-700 border border-red-200'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
          }`}>
            {activeAlerts.length}
          </span>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          Last evaluated: {currentTimeStr}
        </div>
      </div>

      {/* Incident List Body */}
      <div className="flex-1 p-3 overflow-y-auto space-y-3 max-h-[460px]">
        {/* Restrained Operational Empty State */}
        {activeAlerts.length === 0 && acknowledgedAlerts.length === 0 && (
          <div className="py-10 px-4 text-center border border-slate-200 rounded bg-slate-50/50">
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              ACTIVE INCIDENTS: 0
            </div>
            <p className="text-xs text-slate-500 mt-1">
              No active incidents.
            </p>
            <div className="text-[11px] text-slate-400 font-mono mt-2">
              Last evaluated: {currentTimeStr}
            </div>
          </div>
        )}

        {/* Active Incidents Feed */}
        {activeAlerts.map((incident) => {
          const isCritical = incident.severity === 'CRITICAL';
          const sector = getNodeSector(incident.nodeId);
          const gateway = getNodeGateway(incident.nodeId);

          return (
            <div
              key={incident.id}
              className={`p-3 rounded border text-xs ${
                isCritical
                  ? 'bg-red-50/50 border-red-300'
                  : 'bg-amber-50/50 border-amber-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                      isCritical ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'
                    }`}>
                      {isCritical ? 'Active Fire' : 'Warning'}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {incident.title}
                    </span>
                  </div>
                  <button
                    onClick={() => onSelectNode(incident.nodeId)}
                    className="text-xs text-slate-700 hover:text-slate-900 font-medium hover:underline mt-1 text-left block"
                  >
                    {incident.nodeName || incident.nodeId} — {sector}
                  </button>
                  <p className="text-slate-600 mt-1">
                    {incident.message}
                  </p>
                </div>

                <div className="text-[11px] text-slate-500 font-mono whitespace-nowrap text-right">
                  <div>{new Date(incident.triggeredAt).toLocaleTimeString()}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">GW: {gateway}</div>
                </div>
              </div>

              {/* Sensor Reading Snapshot */}
              <div className="grid grid-cols-4 gap-1.5 mt-2.5 pt-2 border-t border-slate-200 text-[11px]">
                <div className="bg-white p-1.5 rounded border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">TEMP</span>
                  <span className="font-semibold text-slate-800">
                    {incident.sensorSnapshot.temperature > 0 ? `${incident.sensorSnapshot.temperature.toFixed(1)} °C` : 'N/A'}
                  </span>
                </div>
                <div className="bg-white p-1.5 rounded border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">HUMIDITY</span>
                  <span className="font-semibold text-slate-800">
                    {incident.sensorSnapshot.humidity > 0 ? `${incident.sensorSnapshot.humidity.toFixed(1)} %` : 'N/A'}
                  </span>
                </div>
                <div className="bg-white p-1.5 rounded border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">SMOKE</span>
                  <span className="font-semibold text-slate-800 font-mono">
                    {incident.sensorSnapshot.smokeAdc} ADC
                  </span>
                </div>
                <div className="bg-white p-1.5 rounded border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">FLAME</span>
                  <span className="font-semibold text-red-600 font-mono">
                    {incident.sensorSnapshot.flameRaw} ADC
                  </span>
                </div>
              </div>

              {/* Operator Actions */}
              <div className="flex items-center justify-end gap-2 mt-2.5 pt-2 border-t border-slate-200/60">
                <button
                  onClick={() => onAcknowledgeAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 transition-colors"
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => onResolveAlert(incident.id)}
                  className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
                >
                  Resolve
                </button>
              </div>
            </div>
          );
        })}

        {/* Acknowledged Incidents */}
        {acknowledgedAlerts.map((incident) => (
          <div
            key={incident.id}
            className="p-2.5 rounded border border-slate-200 bg-slate-50 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold">
                  Acknowledged
                </span>
                <span className="font-medium text-slate-800">{incident.title}</span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {new Date(incident.triggeredAt).toLocaleTimeString()}
              </span>
            </div>
            <div className="flex justify-end mt-2">
              <button
                onClick={() => onResolveAlert(incident.id)}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs border border-slate-300"
              >
                Resolve
              </button>
            </div>
          </div>
        ))}

        {/* Historical Resolved */}
        {resolvedAlerts.length > 0 && (
          <div className="pt-2 border-t border-slate-200">
            <div className="text-[11px] font-medium text-slate-500 mb-1">
              Resolved ({resolvedAlerts.length})
            </div>
            <div className="space-y-1 text-xs text-slate-500">
              {resolvedAlerts.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-0.5">
                  <span className="truncate">{r.title} ({r.nodeId})</span>
                  <span className="text-[11px] font-mono text-slate-400">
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
