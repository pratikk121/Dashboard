'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import 'leaflet/dist/leaflet.css';
import { EdgeNode, GatewayWithNodes, IncidentAlert, TelemetryReading } from '@/lib/types';
import { STALENESS_THRESHOLDS, DeviceHealthState } from '@/lib/hooks/useRealtimeDashboard';
import { Crosshair, Map as MapIcon, Globe, Moon, ZoomIn, ZoomOut, Layers, ChevronDown, ChevronUp } from 'lucide-react';

interface OperatorMapProps {
  nodes: EdgeNode[];
  gateways: GatewayWithNodes[];
  telemetry: TelemetryReading[];
  alerts: IncidentAlert[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  theme?: 'light' | 'dark';
}

export type BasemapMode = 'dark' | 'topo' | 'satellite';

export function OperatorMap({
  nodes,
  gateways,
  telemetry,
  alerts,
  selectedNodeId,
  onSelectNode,
  theme = 'dark',
}: OperatorMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersGroupRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersMapRef = useRef<Map<string, any>>(new Map());
  const hasFittedInitialBoundsRef = useRef<boolean>(false);
  const prevSelectedNodeIdRef = useRef<string | null>(null);

  const [isMapReady, setIsMapReady] = useState<boolean>(false);
  const [activeLayer, setActiveLayer] = useState<BasemapMode>(theme === 'light' ? 'topo' : 'dark');
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(13);
  const [isLegendExpanded, setIsLegendExpanded] = useState<boolean>(true);

  // High-reliability GIS Tile Endpoints (100% public, watermark-free)
  const darkTileUrl =
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  const darkAttribution =
    'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, and the GIS User Community';

  const topoTileUrl =
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
  const topoAttribution =
    'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, and the GIS User Community';

  const satelliteTileUrl =
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const satelliteAttribution =
    'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, USDA, USGS, AeroGRID, IGN, and the GIS User Community';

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

      // Default Basemap based on initial activeLayer
      const initialUrl = activeLayer === 'topo' ? topoTileUrl : activeLayer === 'satellite' ? satelliteTileUrl : darkTileUrl;
      const initialAttribution = activeLayer === 'topo' ? topoAttribution : activeLayer === 'satellite' ? satelliteAttribution : darkAttribution;

      const tileLayer = L.tileLayer(initialUrl, {
        maxZoom: 19,
        attribution: initialAttribution,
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

      // Invalidate size after mounting to guarantee container dimensions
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
  }, [darkTileUrl, darkAttribution, topoTileUrl, topoAttribution, satelliteTileUrl, satelliteAttribution, activeLayer]);

  // 2. Handle Layer Switching (Dark Canvas / Topo / Satellite)
  const switchLayer = useCallback(async (layerType: BasemapMode) => {
    if (!mapInstanceRef.current || activeLayer === layerType) return;
    const L = (await import('leaflet')).default;
    const map = mapInstanceRef.current;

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
    } else if (layerType === 'topo') {
      newLayer = L.tileLayer(topoTileUrl, {
        maxZoom: 19,
        attribution: topoAttribution,
      }).addTo(map);
    } else {
      newLayer = L.tileLayer(darkTileUrl, {
        maxZoom: 19,
        attribution: darkAttribution,
      }).addTo(map);
    }

    tileLayerRef.current = newLayer;
    map.invalidateSize();
    setActiveLayer(layerType);
  }, [activeLayer, satelliteTileUrl, satelliteAttribution, darkTileUrl, darkAttribution, topoTileUrl, topoAttribution]);

  // Sync Basemap with Day/Night theme toggles if user hasn't selected Satellite
  useEffect(() => {
    if (!theme) return;
    if (theme === 'light' && activeLayer === 'dark') {
      switchLayer('topo');
    } else if (theme === 'dark' && activeLayer === 'topo') {
      switchLayer('dark');
    }
  }, [theme, switchLayer, activeLayer]);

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
      const coordCounts = new Map<string, number>();

