import { getSupabaseServerClient } from '@/lib/supabase/server';
import { 
  EdgeNode, 
  TelemetryReading, 
  IncidentAlert, 
  IngestionPayload, 
  SystemStats,
  TelemetryRow,
  SensorNodeRow,
  IncidentRow,
  GatewayRow,
  GatewayWithNodes,
  GatewayInput,
  SensorNodeInput,
  NodeStatus,
  AlertStatus
} from '@/lib/types';
import { getStore, processIngestion as processInMemoryIngestion } from '@/lib/store';

// ==========================================
// PARSING HELPERS FOR SERIAL/LORA PAYLOADS
// ==========================================

export function parseLoRaPayload(payload: IngestionPayload): {
  nodeId: string;
  temperature: number;
  humidity: number;
  smokeAdc: number;
  flameDetected: boolean;
  flameRaw: number;
  rssi: number;
  snr: number;
  batteryVoltage: number | null;
  rawPayload: string;
  gatewayId: string;
  packetSequence?: number;
  deviceTimestamp?: string;
  gatewayReceiveTimestamp?: string;
} {
  let rawNodeId = String(payload.nodeId ?? 'NODE-DEMO-01').trim();
  if (rawNodeId === '1') rawNodeId = 'NODE-DEMO-01';
  if (rawNodeId === '2') rawNodeId = 'NODE-DEMO-02';
  let nodeId = rawNodeId;

  let temperature = payload.temperature ?? 24.0;
  let humidity = payload.humidity ?? 45.0;
  let smokeAdc = payload.smokeAdc ?? 1385;
  let flameDetected = payload.flameDetected ?? false;
  let flameRaw = payload.flameRaw ?? (flameDetected ? 42 : 220);
  let rssi = payload.rssi ?? -75.0;
  let snr = payload.snr ?? 8.0;
  let batteryVoltage = payload.batteryVoltage ?? 4.0;
  let gatewayId = (payload.gatewayId || 'GW-DESK-01').trim();
  let rawPayload = payload.rawPayload || '';

  // Parse raw UART string if provided: "NODE_ID,temp,hum,smokeADC,flameDetected"
  if (payload.rawPayload && typeof payload.rawPayload === 'string') {
    const cleaned = payload.rawPayload.trim();
    if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.node_id !== undefined || parsed.nodeId !== undefined) {
          const rawId = String(parsed.node_id ?? parsed.nodeId).trim();
          nodeId = rawId === '1' ? 'NODE-DEMO-01' : rawId === '2' ? 'NODE-DEMO-02' : rawId;
        }
        if (parsed.temp !== undefined || parsed.temperature !== undefined) {
          temperature = Number(parsed.temp ?? parsed.temperature);
        }
        if (parsed.humidity !== undefined || parsed.hum !== undefined) {
          humidity = Number(parsed.humidity ?? parsed.hum);
        }
        if (parsed.smoke_adc !== undefined || parsed.smokeAdc !== undefined) {
          smokeAdc = Number(parsed.smoke_adc ?? parsed.smokeAdc);
        }
        if (parsed.flame !== undefined || parsed.flame_detected !== undefined || parsed.flameDetected !== undefined) {
          flameDetected = Boolean(parsed.flame ?? parsed.flame_detected ?? parsed.flameDetected);
        }
        if (parsed.flame_raw !== undefined || parsed.flameRaw !== undefined) {
          flameRaw = Number(parsed.flame_raw ?? parsed.flameRaw);
        }
        if (parsed.rssi !== undefined) rssi = Number(parsed.rssi);
        if (parsed.snr !== undefined) snr = Number(parsed.snr);
        if (parsed.gateway_id !== undefined || parsed.gatewayId !== undefined) {
          gatewayId = String(parsed.gateway_id ?? parsed.gatewayId).trim();
        }
      } catch {
        // Fallback to CSV split
      }
    } else {
      const parts = cleaned.split(',').map((p) => p.trim());
      if (parts.length >= 5) {
        const rawId = parts[0];
        nodeId = rawId === '1' ? 'NODE-DEMO-01' : rawId === '2' ? 'NODE-DEMO-02' : rawId;
        const parsedTemp = parseFloat(parts[1]);
        const parsedHum = parseFloat(parts[2]);
        const parsedSmoke = parseInt(parts[3], 10);
        const parsedFlame = parseInt(parts[4], 10);

        if (!isNaN(parsedTemp)) temperature = parsedTemp;
        if (!isNaN(parsedHum)) humidity = parsedHum;
        if (!isNaN(parsedSmoke)) smokeAdc = parsedSmoke;
        if (!isNaN(parsedFlame)) {
          flameDetected = parsedFlame === 1;
          flameRaw = flameDetected ? 42 : 220;
        }
      }
    }
  }

  // Optical flame condition: flameRaw < 100 triggers flameDetected
  if (flameRaw < 100) {
    flameDetected = true;
  }

  if (!rawPayload) {
    rawPayload = `${nodeId},${temperature.toFixed(1)},${humidity.toFixed(1)},${smokeAdc},${flameDetected ? 1 : 0}`;
  }

  return {
    nodeId,
    temperature,
    humidity,
    smokeAdc,
    flameDetected,
    flameRaw,
    rssi,
    snr,
    batteryVoltage,
    rawPayload,
    gatewayId,
    packetSequence: payload.packetSequence,
    deviceTimestamp: payload.deviceTimestamp,
    gatewayReceiveTimestamp: payload.gatewayReceiveTimestamp,
  };
}

// ==========================================
// GATEWAY MANAGEMENT SERVICE METHODS
// ==========================================

/**
 * Retrieve all registered gateways with their associated sensor nodes.
 */
