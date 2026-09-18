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
  NodeStatus,
  AlertStatus,
  AlertSeverity
} from '@/lib/types';
import { getStore, processIngestion as processInMemoryIngestion } from '@/lib/store';

// ==========================================
// PARSING HELPERS FOR SERIAL/LORA PAYLOADS
// ==========================================

export function parseLoRaPayload(payload: IngestionPayload): {
  nodeId: number;
  temperature: number;
  humidity: number;
  smokeAdc: number;
  flameDetected: boolean;
  flameRaw: number;
  rssi: number;
  snr: number;
  batteryVoltage: number;
  rawPayload: string;
  gatewayId: string;
  packetSequence?: number;
  deviceTimestamp?: string;
  gatewayReceiveTimestamp?: string;
} {
  let nodeId = payload.nodeId ?? 1;
  let temperature = payload.temperature ?? 24.0;
  let humidity = payload.humidity ?? 45.0;
  let smokeAdc = payload.smokeAdc ?? 1385;
  let flameDetected = payload.flameDetected ?? false;
  let flameRaw = payload.flameRaw ?? (flameDetected ? 42 : 220);
  let rssi = payload.rssi ?? -75.0;
  let snr = payload.snr ?? 8.0;
  let batteryVoltage = payload.batteryVoltage ?? 4.0;
  let gatewayId = payload.gatewayId || 'GW-DESK-01';
  let rawPayload = payload.rawPayload || '';

  // Parse raw UART string if provided: "NODE_ID,temp,hum,smokeADC,flameDetected"
  if (payload.rawPayload && typeof payload.rawPayload === 'string') {
    const cleaned = payload.rawPayload.trim();
    if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.node_id !== undefined || parsed.nodeId !== undefined) {
          nodeId = Number(parsed.node_id ?? parsed.nodeId);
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
      } catch {
        // Fallback to CSV split
      }
    } else {
      const parts = cleaned.split(',').map((p) => p.trim());
      if (parts.length >= 5) {
        const parsedId = parseInt(parts[0], 10);
        const parsedTemp = parseFloat(parts[1]);
        const parsedHum = parseFloat(parts[2]);
        const parsedSmoke = parseInt(parts[3], 10);
        const parsedFlame = parseInt(parts[4], 10);

        if (!isNaN(parsedId)) nodeId = parsedId;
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
// PERSISTENT SUPABASE SERVICE METHODS
// ==========================================

/**
 * Persist incoming LoRa telemetry packet to Supabase PostgreSQL.
 * If Supabase is not configured, gracefully falls back to local store.
 */
export async function persistTelemetryReading(payload: IngestionPayload): Promise<{
  reading: TelemetryReading;
  triggeredAlerts: IncidentAlert[];
}> {
  const parsed = parseLoRaPayload(payload);
  const now = new Date().toISOString();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    // Fallback to in-memory during migration or when Supabase credentials are not yet injected
    return processInMemoryIngestion(payload);
  }

  try {
    // 1. Ensure Gateway exists to satisfy foreign-key constraints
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

    // Ensure Sensor Node exists to satisfy foreign-key constraints
    await supabase.from('sensor_nodes').upsert(
      {
        node_id: parsed.nodeId,
        name: parsed.nodeId === 1 ? 'Ridge Sensor Node 1' : parsed.nodeId === 2 ? 'Pine Creek Node 2' : `Sensor Node ${parsed.nodeId}`,
        gateway_id: parsed.gatewayId,
        latitude: parsed.nodeId === 1 ? 37.7510 : parsed.nodeId === 2 ? 37.7460 : 37.7500,
        longitude: parsed.nodeId === 1 ? -119.5320 : parsed.nodeId === 2 ? -119.5280 : -119.5300,
        elevation: parsed.nodeId === 1 ? 1850 : parsed.nodeId === 2 ? 1720 : 1800,
        sector: parsed.nodeId === 1 ? 'Sector 4-A (North Ridge)' : parsed.nodeId === 2 ? 'Sector 4-B (Pine Gulch)' : `Sector ${parsed.nodeId}`,
        status: computedStatus,
        battery_voltage: parsed.batteryVoltage,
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

    // 4. Incident Evaluation with Debounce (Application-Level & Database Harmonized)
    const triggeredAlerts: IncidentAlert[] = [];

    if (isCritical) {
      // Check if an ACTIVE incident already exists for this node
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
        // Update existing active incident with refreshed telemetry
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
          nodeName: parsed.nodeId === 1 ? 'Ridge Sensor Node 1' : `Sensor Node ${parsed.nodeId}`,
          sector: parsed.nodeId === 1 ? 'Sector 4-A (North Ridge)' : 'Sector 4-B (Pine Gulch)',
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
        // Insert new incident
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
            nodeName: parsed.nodeId === 1 ? 'Ridge Sensor Node 1' : `Sensor Node ${parsed.nodeId}`,
            sector: parsed.nodeId === 1 ? 'Sector 4-A (North Ridge)' : 'Sector 4-B (Pine Gulch)',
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
      // Normal or Warning reading - update node timestamp and status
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

/**
 * Retrieve recent telemetry readings from Supabase.
 */
export async function getTelemetryReadings(options: {
  nodeId?: number;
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

/**
 * Retrieve persistent sensor nodes from Supabase.
 */
export async function getSensorNodes(): Promise<{ nodes: EdgeNode[]; stats: SystemStats }> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const store = getStore();
    return {
      nodes: Array.from(store.nodes.values()),
      stats: {
        totalNodes: store.nodes.size,
        onlineNodes: Array.from(store.nodes.values()).filter((n) => n.status !== 'OFFLINE').length,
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
    const { data: nodeRows, error } = await supabase
      .from('sensor_nodes')
      .select('*')
      .order('node_id', { ascending: true });

    if (error) {
      console.error('Failed to fetch sensor_nodes from Supabase:', error);
      throw error;
    }

    // If table is empty, seed nodes 1 and 2 for the 1-2 physical deployment demonstration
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
          node_id: 1,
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
          node_id: 2,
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

    // Refetch nodes
    const { data: updatedRows } = await supabase
      .from('sensor_nodes')
      .select('*')
      .order('node_id', { ascending: true });

    const nodes: EdgeNode[] = ((updatedRows || nodeRows || []) as SensorNodeRow[]).map((row) => ({
      id: row.node_id,
      nodeKey: `NODE-0${row.node_id}`,
      name: row.name,
      sector: row.sector,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      elevationMeters: Number(row.elevation),
      status: row.status as NodeStatus,
      batteryVoltage: Number(row.battery_voltage || 4.0),
      batteryPercentage: Number(row.battery_percentage || 90),
      solarCharging: true,
      solarCurrentMa: 280,
      lastTelemetryAt: row.last_telemetry_at || row.updated_at || new Date().toISOString(),
      firmwareVersion: 'v1.4.2-lora433',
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
    }));

    // Fetch active incidents counts from database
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

    // Fetch latest telemetry record timestamp
    const { data: latestTel } = await supabase
      .from('telemetry')
      .select('server_receive_timestamp')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const stats: SystemStats = {
      totalNodes: nodes.length,
      onlineNodes: nodes.filter((n) => n.status !== 'OFFLINE').length,
      criticalAlerts: criticalIncidentCount || 0,
      activeIncidents: activeIncidentCount || 0,
      averageBatteryPct: Math.round(
        nodes.reduce((acc, n) => acc + n.batteryPercentage, 0) / (nodes.length || 1)
      ),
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
        onlineNodes: Array.from(store.nodes.values()).filter((n) => n.status !== 'OFFLINE').length,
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

/**
 * Retrieve persistent incidents from Supabase.
 */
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
      nodeName: row.node_id === 1 ? 'Ridge Sensor Node 1' : row.node_id === 2 ? 'Pine Creek Node 2' : `Sensor Node ${row.node_id}`,
      sector: row.node_id === 1 ? 'Sector 4-A (North Ridge)' : 'Sector 4-B (Pine Gulch)',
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

/**
 * Update incident status (acknowledge or resolve) in Supabase.
 */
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

    // If resolved, check if node can be restored to ONLINE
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
        nodeName: updated.node_id === 1 ? 'Ridge Sensor Node 1' : `Sensor Node ${updated.node_id}`,
        sector: updated.node_id === 1 ? 'Sector 4-A (North Ridge)' : 'Sector 4-B (Pine Gulch)',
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