      // Helper to avoid stacking markers at exact identical coordinates
      const getUniqueCoord = (rawLat: number, rawLng: number): [number, number] => {
        const key = `${rawLat.toFixed(4)},${rawLng.toFixed(4)}`;
        const count = coordCounts.get(key) || 0;
        coordCounts.set(key, count + 1);

        if (count === 0) return [rawLat, rawLng];
        // Stagger overlapping hardware horizontally so each device has a clear click target
        const offsetLng = count * 0.0022;
        return [rawLat, rawLng + offsetLng];
      };

      // A. Gateways (Tactical Square Base Station with Cyber Blue link)
      gateways.forEach((gw) => {
        const rawLat = Number(gw.latitude);
        const rawLng = Number(gw.longitude);
        if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng) || (rawLat === 0 && rawLng === 0)) {
          return;
        }

        const [lat, lng] = getUniqueCoord(rawLat, rawLng);
        allCoordinates.push([lat, lng]);

        const isOnline = gw.status === 'ONLINE';

        const gwIcon = L.divIcon({
          className: 'custom-gw-marker',
          html: `
            <div style="position: relative; display: flex; flex-direction: row; align-items: center;">
              <div style="
                width: 26px;
                height: 26px;
                background: #090d16;
                border: 2px solid ${isOnline ? '#0ea5e9' : '#64748b'};
                border-radius: 5px;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 0 10px ${isOnline ? 'rgba(14, 165, 233, 0.4)' : 'rgba(0,0,0,0.5)'};
                color: ${isOnline ? '#38bdf8' : '#94a3b8'};
                cursor: pointer;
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
                margin-left: 6px;
                background: rgba(9, 13, 22, 0.88);
                backdrop-filter: blur(4px);
                color: #38bdf8;
                border: 1px solid rgba(14, 165, 233, 0.4);
                border-radius: 3px;
                font-size: 9px;
                font-family: ui-monospace, monospace;
                font-weight: 700;
                padding: 1px 5px;
                white-space: nowrap;
                box-shadow: 0 2px 4px rgba(0,0,0,0.5);
                pointer-events: none;
              ">
                ${gw.gateway_id}
              </div>
            </div>
          `,
          iconSize: [110, 28],
          iconAnchor: [13, 13],
          popupAnchor: [0, -16],
        });

        const marker = L.marker([lat, lng], { icon: gwIcon });
        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 11px; min-width: 220px; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(100, 116, 139, 0.3); padding-bottom: 5px; margin-bottom: 6px;">
              <span style="font-weight: 700; font-family: monospace; font-size: 12px; color: #0284c7;">${gw.gateway_id}</span>
              <span style="background: ${isOnline ? '#065f46' : '#7f1d1d'}; color: ${isOnline ? '#34d399' : '#f87171'}; border: 1px solid ${isOnline ? '#059669' : '#b91c1c'}; padding: 1px 6px; border-radius: 3px; font-size: 9px; font-weight: 700;">
                ${gw.status}
              </span>
            </div>
            <div><strong>Station:</strong> ${gw.name}</div>
            <div><strong>Location:</strong> ${gw.location || 'Command Base'}</div>
            <div><strong>Heartbeat:</strong> ${gw.last_heartbeat ? new Date(gw.last_heartbeat).toLocaleTimeString() : 'N/A'}</div>
            <div style="font-family: monospace; font-size: 10px; opacity: 0.7; margin-top: 5px; border-top: 1px dashed rgba(100, 116, 139, 0.3); padding-top: 4px;">
              GPS: ${rawLat.toFixed(5)}°, ${rawLng.toFixed(5)}°
            </div>
          </div>
        `);
        marker.addTo(group);
      });

      // B. Sensor Nodes (High-contrast circular status tokens)
      nodes.forEach((node) => {
        const rawLat = Number(node.latitude);
        const rawLng = Number(node.longitude);
        if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng) || (rawLat === 0 && rawLng === 0)) {
          return;
        }

        const [lat, lng] = getUniqueCoord(rawLat, rawLng);
        allCoordinates.push([lat, lng]);

        const health = getNodeHealth(node);
        const isCritical = node.status === 'CRITICAL';
        const isWarning = node.status === 'WARNING';
        const isSelected = node.id === selectedNodeId;
        const latest = getLatestReading(node.id);

        let bgColor = '#10b981'; // Nominal (Emerald)
        let borderColor = '#34d399';
        let glowColor = 'rgba(16, 185, 129, 0.3)';
        let statusText = 'Online';

        if (isCritical) {
          bgColor = '#dc2626'; // Active Fire (Red)
          borderColor = '#f87171';
          glowColor = 'rgba(239, 68, 68, 0.7)';
          statusText = 'Active Fire';
        } else if (isWarning || health === 'STALE') {
          bgColor = '#d97706'; // Warning / Stale (Amber)
          borderColor = '#fbbf24';
          glowColor = 'rgba(245, 158, 11, 0.4)';
          statusText = health === 'STALE' ? 'Stale Link' : 'Warning';
        } else if (health === 'REGISTERED') {
          bgColor = '#475569'; // Standby (Slate)
          borderColor = '#64748b';
          glowColor = 'rgba(100, 116, 139, 0.2)';
          statusText = 'Standby';
        } else if (health === 'OFFLINE') {
          bgColor = '#1e293b'; // Link Lost
          borderColor = '#475569';
          glowColor = 'rgba(30, 41, 59, 0.2)';
          statusText = 'Link Lost';
        }

        // Clean station label (e.g. 01, 02, T1)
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

        const nodeShortName = node.id.replace('NODE-', '');

        const nodeIcon = L.divIcon({
          className: 'custom-node-marker',
          html: `
            <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
              ${isCritical ? `
                <div style="
                  position: absolute;
                  top: -6px;
                  left: -6px;
                  width: ${isSelected ? '38px' : '34px'};
                  height: ${isSelected ? '38px' : '34px'};
                  border-radius: 50%;
                  background: rgba(239, 68, 68, 0.35);
                  animation: firePulseGlow 1.8s infinite ease-out;
                  pointer-events: none;
                "></div>
              ` : ''}