export async function getGateways(): Promise<{ gateways: GatewayWithNodes[] }> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    const gatewayRows = Array.from(store.gateways.values());
    const nodesList = Array.from(store.nodes.values());

    const result: GatewayWithNodes[] = gatewayRows.map((gw) => {
      const assignedNodes = nodesList.filter((n) => n.gatewayId === gw.gateway_id);
      return {
        ...gw,
        nodesCount: assignedNodes.length,
        nodes: assignedNodes,
      };
    });

    return { gateways: result };
  }

  try {
    const { data: gwRows, error: gwError } = await supabase
      .from('gateways')
      .select('*')
      .order('created_at', { ascending: true });

    if (gwError) throw gwError;

    // If gateways table is empty, seed initial GW-DESK-01
    if (!gwRows || gwRows.length === 0) {
      await supabase.from('gateways').insert({
        gateway_id: 'GW-DESK-01',
        name: 'Command Desk USB Gateway',
        description: 'Desk ESP32 Receiver running at 115200 baud',
        location: 'Monitoring Desk Alpha',
        latitude: 37.7500,
        longitude: -119.5300,
        status: 'ONLINE',
      });
    }

    const { data: refreshedRows } = await supabase
      .from('gateways')
      .select('*')
      .order('created_at', { ascending: true });

    // Fetch all nodes to group under gateways
    const { nodes } = await getSensorNodes();

    const gateways: GatewayWithNodes[] = ((refreshedRows || gwRows || []) as GatewayRow[]).map((gw) => {
      const assignedNodes = nodes.filter((n) => n.gatewayId === gw.gateway_id);
      return {
        ...gw,
        nodesCount: assignedNodes.length,
        nodes: assignedNodes,
      };
    });

    return { gateways };
  } catch (err) {
    console.warn('Fallback to local store gateways on error:', err);
    const store = getStore();
    const gatewayRows = Array.from(store.gateways.values());
    const nodesList = Array.from(store.nodes.values());

    return {
      gateways: gatewayRows.map((gw) => ({
        ...gw,
        nodesCount: nodesList.filter((n) => n.gatewayId === gw.gateway_id).length,
        nodes: nodesList.filter((n) => n.gatewayId === gw.gateway_id),
      })),
    };
  }
}

/**
 * Register a new physical gateway.
 */
export async function createGateway(input: GatewayInput): Promise<{
  success: boolean;
  gateway?: GatewayRow;
  error?: string;
}> {
  const gatewayId = input.gateway_id.trim().toUpperCase();
  const name = input.name.trim();

  // Server-side validation
  if (!gatewayId) return { success: false, error: 'Gateway ID is required.' };
  if (!/^[A-Za-z0-9_-]+$/.test(gatewayId)) {
    return { success: false, error: 'Gateway ID can only contain letters, numbers, hyphens, and underscores.' };
  }
  if (!name) return { success: false, error: 'Gateway name is required.' };

  const latitude = input.latitude !== undefined && input.latitude !== null ? Number(input.latitude) : null;
  const longitude = input.longitude !== undefined && input.longitude !== null ? Number(input.longitude) : null;

  if (latitude !== null && (isNaN(latitude) || latitude < -90 || latitude > 90)) {
    return { success: false, error: 'Latitude must be a valid number between -90 and 90.' };
  }
  if (longitude !== null && (isNaN(longitude) || longitude < -180 || longitude > 180)) {
    return { success: false, error: 'Longitude must be a valid number between -180 and 180.' };
  }

  const validStatuses = ['ONLINE', 'OFFLINE', 'ACTIVE', 'INACTIVE'];
  const status = input.status && validStatuses.includes(input.status.toUpperCase())
    ? input.status.toUpperCase()
    : 'ONLINE';

  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const store = getStore();
    if (store.gateways.has(gatewayId)) {
      return { success: false, error: `Gateway ID '${gatewayId}' is already registered.` };
    }
    const newGw: GatewayRow = {
      gateway_id: gatewayId,
      name,
      description: input.description?.trim() || null,
      location: input.location?.trim() || null,
      latitude,
      longitude,
      status,
      last_heartbeat: null,
      credential_hash: null,
      created_at: now,
      updated_at: now,
    };
    store.gateways.set(gatewayId, newGw);
    return { success: true, gateway: newGw };
  }

  try {
    // Check for existing duplicate gateway_id
    const { data: existing } = await supabase
      .from('gateways')
      .select('gateway_id')
      .eq('gateway_id', gatewayId)
      .maybeSingle();

    if (existing) {
      return { success: false, error: `Gateway ID '${gatewayId}' is already registered. Please choose a unique ID.` };
    }

    const { data: created, error } = await supabase
      .from('gateways')
      .insert({
        gateway_id: gatewayId,
        name,
        description: input.description?.trim() || null,
        location: input.location?.trim() || null,
        latitude,
        longitude,
        status,
        created_at: now,
        updated_at: now,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return { success: false, error: `Gateway ID '${gatewayId}' already exists in database.` };
      }
      throw error;
    }

    return { success: true, gateway: created as GatewayRow };
  } catch (err: any) {
    console.error('Failed to create gateway:', err);
    return { success: false, error: err.message || 'Database error creating gateway.' };
  }
}

/**
 * Edit an existing gateway.
 */
export async function updateGateway(
  gatewayId: string,
  input: Partial<GatewayInput>
): Promise<{ success: boolean; gateway?: GatewayRow; error?: string }> {
  const id = gatewayId.trim();
  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  const updateData: Record<string, any> = {
    updated_at: now,
  };

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Gateway name cannot be empty.' };
    updateData.name = trimmed;
  }
  if (input.description !== undefined) updateData.description = input.description?.trim() || null;
  if (input.location !== undefined) updateData.location = input.location?.trim() || null;
  if (input.latitude !== undefined) {
    const lat = input.latitude !== null ? Number(input.latitude) : null;
    if (lat !== null && (isNaN(lat) || lat < -90 || lat > 90)) {
      return { success: false, error: 'Latitude must be between -90 and 90.' };
    }
    updateData.latitude = lat;
  }
  if (input.longitude !== undefined) {
    const lng = input.longitude !== null ? Number(input.longitude) : null;
    if (lng !== null && (isNaN(lng) || lng < -180 || lng > 180)) {
      return { success: false, error: 'Longitude must be between -180 and 180.' };
    }
    updateData.longitude = lng;
  }
  if (input.status !== undefined) {
    const validStatuses = ['ONLINE', 'OFFLINE', 'ACTIVE', 'INACTIVE'];
    if (!validStatuses.includes(input.status.toUpperCase())) {
      return { success: false, error: 'Status must be ONLINE, OFFLINE, ACTIVE, or INACTIVE.' };
    }
    updateData.status = input.status.toUpperCase();
  }

  if (!supabase) {
    const store = getStore();
    const existing = store.gateways.get(id);
    if (!existing) return { success: false, error: `Gateway '${id}' not found.` };
    const updated = { ...existing, ...updateData };
    store.gateways.set(id, updated);
    return { success: true, gateway: updated };
  }

  try {
    const { data: updated, error } = await supabase
      .from('gateways')
      .update(updateData)
      .eq('gateway_id', id)
      .select()
      .single();

    if (error) throw error;
    if (!updated) return { success: false, error: `Gateway '${id}' not found.` };

    return { success: true, gateway: updated as GatewayRow };
  } catch (err: any) {
    console.error('Failed to update gateway:', err);
    return { success: false, error: err.message || 'Database error updating gateway.' };
  }
}

