'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import 'leaflet/dist/leaflet.css';
import { EdgeNode, GatewayWithNodes, IncidentAlert, TelemetryReading } from '@/lib/types';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Crosshair, Map as MapIcon, Globe, Moon, ZoomIn, ZoomOut } from 'lucide-react';

interface OperatorMapProps {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

export type BasemapMode = 'map' | 'satellite' | 'dark';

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
  const markersMapRef = useRef<Map<string, any>>(new Map());
  const hasFittedInitialBoundsRef = useRef<boolean>(false);
  const prevSelectedNodeIdRef = useRef<string | null>(null);

  const [isMapReady, setIsMapReady] = useState<boolean>(false);
  const [activeLayer, setActiveLayer] = useState<BasemapMode>('map');
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(13);

  // Basemap tile endpoints (Clean GIS raster sources without API key or watermark requirements)
  const topoTileUrl =
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
  const topoAttribution =
    'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, and the GIS User Community';

  const satelliteTileUrl =
    'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const satelliteAttribution =
    'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

  const darkTileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png';
  const darkAttribution =
    '&copy; <a href="https://carto.com/" target="_blank" rel="noreferrer">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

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

      // Sierra National Forest default center (lat: 37.75, lng: -119.53)
      const map = L.map(mapContainerRef.current, {
        center: [37.75, -119.53],
        zoom: 13,
        zoomControl: false,
        attributionControl: false,
      });

      // Bottom-right attribution
      L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

      // Bottom-left scale bar (metric)
      L.control.scale({ position: 'bottomleft', metric: true, imperial: false }).addTo(map);

      // Add primary vector tile layer (Esri Topo / Contour)
      const tileLayer = L.tileLayer(topoTileUrl, {
        maxZoom: 19,
        attribution: topoAttribution,
      }).addTo(map);

      tileLayerRef.current = tileLayer;

      const markersGroup = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      markersGroupRef.current = markersGroup;

      // Track cursor coordinates & zoom level for tactical crosshair
      map.on('mousemove', (e: any) => {
        if (!isCancelled) {
          setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
        }
      });