              <div style="
                width: ${isSelected ? '26px' : '22px'};
                height: ${isSelected ? '26px' : '22px'};
                background: ${bgColor};
                border: ${isSelected ? '2.5px solid #38bdf8' : `2px solid ${borderColor}`};
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: ${isSelected ? '0 0 0 4px rgba(56, 189, 248, 0.4), 0 0 14px rgba(56, 189, 248, 0.5)' : `0 0 8px ${glowColor}`};
                color: #ffffff;
                font-size: ${isSelected ? '11px' : '10px'};
                font-family: ui-monospace, monospace;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.15s ease;
                z-index: ${isSelected ? '100' : '10'};
              ">
                ${nodeBadge}
              </div>

              <div style="
                margin-top: 3px;
                background: rgba(9, 13, 22, 0.85);
                backdrop-filter: blur(4px);
                color: ${isSelected ? '#38bdf8' : '#e2e8f0'};
                border: 1px solid ${isSelected ? 'rgba(56, 189, 248, 0.6)' : 'rgba(148, 163, 184, 0.25)'};
                border-radius: 3px;
                font-size: 9px;
                font-family: ui-monospace, monospace;
                font-weight: 600;
                padding: 1px 4px;
                white-space: nowrap;
                box-shadow: 0 2px 4px rgba(0,0,0,0.5);
                pointer-events: none;
                z-index: ${isSelected ? '100' : '10'};
              ">
                ${nodeShortName}
              </div>
            </div>
          `,
          iconSize: [40, 44],
          iconAnchor: [20, 11],
          popupAnchor: [0, -16],
        });

        const marker = L.marker([lat, lng], { icon: nodeIcon });

        // Build authentic popup text (strictly real data — zero battery fields)
        const tempStr = latest && Number.isFinite(latest.temperature) ? `${latest.temperature.toFixed(1)} °C` : '—';
        const humStr = latest && Number.isFinite(latest.humidity) ? `${latest.humidity.toFixed(1)} %` : '—';
        const smokeStr = latest && latest.smokeAdc !== undefined ? `${latest.smokeAdc} ADC` : '—';
        const flameStr = latest ? (latest.flameDetected ? '🔥 FLAME DETECTED' : `Clear (${latest.flameRaw} ADC)`) : '—';
        const rssiStr = latest && Number.isFinite(latest.rssi) ? `${latest.rssi.toFixed(0)} dBm` : '—';
        const snrStr = latest && Number.isFinite(latest.snr) ? `${latest.snr.toFixed(1)} dB` : '—';
        const seqStr = latest?.packetSequence !== undefined ? `#${latest.packetSequence}` : '—';
        const lastRecv = latest ? new Date(latest.timestamp).toLocaleTimeString() : (node.lastTelemetryAt ? new Date(node.lastTelemetryAt).toLocaleTimeString() : 'Never');