/**
 * Safe gateway deletion: Checks if sensor nodes are assigned.
 */
export async function deleteGateway(gatewayId: string): Promise<{
  success: boolean;
  action?: 'deleted' | 'deactivated';
  error?: string;
  message?: string;
}> {
  const id = gatewayId.trim();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    const assignedNodes = Array.from(store.nodes.values()).filter((n) => n.gatewayId === id);
    if (assignedNodes.length > 0) {
      return {
        success: false,
        error: `Cannot delete gateway '${id}'. There are ${assignedNodes.length} sensor node(s) assigned to it. Please reassign or remove them first.`,
      };
    }
    store.gateways.delete(id);
    return { success: true, action: 'deleted', message: `Gateway '${id}' removed.` };
  }

  try {
    // Check if any sensor nodes reference this gateway
    const { count: nodeCount } = await supabase
      .from('sensor_nodes')
      .select('*', { count: 'exact', head: true })
      .eq('gateway_id', id);

    if (nodeCount && nodeCount > 0) {
      return {
        success: false,
        error: `Cannot delete gateway '${id}'. There are ${nodeCount} sensor node(s) currently assigned to it. Please reassign them to another gateway first.`,
      };
    }

    // Check if telemetry records reference this gateway
    const { count: telemetryCount } = await supabase
      .from('telemetry')
      .select('*', { count: 'exact', head: true })
      .eq('gateway_id', id);

    if (telemetryCount && telemetryCount > 0) {
      // Historical telemetry exists: mark as INACTIVE rather than destroying referential records
      await supabase
        .from('gateways')
        .update({ status: 'INACTIVE', updated_at: new Date().toISOString() })
        .eq('gateway_id', id);

      return {
        success: true,
        action: 'deactivated',
        message: `Gateway '${id}' has ${telemetryCount} historical telemetry record(s). Marked status as INACTIVE to preserve log integrity.`,
      };
    }

    const { error: delError } = await supabase
      .from('gateways')
      .delete()
      .eq('gateway_id', id);

    if (delError) throw delError;

    return { success: true, action: 'deleted', message: `Gateway '${id}' successfully deleted.` };
  } catch (err: any) {
    console.error('Failed to delete gateway:', err);
    return { success: false, error: err.message || 'Database error deleting gateway.' };
  }
}

// ==========================================
// SENSOR NODE MANAGEMENT SERVICE METHODS
// ==========================================

/**
 * Register a new physical sensor node.
 */
export async function createSensorNode(input: SensorNodeInput): Promise<{
  success: boolean;
  node?: EdgeNode;
  error?: string;
}> {
  const nodeId = input.node_id.trim().toUpperCase();
  const name = input.name.trim();
  const gatewayId = input.gateway_id.trim();
  const sector = input.sector.trim();

  // Server-side validation
  if (!nodeId) return { success: false, error: 'Sensor Node ID is required.' };
  if (!/^[A-Za-z0-9_-]+$/.test(nodeId)) {
    return { success: false, error: 'Node ID can only contain letters, numbers, hyphens, and underscores.' };
  }
  if (!name) return { success: false, error: 'Sensor Node name is required.' };
  if (!gatewayId) return { success: false, error: 'Target Gateway is required.' };
  if (!sector) return { success: false, error: 'Sector classification is required.' };

  const latitude = input.latitude !== undefined && input.latitude !== null ? Number(input.latitude) : 37.7500;
  const longitude = input.longitude !== undefined && input.longitude !== null ? Number(input.longitude) : -119.5300;
  const elevation = input.elevation !== undefined && input.elevation !== null ? Number(input.elevation) : 1800;

  if (isNaN(latitude) || latitude < -90 || latitude > 90) {
    return { success: false, error: 'Latitude must be a valid number between -90 and 90.' };
  }
  if (isNaN(longitude) || longitude < -180 || longitude > 180) {
    return { success: false, error: 'Longitude must be a valid number between -180 and 180.' };
  }

  const validStatuses: NodeStatus[] = ['REGISTERED', 'ONLINE', 'WARNING', 'CRITICAL', 'OFFLINE', 'INACTIVE'];
  const status: NodeStatus = input.status && validStatuses.includes(input.status)
    ? input.status
    : 'REGISTERED'; // Initial neutral state until first real telemetry arrives

  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const store = getStore();
    if (store.nodes.has(nodeId)) {
      return { success: false, error: `Sensor Node ID '${nodeId}' is already registered.` };
    }
    if (!store.gateways.has(gatewayId)) {
      return { success: false, error: `Gateway '${gatewayId}' does not exist.` };
    }

    const newNode: EdgeNode = {
      id: nodeId,
      nodeKey: nodeId,
      name,
      gatewayId,
      sector,
      latitude,
      longitude,
      elevationMeters: elevation,
      status,
      batteryVoltage: null,
      batteryPercentage: null,
      lastTelemetryAt: null,
      firmwareVersion: 'v1.4.2-lora433',
    };
    store.nodes.set(nodeId, newNode);
    return { success: true, node: newNode };
  }

  try {
    // 1. Verify Gateway exists
    const { data: gw } = await supabase
      .from('gateways')
      .select('gateway_id')
      .eq('gateway_id', gatewayId)
      .maybeSingle();

    if (!gw) {
      return { success: false, error: `Assigned Gateway '${gatewayId}' not found. Please select an existing gateway.` };
    }

    // 2. Verify duplicate Node ID
    const { data: existingNode } = await supabase
      .from('sensor_nodes')
      .select('node_id')
      .eq('node_id', nodeId)
      .maybeSingle();

    if (existingNode) {
      return { success: false, error: `Sensor Node ID '${nodeId}' is already registered. Please enter a unique Node ID.` };
    }

    // 3. Insert Node (Battery and last_telemetry are NULL until real packet arrives)
    const { data: created, error } = await supabase
      .from('sensor_nodes')
      .insert({
        node_id: nodeId,
        name,
        gateway_id: gatewayId,
        latitude,
        longitude,
        elevation,
        sector,
        status,
        battery_voltage: null,
        battery_percentage: null,
        last_telemetry_at: null,
        created_at: now,
        updated_at: now,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return { success: false, error: `Sensor Node ID '${nodeId}' already exists in database.` };
      }
      throw error;
    }

    const nodeRow = created as SensorNodeRow;
    const edgeNode: EdgeNode = {
      id: nodeRow.node_id,
      nodeKey: nodeRow.node_id,
      name: nodeRow.name,
      gatewayId: nodeRow.gateway_id,
      sector: nodeRow.sector,
      latitude: Number(nodeRow.latitude),
      longitude: Number(nodeRow.longitude),
      elevationMeters: Number(nodeRow.elevation),
      status: nodeRow.status,
      batteryVoltage: null,
      batteryPercentage: null,
      lastTelemetryAt: null,
      firmwareVersion: 'v1.4.2-lora433',
    };

    return { success: true, node: edgeNode };
  } catch (err: any) {
    console.error('Failed to create sensor node:', err);
    return { success: false, error: err.message || 'Database error creating sensor node.' };
  }
}

