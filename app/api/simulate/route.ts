import { NextRequest, NextResponse } from 'next/server';
import { getStore, processIngestion } from '@/lib/store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { scenario, nodeId = 1 } = body;
    const store = getStore();

    if (scenario === 'fire_detected') {
      // Open flame ignition simulation
      const result = processIngestion({
        nodeId,
        temperature: 56.4,
        humidity: 18.2,
        smokeAdc: 2380, // Heavy smoke
        flameDetected: true,
        flameRaw: 48, // Below 100 ADC
        rssi: -71,
        snr: 9.1,
        gatewayId: 'GW-DESK-01',
      });
      return NextResponse.json({
        success: true,
        scenario: 'fire_detected',
        reading: result.reading,
        alerts: result.triggeredAlerts,
      });
    }

    if (scenario === 'smoke_spike') {
      // Smoldering timber / dry brush smoke flare
      const result = processIngestion({
        nodeId,
        temperature: 36.8,
        humidity: 24.5,
        smokeAdc: 1940, // High smoke ADC
        flameDetected: false,
        flameRaw: 212,
        rssi: -75,
        snr: 8.2,
        gatewayId: 'GW-DESK-01',
      });
      return NextResponse.json({
        success: true,
        scenario: 'smoke_spike',
        reading: result.reading,
        alerts: result.triggeredAlerts,
      });
    }

    if (scenario === 'normal_reading') {
      // Clean forest ambient
      const result = processIngestion({
        nodeId,
        temperature: Number((22.0 + Math.random() * 4).toFixed(1)),
        humidity: Number((45.0 + Math.random() * 8).toFixed(1)),
        smokeAdc: 1378 + Math.floor(Math.random() * 20),
        flameDetected: false,
        flameRaw: 222 + Math.floor(Math.random() * 10),
        rssi: -74,
        snr: 8.8,
        gatewayId: 'GW-DESK-01',
      });
      return NextResponse.json({
        success: true,
        scenario: 'normal_reading',
        reading: result.reading,
        alerts: result.triggeredAlerts,
      });
    }

    if (scenario === 'reset_fleet') {
      // Clear active alerts and reset nodes to online
      store.alerts = store.alerts.filter((a) => a.status === 'RESOLVED');
      for (const node of store.nodes.values()) {
        node.status = 'ONLINE';
      }
      return NextResponse.json({
        success: true,
        message: 'All active emergency alerts cleared and nodes restored to ONLINE.',
      });
    }

    // Default: generate randomized ambient packet for selected node
    const node = store.nodes.get(nodeId) || store.nodes.get(1)!;
    const result = processIngestion({
      nodeId: node.id,
      temperature: Number((23.5 + Math.random() * 3).toFixed(1)),
      humidity: Number((42.0 + Math.random() * 5).toFixed(1)),
      smokeAdc: 1380 + Math.floor(Math.random() * 15),
      flameDetected: false,
      flameRaw: 220 + Math.floor(Math.random() * 10),
      rssi: -70 - Math.floor(Math.random() * 10),
      snr: Number((8.5 + (Math.random() - 0.5)).toFixed(1)),
      gatewayId: 'GW-DESK-01',
    });

    return NextResponse.json({
      success: true,
      reading: result.reading,
      alerts: result.triggeredAlerts,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown simulation error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