        marker.bindPopup(`
          <div style="font-family: ui-sans-serif, system-ui, sans-serif; font-size: 11px; min-width: 230px; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(100, 116, 139, 0.3); padding-bottom: 5px; margin-bottom: 6px;">
              <span style="font-weight: 700; font-family: monospace; font-size: 12px; color: #0284c7;">${node.id}</span>
              <span style="background: ${bgColor}; color: #ffffff; padding: 1px 6px; border-radius: 3px; font-size: 9px; font-weight: 700;">
                ${statusText}
              </span>
            </div>
            <div><strong>Station:</strong> ${node.name}</div>
            <div><strong>Sector:</strong> ${node.sector} (${node.elevationMeters}m elev)</div>
            <div><strong>Gateway:</strong> <span style="font-family: monospace;">${node.gatewayId || 'None'}</span></div>
            <div style="border-top: 1px solid rgba(100, 116, 139, 0.25); margin-top: 6px; padding-top: 6px; font-family: ui-monospace, monospace; font-size: 10px;">
              <div>Temp / Humidity: <strong>${tempStr}</strong> / <strong>${humStr}</strong></div>
              <div>Smoke: <strong>${smokeStr}</strong></div>
              <div style="color: ${latest?.flameDetected ? '#ef4444' : '#10b981'}; font-weight: 700;">Flame: ${flameStr}</div>
              <div>LoRa Link: <strong>${rssiStr}</strong> (SNR: ${snrStr})</div>
              <div>Packet: <strong>${seqStr}</strong> | Recv: ${lastRecv}</div>
            </div>
            <div style="font-family: monospace; font-size: 9px; opacity: 0.7; margin-top: 5px; border-top: 1px dashed rgba(100, 116, 139, 0.3); padding-top: 4px;">
              GPS: ${rawLat.toFixed(5)}°, ${rawLng.toFixed(5)}°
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
            color: '#ef4444',
            fillColor: '#ef4444',
            fillOpacity: 0.15,
            radius: 300,
            weight: 1.5,
            dashArray: '4, 4',
          }).addTo(group);
        }
      });

      // Initial fit bounds only once on load
      if (!hasFittedInitialBoundsRef.current && allCoordinates.length > 0 && mapInstanceRef.current) {
        const bounds = L.latLngBounds(allCoordinates);
        mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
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

        const marker = markersMapRef.current.get(selectedNodeId);
        if (marker) {
          setTimeout(() => {
            if (marker.openPopup) marker.openPopup();
          }, 750);
        }
      }
    }
  }, [selectedNodeId, nodes]);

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
      mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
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
    <div className="relative w-full h-full min-h-[300px] bg-slate-200 dark:bg-[#090d16] overflow-hidden select-none">
      {/* Map DOM Canvas */}
      <div
        ref={mapContainerRef}
        className="w-full h-full z-0"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Top Left: 3-Way Tactical Basemap Switcher (Adaptive Day/Night Glass HUD) */}
      <div className="absolute top-3 left-3 z-10 bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 rounded-md p-0.5 flex items-center gap-0.5 text-xs font-medium shadow-md">
        <button
          onClick={() => switchLayer('dark')}
          className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 ${
            activeLayer === 'dark'
              ? 'bg-slate-200 dark:bg-slate-800 text-sky-700 dark:text-sky-300 font-semibold shadow-xs border border-sky-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50'
          }`}
          title="Dark Tactical Canvas (Night Operations)"
        >
          <Moon className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>Night Ops</span>
        </button>