/**
 * Edit an existing sensor node (change name, gateway assignment, sector, coordinates, elevation, status).
 */
export async function updateSensorNode(
  nodeId: string,
  input: Partial<SensorNodeInput>
): Promise<{ success: boolean; node?: EdgeNode; error?: string }> {
  const id = nodeId.trim();
  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  const updateData: Record<string, any> = {
    updated_at: now,
  };

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) return { success: false, error: 'Node name cannot be empty.' };
    updateData.name = trimmed;
  }
  if (input.sector !== undefined) {
    const trimmed = input.sector.trim();
    if (!trimmed) return { success: false, error: 'Sector cannot be empty.' };
    updateData.sector = trimmed;
  }
  if (input.gateway_id !== undefined) {
    const gwId = input.gateway_id.trim();
    if (!gwId) return { success: false, error: 'Gateway ID cannot be empty.' };
    updateData.gateway_id = gwId;
  }
  if (input.latitude !== undefined) {
    const lat = Number(input.latitude);
    if (isNaN(lat) || lat < -90 || lat > 90) return { success: false, error: 'Latitude must be between -90 and 90.' };
    updateData.latitude = lat;
  }
  if (input.longitude !== undefined) {
    const lng = Number(input.longitude);
    if (isNaN(lng) || lng < -180 || lng > 180) return { success: false, error: 'Longitude must be between -180 and 180.' };
    updateData.longitude = lng;
  }
  if (input.elevation !== undefined) {
    const el = Number(input.elevation);
    if (isNaN(el)) return { success: false, error: 'Elevation must be a valid number.' };
    updateData.elevation = el;
  }
  if (input.status !== undefined) {
    updateData.status = input.status;
  }

  if (!supabase) {
    const store = getStore();
    const existing = store.nodes.get(id);
    if (!existing) return { success: false, error: `Sensor Node '${id}' not found.` };
    if (updateData.gateway_id && !store.gateways.has(updateData.gateway_id)) {
      return { success: false, error: `Target gateway '${updateData.gateway_id}' does not exist.` };
    }
    const updated: EdgeNode = {
      ...existing,
      name: updateData.name ?? existing.name,
      gatewayId: updateData.gateway_id ?? existing.gatewayId,
      sector: updateData.sector ?? existing.sector,
      latitude: updateData.latitude ?? existing.latitude,
      longitude: updateData.longitude ?? existing.longitude,
      elevationMeters: updateData.elevation ?? existing.elevationMeters,
      status: updateData.status ?? existing.status,
    };
    store.nodes.set(id, updated);
    return { success: true, node: updated };
  }

  try {
    if (updateData.gateway_id) {
      const { data: gw } = await supabase
        .from('gateways')
        .select('gateway_id')
        .eq('gateway_id', updateData.gateway_id)
        .maybeSingle();

      if (!gw) {
        return { success: false, error: `Target gateway '${updateData.gateway_id}' does not exist.` };
      }
    }

    const { data: updated, error } = await supabase
      .from('sensor_nodes')
      .update(updateData)
      .eq('node_id', id)
      .select()
      .single();

    if (error) throw error;
    if (!updated) return { success: false, error: `Sensor Node '${id}' not found.` };

    const { nodes } = await getSensorNodes();
    const node = nodes.find((n) => n.id === id);

    return { success: true, node };
  } catch (err: any) {
    console.error('Failed to update sensor node:', err);
    return { success: false, error: err.message || 'Database error updating sensor node.' };
  }
}

/**
 * Safe node deletion / deactivation.
 */
