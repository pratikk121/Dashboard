'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { EdgeNode, GatewayWithNodes, IncidentAlert, TelemetryReading } from '@/lib/types';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Crosshair, AlertTriangle, Layers, Map as MapIcon, Globe } from 'lucide-react';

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
  const tileLayerRef = useRef<any>(null);
  const [isMapReady, setIsMapReady] = useState<boolean>(false);
  const [activeLayer, setActiveLayer] = useState<'map' | 'satellite'>('map');

  // Tile Providers: Legitimate endpoints without watermarks
  // 1. CARTO Basemaps (if API key provided) or standard OpenStreetMap (zero watermark)
  const cartoApiKey =
    process.env.NEXT_PUBLIC_CARTO_API_KEY ||
    process.env.NEXT_PUBLIC_MAP_API_KEY ||
    '';

  const standardTileUrl = cartoApiKey
    ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?api_key=${cartoApiKey}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const standardAttribution = cartoApiKey
    ? '&copy; <a href="https://carto.com/" target="_blank" rel="noreferrer">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
    : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

  // 2. Esri World Imagery (Legitimate satellite layer for non-commercial/educational GIS)
  // Expected structure: https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
  const satelliteTileUrl = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const satelliteAttribution = 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

  // 1. Initialize Leaflet Map on Mount
  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;
    let isCancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      const L = (await import('leaflet')).default;
      if (isCancelled || !mapContainerRef.current) return;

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

      // Attribution control at bottom-right
      L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

      // Add default tile layer
      const tileLayer = L.tileLayer(standardTileUrl, {
        maxZoom: 19,
        subdomains: cartoApiKey ? 'abcd' : 'abc',
        attribution: standardAttribution,
      }).addTo(map);

      tileLayerRef.current = tileLayer;

      const markersGroup = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      markersGroupRef.current = markersGroup;

      setIsMapReady(true);

      // Invalidate size after mounting to guarantee container dimensions are recognized
      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 100);

      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 400);

      // Auto-invalidate when container size changes
      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize();
          }
        });
        resizeObserver.observe(mapContainerRef.current);
      }
    }

    initMap();

    return () => {
      isCancelled = true;
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [standardTileUrl, standardAttribution, cartoApiKey]);

  // Handle Layer Switching (Standard Map vs Satellite)
  // Ensures only ONE base layer is visible at a time
  const switchLayer = async (layerType: 'map' | 'satellite') => {
    if (!mapInstanceRef.current || activeLayer === layerType) return;
    const L = (await import('leaflet')).default;
    const map = mapInstanceRef.current;

    // Remove any existing TileLayer instances to prevent stacking
    map.eachLayer((layer: any) => {
      if (layer instanceof L.TileLayer) {
        map.removeLayer(layer);
      }
    });

    if (layerType === 'satellite') {
      const satLayer = L.tileLayer(satelliteTileUrl, {
        maxZoom: 19,
        attribution: satelliteAttribution,
        tms: false,
      }).addTo(map);
      tileLayerRef.current = satLayer;
    } else {
      const mapLayer = L.tileLayer(standardTileUrl, {
        maxZoom: 19,
        subdomains: cartoApiKey ? 'abcd' : 'abc',
        attribution: standardAttribution,
      }).addTo(map);
      tileLayerRef.current = mapLayer;
    }

    map.invalidateSize();
    setActiveLayer(layerType);
  };

  // 2. Render and update markers whenever nodes, gateways, alerts, or telemetry change
  useEffect(() => {
    if (!isMapReady || !mapInstanceRef.current || !markersGroupRef.current) return;

    let isCancelled = false;
    async function updateMarkers() {
      const L = (await import('leaflet')).default;
      if (isCancelled || !markersGroupRef.current || !mapInstanceRef.current) return;

      const getNodeHealth = (node: EdgeNode): DeviceHealthState => {
        if (node.status === 'CRITICAL') return 'ACTIVE';
        if (!node.lastTelemetryAt) return 'REGISTERED';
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

      // A. Gateways (Square base station symbol)
      gateways.forEach((gw) => {
        const lat = Number(gw.latitude);
        const lng = Number(gw.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          // Skip unlocated gateway - never synthesize coordinates
          return;
        }
        allCoordinates.push([lat, lng]);

        const isOnline = gw.status === 'ONLINE';
        const gwIcon = L.divIcon({
          className: 'custom-gw-marker',
          html: `
            <div style="
              width: 24px;
              height: 24px;
              background: #0f172a;
              border: 2px solid ${isOnline ? '#0284c7' : '#64748b'};
              border-radius: 4px;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 1px 3px rgba(0,0,0,0.3);
              color: ${isOnline ? '#38bdf8' : '#94a3b8'};
            ">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
                <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
                <circle cx="12" cy="12" r="2"/>
                <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
                <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>
              </svg>
            </div>
            <div style="
              position: absolute;
              top: 26px;
              left: 50%;
              transform: translateX(-50%);
              background: #ffffff;
              color: #0f172a;
              border: 1px solid #cbd5e1;
              border-radius: 3px;
              font-size: 10px;
              font-family: ui-sans-serif, system-ui, sans-serif;
              font-weight: 600;
              padding: 0 4px;
              white-space: nowrap;
              box-shadow: 0 1px 2px rgba(0,0,0,0.1);
            ">
              ${gw.gateway_id}
            </div>
          `,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -14],
        });

        const marker = L.marker([lat, lng], { icon: gwIcon });
        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: #1e293b; min-width: 200px; line-height: 1.4;">
            <div style="font-weight: 700; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 6px;">
              Gateway: <span style="font-family: monospace;">${gw.gateway_id}</span>
            </div>
            <div><strong>Name:</strong> ${gw.name}</div>
            <div><strong>Location:</strong> ${gw.location || 'Command Base'}</div>
            <div><strong>Status:</strong> <span style="color: ${isOnline ? '#16a34a' : '#dc2626'}; font-weight: 600;">${gw.status}</span></div>
            <div><strong>Heartbeat:</strong> ${gw.last_heartbeat ? new Date(gw.last_heartbeat).toLocaleTimeString() : 'N/A'}</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
          </div>
        `);
        marker.addTo(group);
      });

      // B. Sensor Nodes (Restrained circular marker)
      nodes.forEach((node) => {
        const lat = Number(node.latitude);
        const lng = Number(node.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          // Skip unlocated node - never synthesize coordinates
          return;
        }
        allCoordinates.push([lat, lng]);

        const health = getNodeHealth(node);
        const isCritical = node.status === 'CRITICAL';
        const isWarning = node.status === 'WARNING';
        const isSelected = node.id === selectedNodeId;
        const latest = getLatestReading(node.id);

        let bgColor = '#16a34a'; // Normal (Green)
        let borderColor = '#15803d';
        let statusText = 'Online';

        if (isCritical) {
          bgColor = '#dc2626'; // Active fire (Red)
          borderColor = '#991b1b';
          statusText = 'Active Fire';
        } else if (isWarning) {
          bgColor = '#d97706'; // Warning (Amber)
          borderColor = '#b45309';
          statusText = 'Warning';
        } else if (health === 'STALE') {
          bgColor = '#d97706';
          borderColor = '#b45309';
          statusText = 'Stale Link';
        } else if (health === 'REGISTERED') {
          bgColor = '#64748b'; // Neutral Slate
          borderColor = '#475569';
          statusText = 'Registered (Standby)';
        } else if (health === 'OFFLINE') {
          bgColor = '#334155'; // Darker Slate
          borderColor = '#1e293b';
          statusText = 'Link Lost';
        }

        const nodeShortId = node.id.length > 8 ? node.id.slice(-4) : node.id;
        const nodeIcon = L.divIcon({
          className: 'custom-node-marker',
          html: `
            <div style="
              width: ${isSelected ? '26px' : '22px'};
              height: ${isSelected ? '26px' : '22px'};
              background: ${bgColor};
              border: 2px solid ${isSelected ? '#0284c7' : '#ffffff'};
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 1px 4px rgba(0,0,0,0.3);
              color: #ffffff;
              font-size: 10px;
              font-family: ui-sans-serif, system-ui, sans-serif;
              font-weight: 700;
              cursor: pointer;
            ">
              ${nodeShortId}
            </div>
            <div style="
              position: absolute;
              top: ${isSelected ? '28px' : '24px'};
              left: 50%;
              transform: translateX(-50%);
              background: #ffffff;
              color: #0f172a;
              border: 1px solid ${isSelected ? '#0284c7' : '#cbd5e1'};
              border-radius: 3px;
              font-size: 10px;
              font-family: ui-sans-serif, system-ui, sans-serif;
              font-weight: 600;
              padding: 0 4px;
              white-space: nowrap;
              box-shadow: 0 1px 2px rgba(0,0,0,0.1);
            ">
              ${node.id}
            </div>
          `,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
          popupAnchor: [0, -14],
        });

        const marker = L.marker([lat, lng], { icon: nodeIcon });

        const tempStr = latest && Number.isFinite(latest.temperature) ? `${latest.temperature.toFixed(1)} °C` : 'N/A';
        const humStr = latest && Number.isFinite(latest.humidity) ? `${latest.humidity.toFixed(1)} %` : 'N/A';
        const smokeStr = latest && latest.smokeAdc !== undefined ? `${latest.smokeAdc} ADC` : 'N/A';
        const flameStr = latest ? (latest.flameDetected ? 'Combustion Detected' : `Clear (${latest.flameRaw} ADC)`) : 'N/A';
        const rssiStr = latest && Number.isFinite(latest.rssi) ? `${latest.rssi.toFixed(0)} dBm` : 'N/A';
        const snrStr = latest && Number.isFinite(latest.snr) ? `${latest.snr.toFixed(1)} dB` : 'N/A';
        const seqStr = latest?.packetSequence !== undefined ? `#${latest.packetSequence}` : 'N/A';
        const lastRecv = latest ? new Date(latest.timestamp).toLocaleTimeString() : (node.lastTelemetryAt ? new Date(node.lastTelemetryAt).toLocaleTimeString() : 'Never');

        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: #1e293b; min-width: 220px; line-height: 1.4;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 6px;">
              <span style="font-weight: 700; font-family: monospace;">${node.id}</span>
              <span style="background: ${bgColor}; color: #ffffff; padding: 1px 6px; border-radius: 3px; font-size: 10px; font-weight: 600;">
                ${statusText}
              </span>
            </div>
            <div><strong>Name:</strong> ${node.name}</div>
            <div><strong>Location:</strong> ${node.sector} (${node.elevationMeters}m)</div>
            <div><strong>Gateway:</strong> <span style="font-family: monospace;">${node.gatewayId || 'None'}</span></div>
            <div style="border-top: 1px solid #f1f5f9; margin-top: 6px; padding-top: 6px;">
              <div><strong>Temperature:</strong> ${tempStr}</div>
              <div><strong>Humidity:</strong> ${humStr}</div>
              <div><strong>Smoke ADC:</strong> ${smokeStr}</div>
              <div><strong>Flame:</strong> <span style="color: ${latest?.flameDetected ? '#dc2626' : '#16a34a'}; font-weight: 600;">${flameStr}</span></div>
              <div><strong>Signal:</strong> ${rssiStr} / ${snrStr}</div>
              <div><strong>Sequence:</strong> ${seqStr}</div>
              <div><strong>Last Received:</strong> ${lastRecv}</div>
            </div>
          </div>
        `);

        marker.on('click', () => {
          onSelectNode(node.id);
        });

        marker.addTo(group);
      });

      // C. Active Incident Rings (Clean radius around incident node)
      const activeIncidents = alerts.filter((a) => a.status === 'ACTIVE');
      activeIncidents.forEach((inc) => {
        const incNode = nodes.find((n) => n.id === inc.nodeId);
        if (incNode && incNode.latitude && incNode.longitude) {
          const lat = Number(incNode.latitude);
          const lng = Number(incNode.longitude);

          L.circle([lat, lng], {
            color: '#dc2626',
            fillColor: '#ef4444',
            fillOpacity: 0.15,
            radius: 300,
            weight: 1.5,
            dashArray: '4, 4',
          }).addTo(group);
        }
      });

      // Fit bounds if coordinates exist and first render
      if (allCoordinates.length > 0 && mapInstanceRef.current) {
        const bounds = L.latLngBounds(allCoordinates);
        mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      }
    }

    updateMarkers();

    return () => {
      isCancelled = true;
    };
  }, [isMapReady, nodes, gateways, alerts, telemetry, selectedNodeId, onSelectNode]);

  // Center on fleet bounds (only registered coordinates, default overview if empty)
  const handleCenterFleet = async () => {
    if (!mapInstanceRef.current) return;
    const L = (await import('leaflet')).default;
    const coords: [number, number][] = [];

    nodes.forEach((n) => {
      const lat = Number(n.latitude);
      const lng = Number(n.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
        coords.push([lat, lng]);
      }
    });

    gateways.forEach((g) => {
      const lat = Number(g.latitude);
      const lng = Number(g.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
        coords.push([lat, lng]);
      }
    });

    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    } else {
      // Default overview viewport when zero localized hardware exists
      mapInstanceRef.current.setView([37.75, -119.53], 13);
    }
  };

  // Zoom controls
  const handleZoomIn = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomOut();
  };

  const hasActiveFire = alerts.some((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL');

  return (
    <div className="relative w-full h-full min-h-[280px] bg-slate-100 overflow-hidden select-none">
      {/* Map DOM Container */}
      <div
        ref={mapContainerRef}
        className="w-full h-full z-0"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Top Left: Clean Map Layer Switcher [Map] [Satellite] */}
      <div className="absolute top-2.5 left-2.5 z-10 bg-white/95 border border-slate-300 rounded p-0.5 flex items-center gap-0.5 text-xs font-medium shadow-xs">
        <button
          onClick={() => switchLayer('map')}
          className={`px-2.5 py-1 rounded-xs transition-colors flex items-center gap-1.5 ${
            activeLayer === 'map'
              ? 'bg-slate-900 text-white font-semibold'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Standard Map Layer"
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Map</span>
        </button>
        <button
          onClick={() => switchLayer('satellite')}
          className={`px-2.5 py-1 rounded-xs transition-colors flex items-center gap-1.5 ${
            activeLayer === 'satellite'
              ? 'bg-slate-900 text-white font-semibold'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Satellite Imagery (Esri World Imagery)"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Satellite</span>
        </button>
      </div>

      {/* Top Right: Minimal Controls (Zoom & Center Fleet) */}
      <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
        <div className="bg-white/95 border border-slate-300 rounded flex flex-col overflow-hidden text-slate-700 shadow-xs">
          <button
            onClick={handleZoomIn}
            className="px-2.5 py-1.5 hover:bg-slate-100 border-b border-slate-200 text-xs font-bold"
            title="Zoom In"
          >
            +
          </button>
          <button
            onClick={handleZoomOut}
            className="px-2.5 py-1.5 hover:bg-slate-100 text-xs font-bold"
            title="Zoom Out"
          >
            -
          </button>
        </div>

        <button
          onClick={handleCenterFleet}
          className="px-2.5 py-1.5 rounded bg-white/95 border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors shadow-xs"
          title="Center map on all registered fleet devices"
        >
          <Crosshair className="w-3.5 h-3.5 text-slate-600" />
          <span className="hidden sm:inline">Center Fleet</span>
        </button>
      </div>

      {/* Bottom Left: Restrained Operational Tactical Legend */}
      <div className="absolute bottom-2.5 left-2.5 z-10 bg-white/95 border border-slate-300 rounded p-2 text-[11px] text-slate-700 space-y-1 shadow-xs">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Tactical Map Legend</div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span>
          <span>Online (Reporting)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block"></span>
          <span>Warning / Stale Link</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span>
          <span>Active Fire Alert</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block"></span>
          <span>Registered (Standby)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-800 inline-block"></span>
          <span>Link Lost</span>
        </div>
        <div className="flex items-center gap-2 pt-0.5 border-t border-slate-200">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 border border-sky-400 inline-block"></span>
          <span>Gateway Station</span>
        </div>
      </div>
    </div>
  );
}