        <button
          onClick={() => switchLayer('topo')}
          className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 ${
            activeLayer === 'topo'
              ? 'bg-slate-200 dark:bg-slate-800 text-amber-700 dark:text-amber-300 font-semibold shadow-xs border border-amber-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50'
          }`}
          title="Esri World Topographic Map"
        >
          <MapIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Topo</span>
        </button>

        <button
          onClick={() => switchLayer('satellite')}
          className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 ${
            activeLayer === 'satellite'
              ? 'bg-slate-200 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-semibold shadow-xs border border-emerald-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50'
          }`}
          title="High-Resolution Satellite Imagery"
        >
          <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Satellite</span>
        </button>
      </div>

      {/* Top Right: Zoom & Center Fleet Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 rounded-md flex flex-col overflow-hidden text-slate-700 dark:text-slate-300 shadow-md">
          <button
            onClick={handleZoomIn}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 transition-colors"
            title="Zoom In"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            title="Zoom Out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleCenterFleet}
          className="p-2 rounded-md bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-md"
          title="Center map on all fleet hardware"
          aria-label="Fit all fleet devices"
        >
          <Crosshair className="w-4 h-4 text-sky-600 dark:text-sky-400" />
        </button>
      </div>

      {/* Bottom Left: Tactical GIS Map Legend (Collapsible Day/Night HUD) */}
      <div className="absolute bottom-3 left-3 z-10 bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 rounded-md text-[11px] text-slate-800 dark:text-slate-200 shadow-md overflow-hidden transition-all">
        <div 
          onClick={() => setIsLegendExpanded(!isLegendExpanded)}
          className="px-2.5 py-1.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/60 select-none"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <Layers className="w-3 h-3 text-sky-500 dark:text-sky-400" />
            <span>Map Legend</span>
          </div>
          {isLegendExpanded ? (
            <ChevronDown className="w-3 h-3 text-slate-400 dark:text-slate-500" />
          ) : (
            <ChevronUp className="w-3 h-3 text-slate-400 dark:text-slate-500" />
          )}
        </div>

        {isLegendExpanded && (
          <div className="px-3 pb-2.5 pt-1 space-y-1.5 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-xs shadow-emerald-500/50" />
              <span className="text-slate-700 dark:text-slate-300">Online (Reporting)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block shadow-xs shadow-amber-500/50" />
              <span className="text-slate-700 dark:text-slate-300">Warning / Stale Link</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block animate-pulse shadow-xs shadow-red-500/50" />
              <span className="font-semibold text-red-600 dark:text-red-400">Active Fire Alert</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500 inline-block" />
              <span className="text-slate-600 dark:text-slate-400">Standby / Awaiting</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 border border-sky-400 inline-block" />
              <span className="text-sky-700 dark:text-sky-300 font-medium">LoRa Base Gateway</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Center: Real-time Cursor Coordinates & Zoom Meter */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 hidden md:flex items-center gap-3 bg-slate-900/90 dark:bg-slate-950/90 backdrop-blur-md text-slate-300 border border-slate-700 dark:border-slate-800 px-3.5 py-1 rounded-full font-mono text-[11px] shadow-lg">
        <div className="flex items-center gap-1">
          <span className="text-slate-400 dark:text-slate-500">LAT</span>
          <span className="text-white font-medium tabular-nums">
            {cursorCoords ? cursorCoords.lat.toFixed(5) : '37.75000'}°
          </span>
        </div>
        <span className="text-slate-600 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1">
          <span className="text-slate-400 dark:text-slate-500">LON</span>
          <span className="text-white font-medium tabular-nums">
            {cursorCoords ? cursorCoords.lng.toFixed(5) : '-119.53000'}°
          </span>
        </div>
        <span className="text-slate-600 dark:text-slate-700">|</span>
        <div className="flex items-center gap-1">
          <span className="text-slate-400 dark:text-slate-500">ZOOM</span>
          <span className="text-sky-400 font-semibold tabular-nums">{currentZoom}</span>
        </div>
      </div>
    </div>
  );
}
