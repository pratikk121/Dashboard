'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Radio, 
  Cpu, 
  Server, 
  Plus, 
  Edit2, 
  Trash2, 
  RefreshCw, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  Layers, 
  X, 
  ChevronRight,
  Info
} from 'lucide-react';
import { 
  GatewayWithNodes, 
  EdgeNode, 
  NodeStatus 
} from '@/lib/types';

interface DeviceManagementProps {
  onDataChanged?: () => void;
}

export function DeviceManagement({ onDataChanged }: DeviceManagementProps) {
  const [gateways, setGateways] = useState<GatewayWithNodes[]>([]);
  const [nodes, setNodes] = useState<EdgeNode[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // View toggling: 'hierarchy' | 'gateways' | 'nodes'
  const [viewMode, setViewMode] = useState<'hierarchy' | 'gateways' | 'nodes'>('hierarchy');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal states
  const [showAddGatewayModal, setShowAddGatewayModal] = useState<boolean>(false);
  const [editingGateway, setEditingGateway] = useState<GatewayWithNodes | null>(null);
  const [deletingGatewayId, setDeletingGatewayId] = useState<string | null>(null);

  const [showAddNodeModal, setShowAddNodeModal] = useState<boolean>(false);
  const [preselectedGatewayId, setPreselectedGatewayId] = useState<string>('');
  const [editingNode, setEditingNode] = useState<EdgeNode | null>(null);
  const [deletingNodeId, setDeletingNodeId] = useState<string | null>(null);

  // Form states - Gateway
  const [gwFormId, setGwFormId] = useState('');
  const [gwFormName, setGwFormName] = useState('');
  const [gwFormDesc, setGwFormDesc] = useState('');
  const [gwFormLoc, setGwFormLoc] = useState('');
  const [gwFormLat, setGwFormLat] = useState('37.7500');
  const [gwFormLng, setGwFormLng] = useState('-119.5300');
  const [gwFormStatus, setGwFormStatus] = useState<'ONLINE' | 'OFFLINE' | 'ACTIVE' | 'INACTIVE'>('ONLINE');
  const [gwSubmitting, setGwSubmitting] = useState(false);
  const [gwFormError, setGwFormError] = useState<string | null>(null);

  // Form states - Node
  const [nodeFormId, setNodeFormId] = useState('');
  const [nodeFormName, setNodeFormName] = useState('');
  const [nodeFormGwId, setNodeFormGwId] = useState('');
  const [nodeFormSector, setNodeFormSector] = useState('');
  const [nodeFormLat, setNodeFormLat] = useState('37.7500');
  const [nodeFormLng, setNodeFormLng] = useState('-119.5300');
  const [nodeFormElevation, setNodeFormElevation] = useState('1800');
  const [nodeFormStatus, setNodeFormStatus] = useState<NodeStatus>('REGISTERED');
  const [nodeSubmitting, setNodeSubmitting] = useState(false);
  const [nodeFormError, setNodeFormError] = useState<string | null>(null);

  // Fetch all gateways and nodes
  const fetchDevices = useCallback(async () => {
    setIsLoading(true);
    try {
      const [gwRes, nodesRes] = await Promise.all([
        fetch('/api/gateways'),
        fetch('/api/nodes'),
      ]);

      const gwData = await gwRes.json();
      const nodesData = await nodesRes.json();

      if (gwData.gateways) {
        setGateways(gwData.gateways);
      }
      if (nodesData.nodes) {
        setNodes(nodesData.nodes);
      }
    } catch (err: any) {
      console.error('Failed to load device inventory:', err);
      setStatusMessage({
        type: 'error',
        text: 'Failed to connect to backend device registry. Check server logs.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const loadInitial = async () => {
      try {
        const [gwRes, nodesRes] = await Promise.all([
          fetch('/api/gateways'),
          fetch('/api/nodes'),
        ]);

        const gwData = await gwRes.json();
        const nodesData = await nodesRes.json();

        if (ignore) return;

        if (gwData.gateways) setGateways(gwData.gateways);
        if (nodesData.nodes) setNodes(nodesData.nodes);
      } catch (err: any) {
        if (!ignore) {
          console.error('Failed to load device inventory:', err);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    };

    loadInitial();
    return () => {
      ignore = true;
    };
  }, []);

  // Flash message dismissal
  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => {
      setStatusMessage(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  // Reset Gateway Form
  const resetGatewayForm = () => {
    setGwFormId('');
    setGwFormName('');
    setGwFormDesc('');
    setGwFormLoc('');
    setGwFormLat('37.7500');
    setGwFormLng('-119.5300');
    setGwFormStatus('ONLINE');
    setGwFormError(null);
  };

  // Open Add Gateway Modal
  const handleOpenAddGateway = () => {
    resetGatewayForm();
    setShowAddGatewayModal(true);
  };

  // Open Edit Gateway Modal
  const handleOpenEditGateway = (gw: GatewayWithNodes) => {
    setEditingGateway(gw);
    setGwFormId(gw.gateway_id);
    setGwFormName(gw.name);
    setGwFormDesc(gw.description || '');
    setGwFormLoc(gw.location || '');
    setGwFormLat(gw.latitude !== null ? String(gw.latitude) : '37.7500');
    setGwFormLng(gw.longitude !== null ? String(gw.longitude) : '-119.5300');
    setGwFormStatus((gw.status as any) || 'ONLINE');
    setGwFormError(null);
  };

  // Submit Gateway (Create or Update)
  const handleSubmitGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    setGwFormError(null);

    const isEdit = !!editingGateway;
    const cleanId = gwFormId.trim().toUpperCase();
    const cleanName = gwFormName.trim();

    if (!cleanId) {
      setGwFormError('Gateway ID is required (e.g. GW-DESK-01).');
      return;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(cleanId)) {
      setGwFormError('Gateway ID may only contain letters, numbers, hyphens, and underscores.');
      return;
    }
    if (!cleanName) {
      setGwFormError('Gateway Name is required.');
      return;
    }

    const lat = parseFloat(gwFormLat);
    const lng = parseFloat(gwFormLng);
    if (isNaN(lat) || lat < -90 || lat > 90) {
      setGwFormError('Latitude must be a valid number between -90 and 90.');
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      setGwFormError('Longitude must be a valid number between -180 and 180.');
      return;
    }

    setGwSubmitting(true);
    try {
      if (isEdit) {
        const res = await fetch('/api/gateways', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gateway_id: cleanId,
            name: cleanName,
            description: gwFormDesc.trim() || null,
            location: gwFormLoc.trim() || null,
            latitude: lat,
            longitude: lng,
            status: gwFormStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Failed to update gateway.');
        }

        setStatusMessage({
          type: 'success',
          text: `Gateway '${cleanId}' successfully updated.`,
        });
        setEditingGateway(null);
      } else {
        const res = await fetch('/api/gateways', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gateway_id: cleanId,
            name: cleanName,
            description: gwFormDesc.trim() || null,
            location: gwFormLoc.trim() || null,
            latitude: lat,
            longitude: lng,
            status: gwFormStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Failed to register gateway.');
        }

        setStatusMessage({
          type: 'success',
          text: `Gateway '${cleanId}' successfully registered.`,
        });
        setShowAddGatewayModal(false);
      }

      resetGatewayForm();
      await fetchDevices();
      onDataChanged?.();
    } catch (err: any) {
      setGwFormError(err.message || 'Error processing gateway.');
    } finally {
      setGwSubmitting(false);
    }
  };

  // Delete Gateway
  const handleDeleteGateway = async (gatewayId: string) => {
    try {
      const res = await fetch(`/api/gateways?gateway_id=${encodeURIComponent(gatewayId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to delete gateway.');
      }

      setStatusMessage({
        type: 'success',
        text: data.message || `Gateway '${gatewayId}' removed.`,
      });
      setDeletingGatewayId(null);
      await fetchDevices();
      onDataChanged?.();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to delete gateway.',
      });
    }
  };

  // Reset Node Form
  const resetNodeForm = (defaultGwId?: string) => {
    setNodeFormId('');
    setNodeFormName('');
    setNodeFormGwId(defaultGwId || (gateways[0]?.gateway_id ?? 'GW-DESK-01'));
    setNodeFormSector('Sector 4-A');
    setNodeFormLat('37.7500');
    setNodeFormLng('-119.5300');
    setNodeFormElevation('1800');
    setNodeFormStatus('REGISTERED');
    setNodeFormError(null);
  };

  // Open Add Node Modal
  const handleOpenAddNode = (preGwId?: string) => {
    const targetGw = preGwId || preselectedGatewayId || (gateways[0]?.gateway_id ?? 'GW-DESK-01');
    resetNodeForm(targetGw);
    setShowAddNodeModal(true);
  };

  // Open Edit Node Modal
  const handleOpenEditNode = (node: EdgeNode) => {
    setEditingNode(node);
    setNodeFormId(node.id);
    setNodeFormName(node.name);
    setNodeFormGwId(node.gatewayId || gateways[0]?.gateway_id || '');
    setNodeFormSector(node.sector);
    setNodeFormLat(String(node.latitude));
    setNodeFormLng(String(node.longitude));
    setNodeFormElevation(String(node.elevationMeters));
    setNodeFormStatus(node.status);
    setNodeFormError(null);
  };

  // Submit Node (Create or Update)
  const handleSubmitNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setNodeFormError(null);

    const isEdit = !!editingNode;
    const cleanId = nodeFormId.trim().toUpperCase();
    const cleanName = nodeFormName.trim();
    const cleanGwId = nodeFormGwId.trim();
    const cleanSector = nodeFormSector.trim();

    if (!cleanId) {
      setNodeFormError('Sensor Node ID is required (e.g. NODE-DEMO-01).');
      return;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(cleanId)) {
      setNodeFormError('Node ID may only contain letters, numbers, hyphens, and underscores.');
      return;
    }
    if (!cleanName) {
      setNodeFormError('Sensor Node Name is required.');
      return;
    }
    if (!cleanGwId) {
      setNodeFormError('Please select an assigned Gateway.');
      return;
    }
    if (!cleanSector) {
      setNodeFormError('Sector classification is required.');
      return;
    }

    const lat = parseFloat(nodeFormLat);
    const lng = parseFloat(nodeFormLng);
    const el = parseFloat(nodeFormElevation);

    if (isNaN(lat) || lat < -90 || lat > 90) {
      setNodeFormError('Latitude must be a valid number between -90 and 90.');
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      setNodeFormError('Longitude must be a valid number between -180 and 180.');
      return;
    }
    if (isNaN(el)) {
      setNodeFormError('Elevation must be a valid number.');
      return;
    }

    setNodeSubmitting(true);
    try {
      if (isEdit) {
        const res = await fetch('/api/nodes', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            node_id: cleanId,
            name: cleanName,
            gateway_id: cleanGwId,
            sector: cleanSector,
            latitude: lat,
            longitude: lng,
            elevation: el,
            status: nodeFormStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Failed to update sensor node.');
        }

        setStatusMessage({
          type: 'success',
          text: `Sensor Node '${cleanId}' successfully updated.`,
        });
        setEditingNode(null);
      } else {
        const res = await fetch('/api/nodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            node_id: cleanId,
            name: cleanName,
            gateway_id: cleanGwId,
            sector: cleanSector,
            latitude: lat,
            longitude: lng,
            elevation: el,
            status: nodeFormStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Failed to register sensor node.');
        }

        setStatusMessage({
          type: 'success',
          text: `Sensor Node '${cleanId}' registered and assigned to Gateway '${cleanGwId}'.`,
        });
        setShowAddNodeModal(false);
      }

      resetNodeForm();
      await fetchDevices();
      onDataChanged?.();
    } catch (err: any) {
      setNodeFormError(err.message || 'Error processing sensor node.');
    } finally {
      setNodeSubmitting(false);
    }
  };

  // Delete Sensor Node
  const handleDeleteNode = async (nodeId: string) => {
    try {
      const res = await fetch(`/api/nodes?node_id=${encodeURIComponent(nodeId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to delete sensor node.');
      }

      setStatusMessage({
        type: 'success',
        text: data.message || `Node '${nodeId}' deleted.`,
      });
      setDeletingNodeId(null);
      await fetchDevices();
      onDataChanged?.();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to delete sensor node.',
      });
    }
  };

  // Filtered lists based on search
  const filteredGateways = useMemo(() => {
    if (!searchQuery.trim()) return gateways;
    const q = searchQuery.toLowerCase();
    return gateways.filter((g) =>
      g.gateway_id.toLowerCase().includes(q) ||
      g.name.toLowerCase().includes(q) ||
      (g.location && g.location.toLowerCase().includes(q))
    );
  }, [gateways, searchQuery]);

  const filteredNodes = useMemo(() => {
    if (!searchQuery.trim()) return nodes;
    const q = searchQuery.toLowerCase();
    return nodes.filter((n) =>
      n.id.toLowerCase().includes(q) ||
      n.name.toLowerCase().includes(q) ||
      n.sector.toLowerCase().includes(q) ||
      (n.gatewayId && n.gatewayId.toLowerCase().includes(q))
    );
  }, [nodes, searchQuery]);

  // Status badge styling helper
  const getNodeStatusBadge = (status: NodeStatus) => {
    switch (status) {
      case 'ONLINE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'WARNING':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'CRITICAL':
        return 'bg-red-50 text-red-700 border-red-200 animate-pulse';
      case 'REGISTERED':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'OFFLINE':
        return 'bg-slate-100 text-slate-600 border-slate-200';
      case 'INACTIVE':
      default:
        return 'bg-slate-100 text-slate-500 border-slate-200';
    }
  };

  const getGatewayStatusBadge = (status: string) => {
    const s = status.toUpperCase();
    if (s === 'ONLINE' || s === 'ACTIVE') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (s === 'OFFLINE') {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-4">
      {/* Top Banner & Title Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                <Server className="w-4 h-4" />
              </span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                Device Directory
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Manage base-station ESP32 LoRa Gateways and remote edge Sensor Nodes.
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1 rounded bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500 font-medium">Gateways:</span>{' '}
              <span className="text-slate-900 font-semibold font-mono">{gateways.length}</span>
            </div>
            <div className="px-3 py-1 rounded bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500 font-medium">Sensor Nodes:</span>{' '}
              <span className="text-slate-900 font-semibold font-mono">{nodes.length}</span>
            </div>
            <div className="px-3 py-1 rounded bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500 font-medium">Active:</span>{' '}
              <span className="text-emerald-700 font-semibold font-mono">
                {nodes.filter((n) => n.status === 'ONLINE' || n.status === 'WARNING' || n.status === 'CRITICAL').length}
              </span>
            </div>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {statusMessage && (
          <div className={`mt-4 p-3 rounded border text-xs flex items-center justify-between transition-all ${
            statusMessage.type === 'success' 
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
              : statusMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}>
            <div className="flex items-center gap-2">
              {statusMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
              {statusMessage.type === 'error' && <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />}
              {statusMessage.type === 'info' && <Info className="w-4 h-4 text-sky-600 shrink-0" />}
              <span className="font-medium">{statusMessage.text}</span>
            </div>
            <button 
              onClick={() => setStatusMessage(null)}
              className="p-1 text-slate-400 hover:text-slate-700"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Control Bar: View Switcher, Search, Action Buttons */}
      <div className="bg-white border border-slate-200 rounded-md p-3 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Buttons */}
          <div className="bg-slate-100 p-0.5 rounded border border-slate-200 flex items-center gap-0.5">
            <button
              id="view-tab-hierarchy"
              onClick={() => setViewMode('hierarchy')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                viewMode === 'hierarchy'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>Topology Hierarchy</span>
            </button>

            <button
              id="view-tab-gateways"
              onClick={() => setViewMode('gateways')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                viewMode === 'gateways'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-slate-500" />
              <span>Gateways ({gateways.length})</span>
            </button>

            <button
              id="view-tab-nodes"
              onClick={() => setViewMode('nodes')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                viewMode === 'nodes'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-slate-500" />
              <span>Sensor Nodes ({nodes.length})</span>
            </button>
          </div>

          {/* Search Filter */}
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search devices, IDs, sectors..."
              className="w-full pl-8 pr-3 py-1.5 rounded bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400"
            />
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-refresh-devices"
            onClick={fetchDevices}
            disabled={isLoading}
            title="Refresh device lists from database"
            className="p-1.5 rounded bg-white hover:bg-slate-50 text-slate-600 text-xs transition-colors border border-slate-300 disabled:opacity-50"
            aria-label="Refresh devices"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-slate-900' : ''}`} />
          </button>

          <button
            id="btn-add-gateway"
            onClick={handleOpenAddGateway}
            className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 text-slate-600" />
            <span>Add Gateway</span>
          </button>

          <button
            id="btn-add-sensor-node"
            onClick={() => handleOpenAddNode()}
            className="px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sensor Node</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: TOPOLOGY HIERARCHY TREE */}
      {viewMode === 'hierarchy' && (
        <div className="space-y-4">
          {isLoading && gateways.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-md">
              <RefreshCw className="w-5 h-5 text-slate-600 animate-spin mx-auto mb-2" />
              <span>Loading hardware topology...</span>
            </div>
          ) : filteredGateways.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-md">
              <Server className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <div className="font-medium text-slate-700">No gateways found.</div>
              <p className="mt-1 text-slate-500">
                Connect a physical gateway via USB serial and register it to start receiving LoRa telemetry.
              </p>
              <button
                onClick={handleOpenAddGateway}
                className="mt-3 px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Register First Gateway</span>
              </button>
            </div>
          ) : (
            filteredGateways.map((gw) => {
              const assignedNodes = nodes.filter((n) => n.gatewayId === gw.gateway_id);
              const displayNodes = searchQuery 
                ? assignedNodes.filter((n) => 
                    n.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    n.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    n.sector.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                : assignedNodes;

              return (
                <div 
                  key={gw.gateway_id} 
                  id={`gateway-card-${gw.gateway_id}`}
                  className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs hover:border-slate-300 transition-colors"
                >
                  {/* Gateway Header Row */}
                  <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start md:items-center gap-3">
                      <div className="p-2 rounded bg-white text-slate-700 border border-slate-200 shrink-0">
                        <Radio className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                            {gw.gateway_id}
                          </span>
                          <h3 className="font-semibold text-slate-900 text-sm">{gw.name}</h3>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${getGatewayStatusBadge(gw.status)}`}>
                            {gw.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white text-slate-600 text-[10px] border border-slate-200">
                            {assignedNodes.length} Node{assignedNodes.length === 1 ? '' : 's'} Assigned
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {gw.location && <span>Location: <strong className="text-slate-700 font-normal">{gw.location}</strong></span>}
                          {gw.latitude !== null && gw.longitude !== null && (
                            <span className="font-mono text-[11px] text-slate-500">
                              GPS: {gw.latitude.toFixed(4)}, {gw.longitude.toFixed(4)}
                            </span>
                          )}
                          {gw.description && <span className="text-slate-400 italic">“{gw.description}”</span>}
                        </div>
                      </div>
                    </div>

                    {/* Gateway Actions */}
                    <div className="flex items-center gap-1.5 self-end md:self-center">
                      <button
                        id={`btn-add-node-to-${gw.gateway_id}`}
                        onClick={() => handleOpenAddNode(gw.gateway_id)}
                        className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-300 transition-colors flex items-center gap-1"
                        title="Add a sensor node directly to this gateway"
                      >
                        <Plus className="w-3 h-3 text-slate-500" />
                        <span>Add Node</span>
                      </button>

                      <button
                        id={`btn-edit-gw-${gw.gateway_id}`}
                        onClick={() => handleOpenEditGateway(gw)}
                        className="p-1.5 rounded bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors border border-slate-300"
                        title="Edit gateway configuration"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        id={`btn-delete-gw-${gw.gateway_id}`}
                        onClick={() => setDeletingGatewayId(gw.gateway_id)}
                        className="p-1.5 rounded bg-white hover:bg-red-50 text-slate-500 hover:text-red-700 transition-colors border border-slate-300"
                        title="Delete or deactivate gateway"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Assigned Sensor Nodes Sub-List */}
                  <div className="p-4 bg-white">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-3 flex items-center gap-1.5">
                      <ChevronRight className="w-3 h-3 text-slate-400" />
                      <span>Assigned Edge Sensor Nodes ({displayNodes.length})</span>
                    </div>

                    {displayNodes.length === 0 ? (
                      <div className="p-4 rounded border border-dashed border-slate-200 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                        <span>No sensor nodes assigned to gateway {gw.gateway_id}.</span>
                        <button
                          onClick={() => handleOpenAddNode(gw.gateway_id)}
                          className="px-2.5 py-1 rounded bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 border border-slate-200"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Register Node for {gw.gateway_id}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {displayNodes.map((node) => (
                          <div
                            key={node.id}
                            id={`node-card-${node.id}`}
                            className="p-3 rounded border border-slate-200 bg-slate-50/50 hover:border-slate-300 transition-colors flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="font-mono text-xs font-bold text-slate-800 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                    {node.id}
                                  </span>
                                  <span className="text-xs font-medium text-slate-900 truncate">
                                    {node.name}
                                  </span>
                                </div>
                                <span className={`px-1.5 py-0.2 rounded text-[10px] uppercase font-semibold border shrink-0 ${getNodeStatusBadge(node.status)}`}>
                                  {node.status}
                                </span>
                              </div>

                              <div className="mt-2 text-xs text-slate-600 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-500">Sector:</span>
                                  <span className="text-slate-800 font-medium">{node.sector}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-500">Elevation:</span>
                                  <span className="text-slate-700 font-mono">{node.elevationMeters}m</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-500">Battery:</span>
                                  <span className="text-slate-800 font-mono">
                                    {node.batteryPercentage !== null ? `${node.batteryPercentage}%` : 'N/A'}
                                    {node.batteryVoltage !== null ? ` (${node.batteryVoltage.toFixed(2)}V)` : ''}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-500">Last Telemetry:</span>
                                  <span className="text-slate-600 font-mono text-[11px]">
                                    {node.lastTelemetryAt 
                                      ? new Date(node.lastTelemetryAt).toLocaleTimeString() 
                                      : 'Never seen'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Node Action Buttons */}
                            <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-1.5">
                              <button
                                id={`btn-edit-node-${node.id}`}
                                onClick={() => handleOpenEditNode(node)}
                                className="px-2 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors border border-slate-300 flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                id={`btn-delete-node-${node.id}`}
                                onClick={() => setDeletingNodeId(node.id)}
                                className="px-2 py-1 rounded bg-white hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-medium transition-colors border border-slate-300 flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 2: TABULAR GATEWAYS */}
      {viewMode === 'gateways' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
          <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs uppercase font-semibold text-slate-700">
              Registered LoRa Gateways ({filteredGateways.length})
            </h3>
            <button
              onClick={handleOpenAddGateway}
              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>New Gateway</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Gateway ID</th>
                  <th className="py-2.5 px-4 font-semibold">Name</th>
                  <th className="py-2.5 px-4 font-semibold">Location</th>
                  <th className="py-2.5 px-4 font-semibold">Coordinates</th>
                  <th className="py-2.5 px-4 font-semibold">Assigned Nodes</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredGateways.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No gateways found.
                    </td>
                  </tr>
                ) : (
                  filteredGateways.map((gw) => {
                    const nodeCount = nodes.filter((n) => n.gatewayId === gw.gateway_id).length;
                    return (
                      <tr key={gw.gateway_id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-bold font-mono text-slate-900">{gw.gateway_id}</td>
                        <td className="py-3 px-4 text-slate-900 font-medium">{gw.name}</td>
                        <td className="py-3 px-4 text-slate-600">{gw.location || '—'}</td>
                        <td className="py-3 px-4 text-slate-600 font-mono">
                          {gw.latitude !== null && gw.longitude !== null 
                            ? `${gw.latitude.toFixed(4)}, ${gw.longitude.toFixed(4)}` 
                            : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] border border-slate-200">
                            {nodeCount} Node{nodeCount === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold border ${getGatewayStatusBadge(gw.status)}`}>
                            {gw.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEditGateway(gw)}
                              className="p-1 rounded hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                              title="Edit"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingGatewayId(gw.gateway_id)}
                              className="p-1 rounded hover:bg-red-50 text-slate-500 hover:text-red-700"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: TABULAR SENSOR NODES */}
      {viewMode === 'nodes' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
          <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs uppercase font-semibold text-slate-700">
              Registered Sensor Nodes ({filteredNodes.length})
            </h3>
            <button
              onClick={() => handleOpenAddNode()}
              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>New Sensor Node</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Node ID</th>
                  <th className="py-2.5 px-4 font-semibold">Name</th>
                  <th className="py-2.5 px-4 font-semibold">Gateway</th>
                  <th className="py-2.5 px-4 font-semibold">Sector</th>
                  <th className="py-2.5 px-4 font-semibold">Coordinates</th>
                  <th className="py-2.5 px-4 font-semibold">Elevation</th>
                  <th className="py-2.5 px-4 font-semibold">Battery</th>
                  <th className="py-2.5 px-4 font-semibold">Last Seen</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredNodes.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      No sensor nodes found.
                    </td>
                  </tr>
                ) : (
                  filteredNodes.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-bold font-mono text-slate-900">{n.id}</td>
                      <td className="py-3 px-4 text-slate-900 font-medium">{n.name}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">{n.gatewayId || '—'}</td>
                      <td className="py-3 px-4 text-slate-700">{n.sector}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono">{n.latitude.toFixed(4)}, {n.longitude.toFixed(4)}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono">{n.elevationMeters}m</td>
                      <td className="py-3 px-4">
                        {n.batteryPercentage !== null ? (
                          <span className="text-emerald-700 font-mono font-medium">{n.batteryPercentage}%</span>
                        ) : (
                          <span className="text-slate-400">N/A</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">
                        {n.lastTelemetryAt ? new Date(n.lastTelemetryAt).toLocaleTimeString() : 'Never seen'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold border ${getNodeStatusBadge(n.status)}`}>
                          {n.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditNode(n)}
                            className="p-1 rounded hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingNodeId(n.id)}
                            className="p-1 rounded hover:bg-red-50 text-slate-500 hover:text-red-700"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT GATEWAY                                */}
      {/* ========================================================= */}
      {(showAddGatewayModal || editingGateway) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-slate-700" />
                <h3 className="font-semibold text-sm text-slate-900">
                  {editingGateway ? `Edit Gateway [${editingGateway.gateway_id}]` : 'Register Physical Gateway'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowAddGatewayModal(false);
                  setEditingGateway(null);
                  resetGatewayForm();
                }}
                className="text-slate-400 hover:text-slate-700 p-1"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {gwFormError && (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{gwFormError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitGateway} className="space-y-3 text-xs text-slate-700">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Gateway ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="input-gateway-id"
                  disabled={!!editingGateway}
                  value={gwFormId}
                  onChange={(e) => setGwFormId(e.target.value.toUpperCase())}
                  placeholder="e.g. GW-DESK-01"
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400 disabled:opacity-50 disabled:bg-slate-100 uppercase"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1 font-sans">
                  Unique hardware identifier (e.g. GW-DESK-01, GW-DEMO-02). Alphanumeric, hyphens, underscores.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Gateway Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="input-gateway-name"
                  value={gwFormName}
                  onChange={(e) => setGwFormName(e.target.value)}
                  placeholder="e.g. Command Post Gateway"
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Physical Location</label>
                  <input
                    type="text"
                    id="input-gateway-location"
                    value={gwFormLoc}
                    onChange={(e) => setGwFormLoc(e.target.value)}
                    placeholder="e.g. Monitoring Desk Alpha"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Status</label>
                  <select
                    id="input-gateway-status"
                    value={gwFormStatus}
                    onChange={(e) => setGwFormStatus(e.target.value as any)}
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  >
                    <option value="ONLINE">ONLINE</option>
                    <option value="OFFLINE">OFFLINE</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    id="input-gateway-latitude"
                    value={gwFormLat}
                    onChange={(e) => setGwFormLat(e.target.value)}
                    placeholder="37.7500"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    id="input-gateway-longitude"
                    value={gwFormLng}
                    onChange={(e) => setGwFormLng(e.target.value)}
                    placeholder="-119.5300"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Description / Notes</label>
                <textarea
                  id="input-gateway-description"
                  rows={2}
                  value={gwFormDesc}
                  onChange={(e) => setGwFormDesc(e.target.value)}
                  placeholder="Optional technical notes (baud rate, antenna, physical port)..."
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddGatewayModal(false);
                    setEditingGateway(null);
                    resetGatewayForm();
                  }}
                  className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-submit-gateway"
                  disabled={gwSubmitting}
                  className="px-4 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs shadow-xs disabled:opacity-50 flex items-center gap-1"
                >
                  {gwSubmitting && <RefreshCw className="w-3 h-3 animate-spin" />}
                  <span>{editingGateway ? 'Save Gateway Changes' : 'Register Gateway'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT SENSOR NODE                             */}
      {/* ========================================================= */}
      {(showAddNodeModal || editingNode) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-slate-700" />
                <h3 className="font-semibold text-sm text-slate-900">
                  {editingNode ? `Edit Sensor Node [${editingNode.id}]` : 'Register Physical Sensor Node'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowAddNodeModal(false);
                  setEditingNode(null);
                  resetNodeForm();
                }}
                className="text-slate-400 hover:text-slate-700 p-1"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {nodeFormError && (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{nodeFormError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitNode} className="space-y-3 text-xs text-slate-700">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Sensor Node ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="input-node-id"
                  disabled={!!editingNode}
                  value={nodeFormId}
                  onChange={(e) => setNodeFormId(e.target.value.toUpperCase())}
                  placeholder="e.g. NODE-DEMO-01"
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400 disabled:opacity-50 disabled:bg-slate-100 uppercase"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1 font-sans">
                  Unique node identifier (e.g. NODE-DEMO-01, NODE-DEMO-02).
                </p>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Sensor Node Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="input-node-name"
                  value={nodeFormName}
                  onChange={(e) => setNodeFormName(e.target.value)}
                  placeholder="e.g. Ridge Sensor Node 1"
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  required
                />
              </div>

              {/* Dynamic Gateway Assignment Dropdown */}
              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  Assigned Gateway <span className="text-red-500">*</span>
                </label>
                <select
                  id="input-node-gateway"
                  value={nodeFormGwId}
                  onChange={(e) => setNodeFormGwId(e.target.value)}
                  className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  required
                >
                  {gateways.length === 0 ? (
                    <option value="">No gateways available</option>
                  ) : (
                    gateways.map((gw) => (
                      <option key={gw.gateway_id} value={gw.gateway_id}>
                        {gw.gateway_id} — {gw.name} ({gw.status})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">
                    Sector / Sub-Region <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="input-node-sector"
                    value={nodeFormSector}
                    onChange={(e) => setNodeFormSector(e.target.value)}
                    placeholder="e.g. Sector 4-A"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Initial Status</label>
                  <select
                    id="input-node-status"
                    value={nodeFormStatus}
                    onChange={(e) => setNodeFormStatus(e.target.value as NodeStatus)}
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-400"
                  >
                    <option value="REGISTERED">REGISTERED</option>
                    <option value="ONLINE">ONLINE</option>
                    <option value="WARNING">WARNING</option>
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="OFFLINE">OFFLINE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    id="input-node-latitude"
                    value={nodeFormLat}
                    onChange={(e) => setNodeFormLat(e.target.value)}
                    placeholder="37.7500"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    id="input-node-longitude"
                    value={nodeFormLng}
                    onChange={(e) => setNodeFormLng(e.target.value)}
                    placeholder="-119.5300"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Elevation (m)</label>
                  <input
                    type="number"
                    id="input-node-elevation"
                    value={nodeFormElevation}
                    onChange={(e) => setNodeFormElevation(e.target.value)}
                    placeholder="1800"
                    className="w-full p-2 rounded bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Telemetry status, battery voltage, and transmission timestamp will remain pending until first live telemetry arrives from this hardware ID.
                </span>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddNodeModal(false);
                    setEditingNode(null);
                    resetNodeForm();
                  }}
                  className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-submit-sensor-node"
                  disabled={nodeSubmitting}
                  className="px-4 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs shadow-xs disabled:opacity-50 flex items-center gap-1"
                >
                  {nodeSubmitting && <RefreshCw className="w-3 h-3 animate-spin" />}
                  <span>{editingNode ? 'Save Node Changes' : 'Register Sensor Node'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE CONFIRMATION - GATEWAY                      */}
      {/* ========================================================= */}
      {deletingGatewayId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-semibold text-sm text-slate-900">Delete Gateway Confirmation</h3>
            </div>
            <p className="text-xs text-slate-700">
              Are you sure you want to delete gateway <strong className="font-mono text-slate-900">{deletingGatewayId}</strong>?
            </p>
            <p className="text-[11px] text-slate-500">
              Note: Gateways with assigned sensor nodes cannot be deleted. If telemetry records reference this gateway, its status will be safely set to INACTIVE.
            </p>
            <div className="pt-2 flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setDeletingGatewayId(null)}
                className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete-gateway"
                onClick={() => handleDeleteGateway(deletingGatewayId)}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-medium shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE CONFIRMATION - SENSOR NODE                 */}
      {/* ========================================================= */}
      {deletingNodeId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-semibold text-sm text-slate-900">Delete Sensor Node Confirmation</h3>
            </div>
            <p className="text-xs text-slate-700">
              Are you sure you want to delete sensor node <strong className="font-mono text-slate-900">{deletingNodeId}</strong>?
            </p>
            <p className="text-[11px] text-slate-500">
              If this node has historical telemetry readings or incidents, its status will be safely marked as INACTIVE to preserve the historical audit trail.
            </p>
            <div className="pt-2 flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setDeletingNodeId(null)}
                className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete-node"
                onClick={() => handleDeleteNode(deletingNodeId)}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-medium shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