export async function deleteSensorNode(nodeId: string): Promise<{
  success: boolean;
  action?: 'deleted' | 'deactivated';
  error?: string;
  message?: string;
}> {
  const id = nodeId.trim();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    const hasTel = store.telemetry.some((t) => t.nodeId === id);
    if (hasTel) {
      const node = store.nodes.get(id);
      if (node) node.status = 'INACTIVE';
      return {
        success: true,
        action: 'deactivated',
        message: `Node '${id}' has historical telemetry. Set status to INACTIVE.`,
      };
    }
    store.nodes.delete(id);
    return { success: true, action: 'deleted', message: `Node '${id}' deleted.` };
  }

  try {
    const { count: telCount } = await supabase
      .from('telemetry')
      .select('*', { count: 'exact', head: true })
      .eq('node_id', id);

    const { count: incidentCount } = await supabase
      .from('incidents')
      .select('*', { count: 'exact', head: true })
      .eq('node_id', id);

    if ((telCount && telCount > 0) || (incidentCount && incidentCount > 0)) {
      await supabase
        .from('sensor_nodes')
        .update({ status: 'INACTIVE', updated_at: new Date().toISOString() })
        .eq('node_id', id);

      return {
        success: true,
        action: 'deactivated',
        message: `Node '${id}' has ${telCount || 0} telemetry record(s) and ${incidentCount || 0} incident(s). Set status to INACTIVE to preserve historical audit trail.`,
      };
    }

    const { error: delError } = await supabase
      .from('sensor_nodes')
      .delete()
      .eq('node_id', id);

    if (delError) throw delError;

    return { success: true, action: 'deleted', message: `Sensor Node '${id}' successfully deleted.` };
  } catch (err: any) {
    console.error('Failed to delete sensor node:', err);
    return { success: false, error: err.message || 'Database error deleting sensor node.' };
  }
}

/**
 * Retrieve persistent sensor nodes from Supabase.
 */
export async function getSensorNodes(options?: { gatewayId?: string }): Promise<{ nodes: EdgeNode[]; stats: SystemStats }> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    let nodesList = Array.from(store.nodes.values());
    if (options?.gatewayId) {
      nodesList = nodesList.filter((n) => n.gatewayId === options.gatewayId);
    }
    return {
      nodes: nodesList,
      stats: {
        totalNodes: store.nodes.size,
        onlineNodes: Array.from(store.nodes.values()).filter((n) => n.status === 'ONLINE' || n.status === 'WARNING').length,
        criticalAlerts: store.alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
        activeIncidents: store.alerts.filter((a) => a.status === 'ACTIVE').length,
        averageBatteryPct: 88,
        packetsIngestedLastHour: store.telemetry.length,
        fireDangerLevel: 'LOW',
        lastPacketReceivedAt: new Date().toISOString(),
      },
    };
  }

  try {
    let query = supabase
      .from('sensor_nodes')
      .select('*')
      .order('node_id', { ascending: true });

    if (options?.gatewayId) {
      query = query.eq('gateway_id', options.gatewayId);
    }

    const { data: nodeRows, error } = await query;

    if (error) {
      console.error('Failed to fetch sensor_nodes from Supabase:', error);
      throw error;
    }

    // If table is empty, seed demonstration nodes NODE-DEMO-01 and NODE-DEMO-02
    if (!nodeRows || nodeRows.length === 0) {
      await supabase.from('gateways').upsert({
        gateway_id: 'GW-DESK-01',
        name: 'Command Desk USB Gateway',
        description: 'Desk ESP32 Receiver running at 115200 baud',
        location: 'Monitoring Desk Alpha',
        status: 'ONLINE',
      });

      await supabase.from('sensor_nodes').insert([
        {
          node_id: 'NODE-DEMO-01',
          name: 'Ridge Sensor Node 1',
          gateway_id: 'GW-DESK-01',
          latitude: 37.7510,
          longitude: -119.5320,
          elevation: 1850,
          sector: 'Sector 4-A (North Ridge)',
          status: 'ONLINE',
          battery_voltage: 4.10,
          battery_percentage: 92,
        },
        {
          node_id: 'NODE-DEMO-02',
          name: 'Pine Creek Node 2',
          gateway_id: 'GW-DESK-01',
          latitude: 37.7460,
          longitude: -119.5280,
          elevation: 1720,
          sector: 'Sector 4-B (Pine Gulch)',
          status: 'ONLINE',
          battery_voltage: 3.95,
          battery_percentage: 84,
        },
      ]);
    }

    const { data: updatedRows } = await supabase
      .from('sensor_nodes')
      .select('*')
      .order('node_id', { ascending: true });

    // Fetch latest telemetry for each node
    const rows = ((updatedRows || nodeRows || []) as SensorNodeRow[]);
    const nodeIds = rows.map((r) => r.node_id);

    // Latest telemetry map
    const latestTelemetryMap = new Map<string, any>();
    if (nodeIds.length > 0) {
      for (const nid of nodeIds) {
        const { data: latest } = await supabase
          .from('telemetry')
          .select('temperature, humidity, smoke_adc, flame_detected, flame_raw, rssi, snr, server_receive_timestamp')
          .eq('node_id', nid)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latest) {
          latestTelemetryMap.set(nid, latest);
        }
      }
    }

    const nodes: EdgeNode[] = rows.map((row) => {
      const latest = latestTelemetryMap.get(row.node_id);
      return {
        id: row.node_id,
        nodeKey: row.node_id,
        name: row.name,
        gatewayId: row.gateway_id,
        sector: row.sector,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        elevationMeters: Number(row.elevation),
        status: row.status as NodeStatus,
        batteryVoltage: row.battery_voltage !== null ? Number(row.battery_voltage) : null,
        batteryPercentage: row.battery_percentage !== null ? Number(row.battery_percentage) : null,
        solarCharging: row.status === 'ONLINE',
        solarCurrentMa: row.status === 'ONLINE' ? 280 : 0,
        lastTelemetryAt: row.last_telemetry_at || latest?.server_receive_timestamp || null,
        firmwareVersion: 'v1.4.2-lora433',
        latestTelemetry: latest ? {
          temperature: Number(latest.temperature),
          humidity: Number(latest.humidity),
          smokeAdc: Number(latest.smoke_adc),
          flameDetected: Boolean(latest.flame_detected),
          flameRaw: Number(latest.flame_raw ?? 220),
          rssi: Number(latest.rssi),
          snr: Number(latest.snr),
          timestamp: latest.server_receive_timestamp,
        } : null,
        hardwareConfig: {
          mcu: 'ESP32 DevKit V1 (30-pin)',
          dhtPin: 27,
          mq2Pin: 34,
          flamePin: 35,
          loraFrequencyMhz: 433.0,
          loraSpreadingFactor: 10,
          loraBandwidthKhz: 125.0,
          powerBus: {
            solarPanelWatt: 6.0,
            batteryType: '18650 Li-ion 3.7V',
            boostConverter: 'MT3608 (Boosted to 5.0V)',
            rail5vTarget: ['ESP32 VIN', 'MQ-2 Heater Coil'],
            rail3v3Target: ['DHT22 VCC', 'IR Flame VCC', 'SX1278 Ra-02 (3.3V ONLY)'],
          },
        },
        thresholds: {
          smokeBaselineAdc: 1385,
          smokeWarningAdc: 1600,
          smokeCriticalAdc: 2200,
          flameAdcThreshold: 100,
          tempWarningCelsius: 45,
          tempCriticalCelsius: 55,
        },
      };
    });

    // Counts for stats
    const { count: activeIncidentCount } = await supabase
      .from('incidents')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'ACTIVE');

    const { count: criticalIncidentCount } = await supabase
      .from('incidents')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'ACTIVE')
      .eq('severity', 'CRITICAL');

    const { count: telemetryCount } = await supabase
      .from('telemetry')
      .select('*', { count: 'exact', head: true });

    const { data: latestTel } = await supabase
      .from('telemetry')
      .select('server_receive_timestamp')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const validBatteries = nodes.map((n) => n.batteryPercentage).filter((b): b is number => b !== null && b !== undefined);
    const avgBattery = validBatteries.length > 0
      ? Math.round(validBatteries.reduce((a, b) => a + b, 0) / validBatteries.length)
      : null;

    const stats: SystemStats = {
      totalNodes: nodes.length,
      onlineNodes: nodes.filter((n) => n.status === 'ONLINE' || n.status === 'WARNING').length,
      criticalAlerts: criticalIncidentCount || 0,
      activeIncidents: activeIncidentCount || 0,
      averageBatteryPct: avgBattery,
      packetsIngestedLastHour: telemetryCount || 0,
      fireDangerLevel: (criticalIncidentCount || 0) > 0 ? 'EXTREME' : (activeIncidentCount || 0) > 0 ? 'HIGH' : 'LOW',
      lastPacketReceivedAt: latestTel?.server_receive_timestamp || new Date().toISOString(),
    };

    return { nodes, stats };
  } catch (err) {
    console.warn('Fallback to local store nodes on error:', err);
    const store = getStore();
    return {
      nodes: Array.from(store.nodes.values()),
      stats: {
        totalNodes: store.nodes.size,
        onlineNodes: Array.from(store.nodes.values()).filter((n) => n.status === 'ONLINE' || n.status === 'WARNING').length,
        criticalAlerts: 0,
        activeIncidents: 0,
        averageBatteryPct: 88,
        packetsIngestedLastHour: store.telemetry.length,
        fireDangerLevel: 'LOW',
        lastPacketReceivedAt: new Date().toISOString(),
      },
    };
  }
}

