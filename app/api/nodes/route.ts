import { NextRequest, NextResponse } from 'next/server';
import { getSensorNodes } from '@/lib/db/service';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { getStore } from '@/lib/store';
import { EdgeNode } from '@/lib/types';

export async function GET() {
  try {
    const { nodes, stats } = await getSensorNodes();

    return NextResponse.json({
      nodes,
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json({ error: 'Node ID is required' }, { status: 400 });
    }

    const nodeId = Number(body.id);
    const supabase = getSupabaseServerClient();

    if (supabase) {
      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (body.name !== undefined) updateData.name = body.name;
      if (body.sector !== undefined) updateData.sector = body.sector;
      if (body.latitude !== undefined) updateData.latitude = body.latitude;
      if (body.longitude !== undefined) updateData.longitude = body.longitude;
      if (body.elevationMeters !== undefined) updateData.elevation = body.elevationMeters;
      if (body.status !== undefined) updateData.status = body.status;

      const { data: updated, error } = await supabase
        .from('sensor_nodes')
        .update(updateData)
        .eq('node_id', nodeId)
        .select()
        .single();

      if (error) {
        console.error('Failed to update node in Supabase:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const { nodes } = await getSensorNodes();
      const updatedNode = nodes.find((n) => n.id === nodeId);

      return NextResponse.json({
        success: true,
        node: updatedNode,
      });
    }

    // Fallback store update if Supabase is not configured
    const store = getStore();
    const existing = store.nodes.get(nodeId);
    const updatedNode: EdgeNode = {
      ...existing,
      id: nodeId,
      nodeKey: body.nodeKey || existing?.nodeKey || `NODE-0${nodeId}`,
      name: body.name || existing?.name || `Sensor Node ${nodeId}`,
      sector: body.sector || existing?.sector || `Sector ${nodeId}`,
      latitude: body.latitude ?? existing?.latitude ?? 37.75,
      longitude: body.longitude ?? existing?.longitude ?? -119.53,
      elevationMeters: body.elevationMeters ?? existing?.elevationMeters ?? 1800,
      status: body.status || existing?.status || 'ONLINE',
      batteryVoltage: body.batteryVoltage ?? existing?.batteryVoltage ?? 4.0,
      batteryPercentage: body.batteryPercentage ?? existing?.batteryPercentage ?? 85,
      solarCharging: body.solarCharging ?? existing?.solarCharging ?? true,
      solarCurrentMa: body.solarCurrentMa ?? existing?.solarCurrentMa ?? 300,
      lastTelemetryAt: new Date().toISOString(),
      firmwareVersion: body.firmwareVersion || existing?.firmwareVersion || 'v1.4.2-lora433',
      hardwareConfig: existing?.hardwareConfig || {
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
      thresholds: body.thresholds || existing?.thresholds || {
        smokeBaselineAdc: 1385,
        smokeWarningAdc: 1600,
        smokeCriticalAdc: 2200,
        flameAdcThreshold: 100,
        tempWarningCelsius: 45,
        tempCriticalCelsius: 55,
      },
    };

    store.nodes.set(nodeId, updatedNode);

    return NextResponse.json({
      success: true,
      node: updatedNode,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
