'use client';

import React, { useEffect, useRef, useState } from 'react';
import { EdgeNode, GatewayWithNodes, IncidentAlert, TelemetryReading } from '@/lib/types';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Crosshair, AlertTriangle, Radio, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';

interface OperatorMapProps {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

export function OperatorMap({
  nodes,
  gateways,
  telemetry,
  alerts,
  selectedNodeId,
  onSelectNode,
}: OperatorMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersGroupRef = useRef<any>(null);
  const [isMapReady, setIsMapReady] = useState<boolean>(false);

  // 1. Initialize Leaflet Map on Mount
  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;
    let isCancelled = false;

    async function initMap() {
      const L = (await import('leaflet')).default;
      if (isCancelled || !mapContainerRef.current) return;

      // Prevent re-initialization on hot-reload
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      // Default center: Sierra National Forest (lat: 37.75, lng: -119.53)
      const map = L.map(mapContainerRef.current, {
        center: [37.75, -119.53],
        zoom: 13,
        zoomControl: false,
        attributionControl: false,
      });

      // CartoDB Voyager / Positron GIS tiles (clean, high readability, professional EOC look)
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
      }).addTo(map);

      // Attribution
      L.control.attribution({ position: 'bottomright', prefix: false })
        .addAttribution('&copy; <a href="https://carto.com/" target="_blank" rel="noreferrer">CARTO</a> | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>')
        .addTo(map);

      const markersGroup = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      markersGroupRef.current = markersGroup;