// ==========================================
// TELEMETRY INGESTION SERVICE METHODS
// ==========================================

export async function persistTelemetryReading(payload: IngestionPayload): Promise<{
  reading: TelemetryReading;
  triggeredAlerts: IncidentAlert[];
}> {
  const parsed = parseLoRaPayload(payload);
  const now = new Date().toISOString();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    return processInMemoryIngestion(payload);
  }

  try {
    // 1. Ensure Gateway exists
    await supabase.from('gateways').upsert(
      {
        gateway_id: parsed.gatewayId,
        name: parsed.gatewayId === 'GW-DESK-01' ? 'Command Desk USB Gateway' : `Gateway ${parsed.gatewayId}`,
        status: 'ONLINE',
        last_heartbeat: now,
        updated_at: now,
      },
      { onConflict: 'gateway_id' }
    );

    // 2. Determine node status based on telemetry thresholds
    const isCritical = parsed.flameDetected || parsed.flameRaw < 100 || parsed.smokeAdc > 2000;
    const isWarning = !isCritical && parsed.smokeAdc > 1600;
    const computedStatus: NodeStatus = isCritical ? 'CRITICAL' : isWarning ? 'WARNING' : 'ONLINE';

    // Ensure Sensor Node exists
    await supabase.from('sensor_nodes').upsert(
      {
        node_id: parsed.nodeId,
        name: parsed.nodeId === 'NODE-DEMO-01' ? 'Ridge Sensor Node 1' : parsed.nodeId === 'NODE-DEMO-02' ? 'Pine Creek Node 2' : `Sensor Node ${parsed.nodeId}`,
        gateway_id: parsed.gatewayId,
        latitude: parsed.nodeId === 'NODE-DEMO-01' ? 37.7510 : parsed.nodeId === 'NODE-DEMO-02' ? 37.7460 : 37.7500,
        longitude: parsed.nodeId === 'NODE-DEMO-01' ? -119.5320 : parsed.nodeId === 'NODE-DEMO-02' ? -119.5280 : -119.5300,
        elevation: parsed.nodeId === 'NODE-DEMO-01' ? 1850 : parsed.nodeId === 'NODE-DEMO-02' ? 1720 : 1800,
        sector: parsed.nodeId === 'NODE-DEMO-01' ? 'Sector 4-A (North Ridge)' : parsed.nodeId === 'NODE-DEMO-02' ? 'Sector 4-B (Pine Gulch)' : `Sector ${parsed.nodeId}`,
        status: computedStatus,
        battery_voltage: parsed.batteryVoltage,
        battery_percentage: parsed.batteryVoltage ? Math.min(100, Math.max(0, Math.round(((parsed.batteryVoltage - 3.2) / 1.0) * 100))) : null,
        last_telemetry_at: now,
        updated_at: now,
      },
      { onConflict: 'node_id' }
    );

    // 3. Insert into persistent telemetry table
    const { data: insertedTelemetry, error: telError } = await supabase
      .from('telemetry')
      .insert({
        node_id: parsed.nodeId,
        gateway_id: parsed.gatewayId,
        temperature: parsed.temperature,
        humidity: parsed.humidity,
        smoke_adc: parsed.smokeAdc,
        flame_detected: parsed.flameDetected,
        flame_raw: parsed.flameRaw,
        rssi: parsed.rssi,
        snr: parsed.snr,
        device_timestamp: parsed.deviceTimestamp || null,
        gateway_receive_timestamp: parsed.gatewayReceiveTimestamp || now,
        server_receive_timestamp: now,
        packet_sequence: parsed.packetSequence || null,
        raw_payload: parsed.rawPayload,
        created_at: now,
      })
      .select()
      .single();

    if (telError) {
      console.error('Failed to insert telemetry into Supabase:', telError);
      throw telError;
    }

    // 4. Incident Evaluation with Debounce
    const triggeredAlerts: IncidentAlert[] = [];

    if (isCritical) {
      const { data: existingActive } = await supabase
        .from('incidents')
        .select('*')
        .eq('node_id', parsed.nodeId)
        .eq('status', 'ACTIVE')
        .order('detection_timestamp', { ascending: false })
        .limit(1)
        .maybeSingle();

      const relevantTelemetry = {
        temperature: parsed.temperature,
        humidity: parsed.humidity,
        smoke_adc: parsed.smokeAdc,
        flame_detected: parsed.flameDetected,
        flame_raw: parsed.flameRaw,
        rssi: parsed.rssi,
      };

      if (existingActive) {
        await supabase
          .from('incidents')
          .update({
            relevant_telemetry: relevantTelemetry,
            updated_at: now,
          })
          .eq('id', existingActive.id);

        triggeredAlerts.push({
          id: existingActive.id,
          nodeId: parsed.nodeId,
          nodeName: `Sensor Node ${parsed.nodeId}`,
          sector: `Sector ${parsed.nodeId}`,
          type: (parsed.flameDetected || parsed.flameRaw < 100) ? 'FLAME_DETECTED' : 'SMOKE_SPIKE',
          severity: 'CRITICAL',
          title: existingActive.title,
          message: existingActive.message,
          triggeredAt: existingActive.detection_timestamp,
          status: 'ACTIVE',
          sensorSnapshot: {
            temperature: parsed.temperature,
            humidity: parsed.humidity,
            smokeAdc: parsed.smokeAdc,
            flameDetected: parsed.flameDetected,
            flameRaw: parsed.flameRaw,
          },
        });
      } else {
        const isFlame = parsed.flameDetected || parsed.flameRaw < 100;
        const incidentId = isFlame
          ? `INC-FLAME-${Date.now()}-${parsed.nodeId}`
          : `INC-SMOKE-${Date.now()}-${parsed.nodeId}`;
        const incidentTitle = isFlame ? 'OPTICAL FLAME CONFIRMED' : 'CRITICAL SMOKE DENSITY SPIKE';
        const incidentMessage = isFlame
          ? `IR Photodiode detected active open flame at Node ${parsed.nodeId} (ADC: ${parsed.flameRaw})`
          : `MQ-2 particulate reading ${parsed.smokeAdc} ADC exceeds critical threshold at Node ${parsed.nodeId}`;

        const { data: incidentData } = await supabase
          .from('incidents')
          .insert({
            id: incidentId,
            node_id: parsed.nodeId,
            gateway_id: parsed.gatewayId,
            detection_timestamp: now,
            status: 'ACTIVE',
            severity: 'CRITICAL',
            title: incidentTitle,
            message: incidentMessage,
            relevant_telemetry: relevantTelemetry,
            created_at: now,
            updated_at: now,
          })
          .select()
          .single();

        if (incidentData) {
          triggeredAlerts.push({
            id: incidentData.id,
            nodeId: parsed.nodeId,
            nodeName: `Sensor Node ${parsed.nodeId}`,
            sector: `Sector ${parsed.nodeId}`,
            type: isFlame ? 'FLAME_DETECTED' : 'SMOKE_SPIKE',
            severity: 'CRITICAL',
            title: incidentData.title,
            message: incidentData.message,
            triggeredAt: incidentData.detection_timestamp,
            status: incidentData.status,
            sensorSnapshot: {
              temperature: parsed.temperature,
              humidity: parsed.humidity,
              smokeAdc: parsed.smokeAdc,
              flameDetected: parsed.flameDetected,
              flameRaw: parsed.flameRaw,
            },
          });
        }
      }

      await supabase
        .from('sensor_nodes')
        .update({ status: 'CRITICAL', last_telemetry_at: now, updated_at: now })
        .eq('node_id', parsed.nodeId);
    } else {
      await supabase
        .from('sensor_nodes')
        .update({ 
          status: computedStatus,
          last_telemetry_at: now, 
          updated_at: now 
        })
        .eq('node_id', parsed.nodeId);
    }

    const reading: TelemetryReading = {
      id: String(insertedTelemetry.id),
      nodeId: insertedTelemetry.node_id,
      timestamp: insertedTelemetry.server_receive_timestamp || now,
      temperature: Number(insertedTelemetry.temperature),
      humidity: Number(insertedTelemetry.humidity),
      smokeAdc: Number(insertedTelemetry.smoke_adc),
      flameDetected: Boolean(insertedTelemetry.flame_detected),
      flameRaw: insertedTelemetry.flame_raw ?? 220,
      rssi: Number(insertedTelemetry.rssi),
      snr: Number(insertedTelemetry.snr),
      batteryVoltage: parsed.batteryVoltage,
      rawPayload: insertedTelemetry.raw_payload || parsed.rawPayload,
      gatewayId: insertedTelemetry.gateway_id || parsed.gatewayId,
      packetSequence: insertedTelemetry.packet_sequence ?? undefined,
    };

    return { reading, triggeredAlerts };
  } catch (err) {
    console.error('Database write error, falling back to local processing:', err);
    return processInMemoryIngestion(payload);
  }
}