      map.on('zoomend', () => {
        if (!isCancelled && mapInstanceRef.current) {
          setCurrentZoom(mapInstanceRef.current.getZoom());
        }
      });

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
  }, [topoTileUrl, topoAttribution]);

  // 2. Handle Layer Switching (Map / Satellite / Dark Canvas)
  const switchLayer = useCallback(async (layerType: BasemapMode) => {
    if (!mapInstanceRef.current || activeLayer === layerType) return;
    const L = (await import('leaflet')).default;
    const map = mapInstanceRef.current;

    // Remove any existing TileLayer instances to prevent stacking
    map.eachLayer((layer: any) => {
      if (layer instanceof L.TileLayer) {
        map.removeLayer(layer);
      }
    });

    let newLayer: any;
    if (layerType === 'satellite') {
      newLayer = L.tileLayer(satelliteTileUrl, {
        maxZoom: 19,
        attribution: satelliteAttribution,
      }).addTo(map);
    } else if (layerType === 'dark') {
      newLayer = L.tileLayer(darkTileUrl, {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: darkAttribution,
      }).addTo(map);
    } else {
      newLayer = L.tileLayer(topoTileUrl, {
        maxZoom: 19,
        attribution: topoAttribution,
      }).addTo(map);
    }

    tileLayerRef.current = newLayer;
    map.invalidateSize();
    setActiveLayer(layerType);
  }, [activeLayer, satelliteTileUrl, satelliteAttribution, darkTileUrl, darkAttribution, topoTileUrl, topoAttribution]);

  // 3. Render and update markers without resetting map viewport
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
      markersMapRef.current.clear();

      const allCoordinates: [number, number][] = [];

      // A. Gateways (Square base station symbol with clear GIS iconography)
      gateways.forEach((gw) => {
        const lat = Number(gw.latitude);
        const lng = Number(gw.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          return;
        }
        allCoordinates.push([lat, lng]);

        const isOnline = gw.status === 'ONLINE';
        const gwIcon = L.divIcon({
          className: 'custom-gw-marker',
          html: `
            <div style="
              width: 26px;
              height: 26px;
              background: #090d16;
              border: 2px solid ${isOnline ? '#0ea5e9' : '#64748b'};
              border-radius: 5px;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 2px 5px rgba(0,0,0,0.35);
              color: ${isOnline ? '#38bdf8' : '#94a3b8'};
            ">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
                <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
                <circle cx="12" cy="12" r="2"/>
                <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
                <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>
              </svg>
            </div>
            <div style="
              position: absolute;
              top: 28px;
              left: 50%;
              transform: translateX(-50%);
              background: rgba(15, 23, 42, 0.9);
              color: #38bdf8;
              border: 1px solid rgba(56, 189, 248, 0.4);
              border-radius: 2px;
              font-size: 9px;
              font-family: ui-monospace, monospace;
              font-weight: 700;
              padding: 0 4px;
              white-space: nowrap;
              box-shadow: 0 1px 4px rgba(0,0,0,0.3);
              pointer-events: none;
            ">
              ${gw.gateway_id}
            </div>
          `,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
          popupAnchor: [0, -16],
        });

        const marker = L.marker([lat, lng], { icon: gwIcon });
        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: #0f172a; min-width: 220px; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px; margin-bottom: 6px;">
              <span style="font-weight: 700; font-family: monospace; font-size: 13px;">${gw.gateway_id}</span>
              <span style="background: ${isOnline ? '#16a34a' : '#dc2626'}; color: #fff; padding: 1px 6px; border-radius: 3px; font-size: 10px; font-weight: 700;">
                ${gw.status}
              </span>
            </div>
            <div><strong>Station:</strong> ${gw.name}</div>
            <div><strong>Location:</strong> ${gw.location || 'Command Base'}</div>
            <div><strong>Heartbeat:</strong> ${gw.last_heartbeat ? new Date(gw.last_heartbeat).toLocaleTimeString() : 'N/A'}</div>
            <div style="font-family: monospace; font-size: 10px; color: #475569; margin-top: 4px; border-top: 1px dashed #e2e8f0; padding-top: 4px;">
              Coords: ${lat.toFixed(6)}°, ${lng.toFixed(6)}°
            </div>
          </div>
        `);
        marker.addTo(group);
      });

      // B. Sensor Nodes (Cartographic circular symbols with semantic status badges)
      nodes.forEach((node) => {
        const lat = Number(node.latitude);
        const lng = Number(node.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          return;
        }
        allCoordinates.push([lat, lng]);

        const health = getNodeHealth(node);
        const isCritical = node.status === 'CRITICAL';
        const isWarning = node.status === 'WARNING';
        const isSelected = node.id === selectedNodeId;
        const latest = getLatestReading(node.id);

        let bgColor = '#16a34a'; // Online (Green)
        let borderColor = '#ffffff';
        let statusText = 'Online';

        if (isCritical) {
          bgColor = '#dc2626'; // Active Fire (Red)
          borderColor = '#ffffff';
          statusText = 'Active Fire';
        } else if (isWarning || health === 'STALE') {
          bgColor = '#d97706'; // Warning / Stale (Amber)
          statusText = health === 'STALE' ? 'Stale Link' : 'Elevated';
        } else if (health === 'REGISTERED') {
          bgColor = '#64748b'; // Registered Standby (Slate)
          statusText = 'Standby';
        } else if (health === 'OFFLINE') {
          bgColor = '#334155'; // Offline / Link Lost (Dark Slate)
          statusText = 'Link Lost';
        }

        // Clean station numbering badge (e.g. 01, 02, T1)
        const nodeBadge = (() => {
          if (node.id.includes('-')) {
            const parts = node.id.split('-');
            const last = parts[parts.length - 1];
            if (/^\d+$/.test(last)) return last.padStart(2, '0');
          }
          if (node.id.startsWith('1_')) return 'T1';
          const match = node.id.match(/\d+/);
          return match ? match[0].padStart(2, '0') : node.id.slice(0, 2).toUpperCase();
        })();

        const nodeIcon = L.divIcon({
          className: 'custom-node-marker',
          html: `
            <div style="
              width: ${isSelected ? '28px' : '22px'};
              height: ${isSelected ? '28px' : '22px'};
              background: ${bgColor};
              border: ${isSelected ? '3px solid #38bdf8' : '2px solid #ffffff'};
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: ${isSelected ? '0 0 0 4px rgba(56, 189, 248, 0.4), 0 2px 6px rgba(0,0,0,0.4)' : '0 1px 4px rgba(0,0,0,0.3)'};
              color: #ffffff;
              font-size: ${isSelected ? '11px' : '10px'};
              font-family: ui-monospace, monospace;
              font-weight: 700;
              cursor: pointer;
              transition: all 0.15s ease;
            ">
              ${nodeBadge}
            </div>
            <div style="
              position: absolute;
              top: ${isSelected ? '30px' : '24px'};
              left: 50%;
              transform: translateX(-50%);
              background: rgba(15, 23, 42, 0.9);
              color: #f8fafc;
              border: 1px solid ${isSelected ? '#38bdf8' : 'rgba(148, 163, 184, 0.4)'};
              border-radius: 2px;
              font-size: 9px;
              font-family: ui-monospace, monospace;
              font-weight: 700;
              padding: 0 4px;
              white-space: nowrap;
              box-shadow: 0 1px 4px rgba(0,0,0,0.3);
              pointer-events: none;
            ">
              ${node.id}
            </div>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -16],
        });

        const marker = L.marker([lat, lng], { icon: nodeIcon });

        const tempStr = latest && Number.isFinite(latest.temperature) ? `${latest.temperature.toFixed(1)} °C` : 'N/A';
        const humStr = latest && Number.isFinite(latest.humidity) ? `${latest.humidity.toFixed(1)} %` : 'N/A';
        const smokeStr = latest && latest.smokeAdc !== undefined ? `${latest.smokeAdc} ADC` : 'N/A';
        const flameStr = latest ? (latest.flameDetected ? '🔥 FLAME DETECTED' : `Clear (${latest.flameRaw} ADC)`) : 'N/A';
        const rssiStr = latest && Number.isFinite(latest.rssi) ? `${latest.rssi.toFixed(0)} dBm` : 'N/A';
        const snrStr = latest && Number.isFinite(latest.snr) ? `${latest.snr.toFixed(1)} dB` : 'N/A';
        const seqStr = latest?.packetSequence !== undefined ? `#${latest.packetSequence}` : 'N/A';
        const lastRecv = latest ? new Date(latest.timestamp).toLocaleTimeString() : (node.lastTelemetryAt ? new Date(node.lastTelemetryAt).toLocaleTimeString() : 'Never');

        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: #0f172a; min-width: 230px; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px; margin-bottom: 6px;">
              <span style="font-weight: 700; font-family: monospace; font-size: 13px;">${node.id}</span>
              <span style="background: ${bgColor}; color: #ffffff; padding: 1px 6px; border-radius: 3px; font-size: 10px; font-weight: 700;">
                ${statusText}
              </span>
            </div>
            <div><strong>Station:</strong> ${node.name}</div>
            <div><strong>Sector:</strong> ${node.sector} (${node.elevationMeters}m elev)</div>
            <div><strong>Gateway:</strong> <span style="font-family: monospace;">${node.gatewayId || 'None'}</span></div>
            <div style="border-top: 1px solid #e2e8f0; margin-top: 6px; padding-top: 6px; font-family: ui-monospace, monospace; font-size: 11px;">
              <div>Temp / Humidity: <strong>${tempStr}</strong> / <strong>${humStr}</strong></div>
              <div>Smoke: <strong>${smokeStr}</strong></div>
              <div style="color: ${latest?.flameDetected ? '#dc2626' : '#16a34a'}; font-weight: 700;">Flame: ${flameStr}</div>
              <div>LoRa Link: <strong>${rssiStr}</strong> (SNR: ${snrStr})</div>
              <div>Sequence: <strong>${seqStr}</strong> | Recv: ${lastRecv}</div>
            </div>
            <div style="font-family: monospace; font-size: 10px; color: #475569; margin-top: 5px; border-top: 1px dashed #cbd5e1; padding-top: 4px;">
              GPS: ${lat.toFixed(6)}°, ${lng.toFixed(6)}°
            </div>
          </div>
        `);

        marker.on('click', () => {
          onSelectNode(node.id);
        });

        marker.addTo(group);
        markersMapRef.current.set(node.id, marker);
      });

      // C. Active Incident Threat Radii (Clean 300m fire buffer with dashed ring)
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
            radius: 300,
            weight: 2,
            dashArray: '5, 5',
          }).addTo(group);
        }
      });

      // 🛡️ CRITICAL FIX: Fit bounds ONLY on initial load. NEVER hijack viewport on telemetry updates!
      if (!hasFittedInitialBoundsRef.current && allCoordinates.length > 0 && mapInstanceRef.current) {
        const bounds = L.latLngBounds(allCoordinates);
        mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
        hasFittedInitialBoundsRef.current = true;
      }
    }

    updateMarkers();

    return () => {
      isCancelled = true;
    };
  }, [isMapReady, nodes, gateways, alerts, telemetry, selectedNodeId, onSelectNode]);

  // 4. Smooth Spatial FlyTo when selectedNodeId changes
  useEffect(() => {
    if (!mapInstanceRef.current || !selectedNodeId) return;
    if (prevSelectedNodeIdRef.current === selectedNodeId) return;
    prevSelectedNodeIdRef.current = selectedNodeId;

    const targetNode = nodes.find((n) => n.id === selectedNodeId);
    if (targetNode && Number.isFinite(targetNode.latitude) && Number.isFinite(targetNode.longitude)) {
      const lat = Number(targetNode.latitude);
      const lng = Number(targetNode.longitude);
      if (lat !== 0 || lng !== 0) {
        const currentZ = mapInstanceRef.current.getZoom();
        const targetZ = Math.max(currentZ, 14);
        mapInstanceRef.current.flyTo([lat, lng], targetZ, {
          duration: 0.7,
          easeLinearity: 0.25,
        });

        // Open marker popup automatically on focus
        const marker = markersMapRef.current.get(selectedNodeId);
        if (marker) {
          setTimeout(() => {
            if (marker.openPopup) marker.openPopup();
          }, 750);
        }
      }
    }
  }, [selectedNodeId, nodes]);

  // Center on fleet bounds upon explicit operator click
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
      mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    } else {
      mapInstanceRef.current.setView([37.75, -119.53], 13);
    }
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomOut();
  };

  return (
    <div className="relative w-full h-full min-h-[300px] bg-slate-100 overflow-hidden select-none">
      {/* Map DOM Canvas */}
      <div
        ref={mapContainerRef}
        className="w-full h-full z-0"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Top Left: 3-Way Tactical Basemap Switcher */}
      <div className="absolute top-2.5 left-2.5 z-10 bg-white/95 border border-slate-300 rounded p-0.5 flex items-center gap-0.5 text-xs font-medium shadow-sm">
        <button
          onClick={() => switchLayer('map')}
          className={`px-2.5 py-1 rounded-xs transition-colors flex items-center gap-1.5 ${
            activeLayer === 'map'
              ? 'bg-slate-900 text-white font-semibold shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Vector Topographic / Street Map"
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Topo</span>
        </button>

        <button
          onClick={() => switchLayer('satellite')}
          className={`px-2.5 py-1 rounded-xs transition-colors flex items-center gap-1.5 ${
            activeLayer === 'satellite'
              ? 'bg-slate-900 text-white font-semibold shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Satellite Aerial Imagery (Esri World Imagery)"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Satellite</span>
        </button>

        <button
          onClick={() => switchLayer('dark')}
          className={`px-2.5 py-1 rounded-xs transition-colors flex items-center gap-1.5 ${
            activeLayer === 'dark'
              ? 'bg-slate-900 text-white font-semibold shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Dark Canvas (Night Operations)"
        >
          <Moon className="w-3.5 h-3.5" />
          <span>Night Ops</span>
        </button>
      </div>

      {/* Top Right: Zoom & Center Fleet Controls */}
      <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
        <div className="bg-white/95 border border-slate-300 rounded flex flex-col overflow-hidden text-slate-700 shadow-sm">
          <button
            onClick={handleZoomIn}
            className="p-1.5 hover:bg-slate-100 border-b border-slate-200 text-slate-800 transition-colors"
            title="Zoom In"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-1.5 hover:bg-slate-100 text-slate-800 transition-colors"
            title="Zoom Out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={handleCenterFleet}
          className="px-2.5 py-1.5 rounded bg-white/95 border border-slate-300 text-slate-800 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          title="Center map on all registered edge hardware"
        >
          <Crosshair className="w-3.5 h-3.5 text-slate-700" />
          <span className="hidden sm:inline">Fit Fleet</span>
        </button>
      </div>

      {/* Bottom Left: Tactical GIS Map Legend */}
      <div className="absolute bottom-2.5 left-2.5 z-10 bg-white/95 border border-slate-300 rounded p-2 text-[11px] text-slate-800 space-y-1 shadow-sm">
        <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-0.5">
          GIS Tactical Legend
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span>
          <span className="font-medium">Online (Reporting)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block"></span>
          <span className="font-medium">Warning / Stale Link</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span>
          <span className="font-bold text-red-700">Active Fire Alert</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block"></span>
          <span>Standby / Awaiting Link</span>
        </div>
        <div className="flex items-center gap-2 pt-0.5 border-t border-slate-200">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 border border-sky-400 inline-block"></span>
          <span className="font-medium">LoRa Base Gateway</span>
        </div>
      </div>

      {/* Bottom Center: Real-time Cursor Coordinates & Zoom Meter */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 hidden md:flex items-center gap-3 bg-slate-900/90 text-slate-200 border border-slate-800 px-3 py-1 rounded font-mono text-[10px] shadow-sm backdrop-blur-xs">
        <div>
          <span>Lat: </span>
          <span className="text-white font-semibold tabular-nums">
            {cursorCoords ? cursorCoords.lat.toFixed(5) : '37.75000'}°
          </span>
        </div>
        <span className="text-slate-600">|</span>
        <div>
          <span>Lon: </span>
          <span className="text-white font-semibold tabular-nums">
            {cursorCoords ? cursorCoords.lng.toFixed(5) : '-119.53000'}°
          </span>
        </div>
        <span className="text-slate-600">|</span>
        <div>
          <span>Zoom: </span>
          <span className="text-amber-400 font-semibold tabular-nums">{currentZoom}</span>
        </div>
      </div>
    </div>
  );
}