      setIsMapReady(true);
    }

    initMap();

    return () => {
      isCancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 2. Render and update markers whenever nodes, gateways, alerts, or telemetry change
  useEffect(() => {
    if (!isMapReady || !mapInstanceRef.current || !markersGroupRef.current) return;

    let isCancelled = false;
    async function updateMarkers() {
      const L = (await import('leaflet')).default;
      if (isCancelled || !markersGroupRef.current || !mapInstanceRef.current) return;

      const getNodeHealth = (node: EdgeNode): DeviceHealthState => {
        if (node.status === 'CRITICAL') return 'ACTIVE';
        if (!node.lastTelemetryAt) return 'OFFLINE';
        const elapsedSec = (Date.now() - new Date(node.lastTelemetryAt).getTime()) / 1000;
        if (elapsedSec <= STALENESS_THRESHOLDS.ACTIVE_SECONDS) return 'ACTIVE';
        if (elapsedSec <= STALENESS_THRESHOLDS.STALE_SECONDS) return 'STALE';
        return 'OFFLINE';
      };

      const getLatestReading = (nodeId: string): TelemetryReading | undefined => {
        return telemetry.find((t) => t.nodeId === nodeId);
      };

      const group = markersGroupRef.current;
      group.clearLayers();

      const allCoordinates: [number, number][] = [];

      // A. Gateways
      gateways.forEach((gw) => {
        const lat = Number(gw.latitude) || 37.748;
        const lng = Number(gw.longitude) || -119.535;
        allCoordinates.push([lat, lng]);

        const isOnline = gw.status === 'ONLINE';
        const gwIcon = L.divIcon({
          className: 'custom-gw-marker',
          html: `
            <div style="
              width: 32px;
              height: 32px;
              background: #0f172a;
              border: 2px solid ${isOnline ? '#059669' : '#64748b'};
              border-radius: 6px;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.5);
              color: ${isOnline ? '#34d399' : '#94a3b8'};
              font-size: 14px;
              font-family: monospace;
              font-weight: bold;
            ">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
                <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
                <circle cx="12" cy="12" r="2"/>
                <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
                <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>
              </svg>
            </div>
            <div style="
              position: absolute;
              top: 34px;
              left: 50%;
              transform: translateX(-50%);
              background: #0f172a;
              color: #f8fafc;
              border: 1px solid #334155;
              border-radius: 4px;
              font-size: 10px;
              font-family: monospace;
              font-weight: bold;
              padding: 1px 4px;
              white-space: nowrap;
            ">
              ${gw.gateway_id}
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          popupAnchor: [0, -20],
        });

        const marker = L.marker([lat, lng], { icon: gwIcon });
        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 12px; color: #0f172a; min-width: 200px;">
            <div style="font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px;">
              GATEWAY: ${gw.gateway_id}
            </div>
            <div><strong>Name:</strong> ${gw.name}</div>
            <div><strong>Location:</strong> ${gw.location || 'Command Base'}</div>
            <div><strong>Status:</strong> <span style="color: ${isOnline ? '#059669' : '#dc2626'}; font-weight: bold;">${gw.status}</span></div>
            <div><strong>Heartbeat:</strong> ${gw.last_heartbeat ? new Date(gw.last_heartbeat).toLocaleTimeString() : 'N/A'}</div>
            <div><strong>Coordinates:</strong> ${lat.toFixed(4)}, ${lng.toFixed(4)}</div>
          </div>
        `);
        marker.addTo(group);
      });

      // B. Sensor Nodes
      nodes.forEach((node) => {
        const lat = Number(node.latitude) || 37.751;
        const lng = Number(node.longitude) || -119.532;
        allCoordinates.push([lat, lng]);

        const health = getNodeHealth(node);
        const isCritical = node.status === 'CRITICAL';
        const isWarning = node.status === 'WARNING';
        const isSelected = node.id === selectedNodeId;
        const latest = getLatestReading(node.id);

        let bgColor = '#10b981'; // Normal / Online
        let borderColor = '#059669';
        let statusLabel = 'NORMAL';

        if (isCritical) {
          bgColor = '#dc2626'; // Red Active Fire
          borderColor = '#991b1b';
          statusLabel = 'ACTIVE FIRE';
        } else if (isWarning) {
          bgColor = '#d97706'; // Amber Warning
          borderColor = '#b45309';
          statusLabel = 'WARNING';
        } else if (health === 'STALE') {
          bgColor = '#f59e0b';
          borderColor = '#d97706';
          statusLabel = 'STALE';
        } else if (health === 'OFFLINE') {
          bgColor = '#475569';
          borderColor = '#334155';
          statusLabel = 'OFFLINE';
        }

        const nodeShortId = node.id.replace('NODE-DEMO-', 'N');
        const nodeIcon = L.divIcon({
          className: 'custom-node-marker',
          html: `
            <div style="
              width: ${isSelected ? '36px' : '30px'};
              height: ${isSelected ? '36px' : '30px'};
              background: ${bgColor};
              border: 3px solid ${isSelected ? '#facc15' : borderColor};
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 4px 8px rgba(0,0,0,0.4);
              color: #ffffff;
              font-size: 11px;
              font-family: monospace;
              font-weight: 900;
              cursor: pointer;
              transition: all 0.2s ease;
            ">
              ${isCritical ? '🔥' : nodeShortId}
            </div>
            <div style="
              position: absolute;
              top: ${isSelected ? '38px' : '32px'};
              left: 50%;
              transform: translateX(-50%);
              background: #0f172a;
              color: ${isCritical ? '#fca5a5' : '#f8fafc'};
              border: 1px solid ${isSelected ? '#facc15' : '#334155'};
              border-radius: 4px;
              font-size: 9px;
              font-family: monospace;
              font-weight: bold;
              padding: 1px 4px;
              white-space: nowrap;
            ">
              ${node.name}
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          popupAnchor: [0, -20],
        });

        const marker = L.marker([lat, lng], { icon: nodeIcon });

        // Popup operational data
        const tempStr = latest ? `${latest.temperature.toFixed(1)}°C` : 'N/A';
        const humStr = latest ? `${latest.humidity.toFixed(1)}%` : 'N/A';
        const smokeStr = latest ? `${latest.smokeAdc} ADC` : 'N/A';
        const flameStr = latest ? (latest.flameDetected ? '🔥 CONFIRMED' : `CLEAR (${latest.flameRaw} ADC)`) : 'N/A';
        const rssiStr = latest ? `${latest.rssi.toFixed(1)} dBm` : 'N/A';
        const snrStr = latest ? `${latest.snr.toFixed(1)} dB` : 'N/A';
        const seqStr = latest?.packetSequence !== undefined ? `#${latest.packetSequence}` : 'N/A';
        const lastRecv = latest ? new Date(latest.timestamp).toLocaleTimeString() : (node.lastTelemetryAt ? new Date(node.lastTelemetryAt).toLocaleTimeString() : 'Never');

        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 12px; color: #0f172a; min-width: 240px; line-height: 1.5;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${borderColor}; padding-bottom: 4px; margin-bottom: 6px;">
              <span style="font-weight: bold; font-size: 13px;">${node.id}</span>
              <span style="background: ${bgColor}; color: #fff; padding: 1px 6px; border-radius: 3px; font-size: 10px; font-weight: bold;">
                ${statusLabel}
              </span>
            </div>
            <div><strong>Name:</strong> ${node.name}</div>
            <div><strong>Sector:</strong> ${node.sector} (${node.elevationMeters}m)</div>
            <div><strong>Gateway:</strong> ${node.gatewayId || 'Unassigned'}</div>
            <hr style="margin: 6px 0; border: 0; border-top: 1px solid #e2e8f0;" />
            <div><strong>Temperature:</strong> ${tempStr}</div>
            <div><strong>Humidity:</strong> ${humStr}</div>
            <div><strong>Smoke Density:</strong> ${smokeStr}</div>
            <div><strong>Optical Flame:</strong> <span style="font-weight: bold; color: ${latest?.flameDetected ? '#dc2626' : '#059669'};">${flameStr}</span></div>
            <div><strong>LoRa Signal:</strong> ${rssiStr} / ${snrStr}</div>
            <div><strong>Packet Sequence:</strong> ${seqStr}</div>
            <div><strong>Last Telemetry:</strong> ${lastRecv}</div>
          </div>
        `);

        marker.on('click', () => {
          onSelectNode(node.id);
        });

        marker.addTo(group);
      });

      // C. Active Incident Perimeter Rings
      const activeIncidents = alerts.filter((a) => a.status === 'ACTIVE');
      activeIncidents.forEach((inc) => {
        const incNode = nodes.find((n) => n.id === inc.nodeId);
        if (incNode && incNode.latitude && incNode.longitude) {
          const lat = Number(incNode.latitude);
          const lng = Number(incNode.longitude);

          L.circle([lat, lng], {
            color: '#dc2626',
            fillColor: '#ef4444',
            fillOpacity: 0.18,
            radius: 350,
            weight: 2,
            dashArray: '4, 4',
          }).addTo(group);
        }
      });

      // Fit bounds if coordinates exist and first render
      if (allCoordinates.length > 0 && mapInstanceRef.current) {
        const bounds = L.latLngBounds(allCoordinates);
        mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
      }
    }

    updateMarkers();

    return () => {
      isCancelled = true;
    };
  }, [isMapReady, nodes, gateways, alerts, telemetry, selectedNodeId, onSelectNode]);

  // Center on fleet bounds
  const handleCenterFleet = async () => {
    if (!mapInstanceRef.current) return;
    const L = (await import('leaflet')).default;
    const coords: [number, number][] = [];
    nodes.forEach((n) => coords.push([Number(n.latitude) || 37.751, Number(n.longitude) || -119.532]));
    gateways.forEach((g) => coords.push([Number(g.latitude) || 37.748, Number(g.longitude) || -119.535]));
    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  };

  // Center on active fire incident
  const handleFocusFire = async () => {
    if (!mapInstanceRef.current) return;
    const activeFire = alerts.find((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL');
    if (!activeFire) return;
    const node = nodes.find((n) => n.id === activeFire.nodeId);
    if (node && node.latitude && node.longitude) {
      mapInstanceRef.current.setView([Number(node.latitude), Number(node.longitude)], 15, { animate: true });
      onSelectNode(node.id);
    }
  };

  const hasActiveFire = alerts.some((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL');

  return (
    <div className="relative w-full h-full min-h-[420px] bg-slate-950 rounded-lg overflow-hidden border border-slate-800">
      {/* Map Container */}
      <div ref={mapContainerRef} className="w-full h-full min-h-[420px] z-0" />

      {/* Map Overlay Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        <button
          onClick={handleCenterFleet}
          className="p-2 rounded bg-slate-900/95 border border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-mono shadow-md flex items-center gap-1.5 backdrop-blur-sm transition-colors"
          title="Fit All Fleet Devices"
        >
          <Crosshair className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Center Fleet</span>
        </button>

        {hasActiveFire && (
          <button
            onClick={handleFocusFire}
            className="p-2 rounded bg-rose-950/95 border border-rose-600 text-rose-200 hover:bg-rose-900 text-xs font-mono shadow-md flex items-center gap-1.5 backdrop-blur-sm animate-pulse transition-colors"
            title="Focus On Active Fire Incident"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden sm:inline">Focus Fire</span>
          </button>
        )}
      </div>

      {/* Map Legend Overlay */}
      <div className="absolute bottom-3 left-3 z-10 bg-slate-950/90 border border-slate-800 rounded p-2 text-[10px] font-mono text-slate-300 shadow-md backdrop-blur-sm space-y-1">
        <div className="text-[11px] font-bold text-slate-100 uppercase tracking-wider mb-1">GIS Legend</div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
          <span>Normal Telemetry</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
          <span>Warning / Stale</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block"></span>
          <span>Active Fire Incident</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-600 inline-block"></span>
          <span>Offline / Unresponsive</span>
        </div>
        <div className="flex items-center gap-2 pt-0.5 border-t border-slate-800">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 border border-emerald-500 inline-block"></span>
          <span>LoRa Base Gateway</span>
        </div>
      </div>
    </div>
  );
}