export async function getTelemetryReadings(options: {
  nodeId?: string;
  limit?: number;
}): Promise<{ readings: TelemetryReading[]; totalBuffered: number }> {
  const supabase = getSupabaseServerClient();
  const limit = options.limit || 80;

  if (!supabase) {
    const store = getStore();
    let readings = store.telemetry;
    if (options.nodeId) {
      readings = readings.filter((r) => r.nodeId === options.nodeId);
    }
    return {
      readings: readings.slice(0, limit),
      totalBuffered: store.telemetry.length,
    };
  }

  try {
    let query = supabase
      .from('telemetry')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (options.nodeId) {
      query = query.eq('node_id', options.nodeId);
    }

    const { data, count, error } = await query;

    if (error) {
      console.error('Supabase query error for telemetry:', error);
      throw error;
    }

    const readings: TelemetryReading[] = ((data || []) as TelemetryRow[]).map((row) => ({
      id: String(row.id),
      nodeId: row.node_id,
      timestamp: row.server_receive_timestamp || row.created_at,
      temperature: Number(row.temperature),
      humidity: Number(row.humidity),
      smokeAdc: Number(row.smoke_adc),
      flameDetected: Boolean(row.flame_detected),
      flameRaw: row.flame_raw ?? (row.flame_detected ? 42 : 220),
      rssi: Number(row.rssi),
      snr: Number(row.snr),
      batteryVoltage: 4.0,
      rawPayload: row.raw_payload || '',
      gatewayId: row.gateway_id || 'GW-DESK-01',
      packetSequence: row.packet_sequence ?? undefined,
    }));

    return { readings, totalBuffered: count ?? readings.length };
  } catch (err) {
    console.warn('Fallback to local store telemetry on error:', err);
    const store = getStore();
    return { readings: store.telemetry.slice(0, limit), totalBuffered: store.telemetry.length };
  }
}

