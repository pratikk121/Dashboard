'use client';

import React, { useState, useMemo } from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Search, 
  ShieldAlert, 
  Flame, 
  Check, 
  ArrowRight,
  Filter
} from 'lucide-react';
import { IncidentAlert, EdgeNode, AlertStatus } from '@/lib/types';

interface IncidentsViewProps {
  alerts: IncidentAlert[];
  nodes: EdgeNode[];
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onSelectNode: (nodeId: string) => void;
}

export function IncidentsView({
  alerts,
  nodes,
  onAcknowledgeAlert,
  onResolveAlert,
  onSelectNode,
}: IncidentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | AlertStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const acknowledgedAlerts = alerts.filter((a) => a.status === 'ACKNOWLEDGED');
  const resolvedAlerts = alerts.filter((a) => a.status === 'RESOLVED');
  const criticalCount = alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length;

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (statusFilter !== 'ALL' && alert.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        alert.id.toLowerCase().includes(q) ||
        alert.title.toLowerCase().includes(q) ||
        alert.message.toLowerCase().includes(q) ||
        alert.nodeId.toLowerCase().includes(q) ||
        (alert.nodeName && alert.nodeName.toLowerCase().includes(q)) ||
        (alert.sector && alert.sector.toLowerCase().includes(q))
      );
    });
  }, [alerts, statusFilter, searchQuery]);

  const getNodeSector = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.sector || 'Unknown Location';
  };

  const getNodeGateway = (nodeId: string): string => {
    const node = nodes.find((n) => n.id === nodeId);
    return node?.gatewayId || 'Unassigned';
  };

  return (
    <div className="space-y-4">
      {/* Top Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-xs">
          <div className="text-slate-500 text-xs font-medium">Active Incidents</div>
          <div className="flex items-center justify-between mt-1">
            <span className={`text-2xl font-bold font-mono ${activeAlerts.length > 0 ? 'text-red-700' : 'text-slate-900'}`}>
              {activeAlerts.length}
            </span>
            <AlertTriangle className={`w-5 h-5 ${activeAlerts.length > 0 ? 'text-red-600' : 'text-slate-300'}`} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-xs">
          <div className="text-slate-500 text-xs font-medium">Critical Fire Alerts</div>
          <div className="flex items-center justify-between mt-1">
            <span className={`text-2xl font-bold font-mono ${criticalCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
              {criticalCount}
            </span>
            <Flame className={`w-5 h-5 ${criticalCount > 0 ? 'text-red-600' : 'text-slate-300'}`} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-xs">
          <div className="text-slate-500 text-xs font-medium">Under Triage</div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold font-mono text-amber-700">
              {acknowledgedAlerts.length}
            </span>
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-xs">
          <div className="text-slate-500 text-xs font-medium">Resolved</div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold font-mono text-emerald-700">
              {resolvedAlerts.length}
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded border border-slate-200 text-xs">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded transition-colors font-medium ${
              statusFilter === 'ALL' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({alerts.length})
          </button>
          <button
            onClick={() => setStatusFilter('ACTIVE')}
            className={`px-3 py-1.5 rounded transition-colors font-medium flex items-center gap-1 ${
              statusFilter === 'ACTIVE' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Active</span>
            {activeAlerts.length > 0 && (
              <span className="px-1.5 py-0.2 rounded text-[10px] bg-red-600 text-white font-bold">
                {activeAlerts.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setStatusFilter('ACKNOWLEDGED')}
            className={`px-3 py-1.5 rounded transition-colors font-medium ${
              statusFilter === 'ACKNOWLEDGED' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Acknowledged ({acknowledgedAlerts.length})
          </button>
          <button
            onClick={() => setStatusFilter('RESOLVED')}
            className={`px-3 py-1.5 rounded transition-colors font-medium ${
              statusFilter === 'RESOLVED' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Resolved ({resolvedAlerts.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search incident, node, sector..."
            className="w-full pl-8 pr-3 py-1.5 rounded bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-3">
        {filteredAlerts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-xs text-slate-500 shadow-xs">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            <div className="font-semibold text-slate-800 text-sm">
              No incidents {statusFilter !== 'ALL' ? `in ${statusFilter.toLowerCase()}` : 'recorded'}
            </div>
            <p className="mt-1 text-slate-500 max-w-sm mx-auto">
              Sensor readings across all forest sectors remain within nominal baselines.
            </p>
          </div>
        ) : (
          filteredAlerts.map((incident) => {
            const isCritical = incident.severity === 'CRITICAL';
            const isActive = incident.status === 'ACTIVE';
            const isAck = incident.status === 'ACKNOWLEDGED';
            const isResolved = incident.status === 'RESOLVED';
            const sector = incident.sector || getNodeSector(incident.nodeId);
            const gateway = getNodeGateway(incident.nodeId);

            return (
              <div
                key={incident.id}
                className={`bg-white border rounded-md p-4 shadow-xs transition-colors ${
                  isActive
                    ? isCritical
                      ? 'border-red-300 bg-red-50/20'
                      : 'border-amber-300 bg-amber-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isCritical
                          ? 'bg-red-600 text-white'
                          : incident.severity === 'HIGH'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-700 text-white'
                      }`}>
                        {incident.severity}
                      </span>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                        isActive
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : isAck
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}>
                        {incident.status}
                      </span>

                      <span className="font-mono text-xs text-slate-400">
                        {incident.id}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 pt-1">
                      {incident.title}
                    </h3>

                    <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                      <button
                        onClick={() => onSelectNode(incident.nodeId)}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {incident.nodeName || incident.nodeId}
                      </button>
                      <span>•</span>
                      <span>Sector: <strong>{sector}</strong></span>
                      <span>•</span>
                      <span className="font-mono text-[11px]">GW: {gateway}</span>
                    </div>

                    <p className="text-xs text-slate-700 mt-1 max-w-3xl">
                      {incident.message}
                    </p>
                  </div>

                  <div className="text-right text-xs text-slate-500 shrink-0 font-mono">
                    <div>{new Date(incident.triggeredAt).toLocaleTimeString()}</div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(incident.triggeredAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                {/* Sensor Snapshot Grid */}
                {incident.sensorSnapshot && (
                  <div className="mt-3 p-2.5 rounded bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Temperature</span>
                      <span className="font-semibold text-slate-900 font-mono">
                        {incident.sensorSnapshot.temperature !== undefined ? `${incident.sensorSnapshot.temperature.toFixed(1)} °C` : '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Humidity</span>
                      <span className="font-semibold text-slate-900 font-mono">
                        {incident.sensorSnapshot.humidity !== undefined ? `${incident.sensorSnapshot.humidity.toFixed(1)} %` : '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Smoke ADC</span>
                      <span className="font-semibold text-amber-700 font-mono">
                        {incident.sensorSnapshot.smokeAdc !== undefined ? incident.sensorSnapshot.smokeAdc : '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Optical Flame</span>
                      <span className={`font-semibold font-mono ${incident.sensorSnapshot.flameDetected ? 'text-red-700' : 'text-slate-700'}`}>
                        {incident.sensorSnapshot.flameDetected ? 'Flame Detected' : `Clear (${incident.sensorSnapshot.flameRaw ?? '—'})`}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">LoRa Link</span>
                      <span className="font-medium text-slate-700 font-mono text-[11px]">
                        433 MHz SX1278
                      </span>
                    </div>
                  </div>
                )}

                {/* Operational Action Buttons */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs">
                  <div className="text-[11px] text-slate-500">
                    {incident.acknowledgedAt && (
                      <span>Acknowledged at {new Date(incident.acknowledgedAt).toLocaleTimeString()}</span>
                    )}
                    {incident.resolvedAt && (
                      <span> • Resolved at {new Date(incident.resolvedAt).toLocaleTimeString()}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isActive && (
                      <>
                        <button
                          onClick={() => onAcknowledgeAlert(incident.id)}
                          className="px-3 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 font-medium border border-slate-300 transition-colors shadow-xs"
                        >
                          Acknowledge
                        </button>
                        <button
                          onClick={() => onResolveAlert(incident.id)}
                          className="px-3 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-medium transition-colors shadow-xs"
                        >
                          Resolve Incident
                        </button>
                      </>
                    )}

                    {isAck && (
                      <button
                        onClick={() => onResolveAlert(incident.id)}
                        className="px-3 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-medium transition-colors shadow-xs"
                      >
                        Resolve Incident
                      </button>
                    )}

                    {isResolved && (
                      <div className="flex items-center gap-1 text-emerald-700 font-medium">
                        <Check className="w-4 h-4" />
                        <span>Incident Resolved</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
