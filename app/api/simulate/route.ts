import { NextRequest, NextResponse } from 'next/server';
import { persistTelemetryReading } from '@/lib/db/service';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { scenario, nodeId = 1 } = body;

    let payload: any = {
      nodeId,
      gatewayId: 'GW-DESK-01',
    };

    if (scenario === 'fire_detected') {
      payload = {
        ...payload,
        temperature: 56.4,
        humidity: 18.2,
        smokeAdc: 2380,
        flameDetected: true,
        flameRaw: 48,
        rssi: -71,
        snr: 9.1,
        rawPayload: `${nodeId},56.4,18.2,2380,1`,
      };
    } else if (scenario === 'smoke_spike') {
      payload = {
        ...payload,
        temperature: 36.8,
        humidity: 24.5,
        smokeAdc: 1940,
        flameDetected: false,
        flameRaw: 212,
        rssi: -75,
        snr: 8.2,
        rawPayload: `${nodeId},36.8,24.5,1940,0`,
      };
    } else if (scenario === 'normal_reading') {
      const temp = Number((22.0 + Math.random() * 4).toFixed(1));
      const hum = Number((45.0 + Math.random() * 8).toFixed(1));
      const smoke = 1378 + Math.floor(Math.random() * 20);
      payload = {
        ...payload,
        temperature: temp,
        humidity: hum,
        smokeAdc: smoke,
        flameDetected: false,
        flameRaw: 222,
        rssi: -74,
        snr: 8.8,
        rawPayload: `${nodeId},${temp},${hum},${smoke},0`,
      };
    } else {
      const temp = Number((23.5 + Math.random() * 3).toFixed(1));
      const hum = Number((42.0 + Math.random() * 5).toFixed(1));
      const smoke = 1380 + Math.floor(Math.random() * 15);
      payload = {
        ...payload,
        temperature: temp,
        humidity: hum,
        smokeAdc: smoke,
        flameDetected: false,
        flameRaw: 220,
        rssi: -75,
        snr: 8.5,
        rawPayload: `${nodeId},${temp},${hum},${smoke},0`,
      };
    }

    const result = await persistTelemetryReading(payload);

    return NextResponse.json({
      success: true,
      scenario,
      reading: result.reading,
      alerts: result.triggeredAlerts,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown simulation error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