export async function getIncidentAlerts(): Promise<{
  alerts: IncidentAlert[];
  activeCount: number;
  criticalCount: number;
}> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    return {
      alerts: store.alerts,
      activeCount: store.alerts.filter((a) => a.status === 'ACTIVE').length,
      criticalCount: store.alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
    };
  }

  try {
    const { data: incidentRows, error } = await supabase
      .from('incidents')
      .select('*')
      .order('detection_timestamp', { ascending: false })
      .limit(50);

    if (error) {
      console.error('Supabase query error for incidents:', error);
      throw error;
    }

    const alerts: IncidentAlert[] = ((incidentRows || []) as IncidentRow[]).map((row) => ({
      id: row.id,
      nodeId: row.node_id,
      nodeName: `Sensor Node ${row.node_id}`,
      sector: `Sector ${row.node_id}`,
      type: row.id.includes('FLAME') ? 'FLAME_DETECTED' : 'SMOKE_SPIKE',
      severity: row.severity,
      title: row.title,
      message: row.message,
      triggeredAt: row.detection_timestamp,
      status: row.status,
      sensorSnapshot: {
        temperature: Number(row.relevant_telemetry?.temperature || 25.0),
        humidity: Number(row.relevant_telemetry?.humidity || 45.0),
        smokeAdc: Number(row.relevant_telemetry?.smoke_adc || 1380),
        flameDetected: Boolean(row.relevant_telemetry?.flame_detected),
        flameRaw: Number(row.relevant_telemetry?.flame_raw || 220),
      },
    }));

    return {
      alerts,
      activeCount: alerts.filter((a) => a.status === 'ACTIVE').length,
      criticalCount: alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
    };
  } catch (err) {
    console.warn('Fallback to local store incidents on error:', err);
    const store = getStore();
    return {
      alerts: store.alerts,
      activeCount: store.alerts.filter((a) => a.status === 'ACTIVE').length,
      criticalCount: store.alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
    };
  }
}

export async function updateIncidentStatus(
  alertId: string,
  action: 'acknowledge' | 'resolve',
  operatorName?: string,
  operatorNotes?: string
): Promise<{ success: boolean; alert?: IncidentAlert }> {
  const supabase = getSupabaseServerClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const store = getStore();
    const alert = store.alerts.find((a) => a.id === alertId);
    if (!alert) return { success: false };
    if (action === 'acknowledge') {
      alert.status = 'ACKNOWLEDGED';
      alert.acknowledgedAt = now;
      alert.acknowledgedBy = operatorName || 'Operator';
    } else {
      alert.status = 'RESOLVED';
      alert.resolvedAt = now;
      alert.resolvedBy = operatorName || 'Operator';
    }
    return { success: true, alert };
  }

  try {
    const newStatus: AlertStatus = action === 'acknowledge' ? 'ACKNOWLEDGED' : 'RESOLVED';
    let updatePayload: Record<string, any> = {
      status: newStatus,
      updated_at: now,
    };

    if (operatorNotes) {
      const { data: existing } = await supabase.from('incidents').select('message').eq('id', alertId).single();
      if (existing) {
        updatePayload.message = `${existing.message} [${action.toUpperCase()}: ${operatorNotes}]`;
      }
    }

    const { data: updated, error } = await supabase
      .from('incidents')
      .update(updatePayload)
      .eq('id', alertId)
      .select()
      .single();

    if (error) throw error;

    if (action === 'resolve' && updated) {
      const { count: remainingActive } = await supabase
        .from('incidents')
        .select('*', { count: 'exact', head: true })
        .eq('node_id', updated.node_id)
        .eq('status', 'ACTIVE')
        .eq('severity', 'CRITICAL');

      if (!remainingActive || remainingActive === 0) {
        await supabase
          .from('sensor_nodes')
          .update({ status: 'ONLINE', updated_at: now })
          .eq('node_id', updated.node_id);
      }
    }

    return {
      success: true,
      alert: updated ? {
        id: updated.id,
        nodeId: updated.node_id,
        nodeName: `Sensor Node ${updated.node_id}`,
        sector: `Sector ${updated.node_id}`,
        type: updated.id.includes('FLAME') ? 'FLAME_DETECTED' : 'SMOKE_SPIKE',
        severity: updated.severity,
        title: updated.title,
        message: updated.message,
        triggeredAt: updated.detection_timestamp,
        status: updated.status,
        sensorSnapshot: {
          temperature: 25.0,
          humidity: 45.0,
          smokeAdc: 1380,
          flameDetected: false,
          flameRaw: 220,
        },
      } : undefined,
    };
  } catch (err) {
    console.error('Failed to update incident in Supabase:', err);
    return { success: false };
  }
}
