import { NextRequest, NextResponse } from 'next/server';
import { persistTelemetryReading, getTelemetryReadings } from '@/lib/db/service';
import { IngestionPayload } from '@/lib/types';

/**
 * POST /api/telemetry
 * Endpoint invoked by the Python Local Bridge script (bridge.py)
 * Persists directly to Supabase PostgreSQL (telemetry and incidents tables).
 * Accepts:
 *  - JSON object with { nodeId, temperature, humidity, smokeAdc, flameDetected, flameRaw, rssi, snr, rawPayload, gatewayId }
 *  - OR direct string payload in body or JSON: "1,28.4,45.2,1390,0"
 */
export async function POST(req: NextRequest) {
  try {
    let payload: IngestionPayload = {};

    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await req.json();
    } else {
      const text = await req.text();
      // Handle raw LoRa string
      payload = { rawPayload: text.trim() };
    }

    if (!payload.rawPayload && payload.nodeId === undefined && payload.temperature === undefined) {
      return NextResponse.json(
        { error: 'Invalid telemetry payload. Expected JSON telemetry object or raw LoRa string.' },
        { status: 400 }
      );
    }

    const result = await persistTelemetryReading(payload);

    return NextResponse.json({
      success: true,
      reading: result.reading,
      alertsTriggered: result.triggeredAlerts.map((a) => ({
        id: a.id,
        type: a.type,
        severity: a.severity,
        title: a.title,
      })),
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : 'Unknown ingestion error';
    return NextResponse.json({ error: errMessage }, { status: 500 });
  }
}

/**
 * GET /api/telemetry
 * Fetch persistent telemetry readings from Supabase with optional query params:
 *   ?nodeId=1&limit=80
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeIdParam = searchParams.get('nodeId');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam, 10) : 80;
    const nodeId = nodeIdParam ? parseInt(nodeIdParam, 10) : undefined;

    const { readings, totalBuffered } = await getTelemetryReadings({ nodeId, limit });

    return NextResponse.json({
      readings,
      totalBuffered,
      packetCounter: totalBuffered,
    });
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : 'Failed to retrieve telemetry';
    return NextResponse.json({ error: errMessage }, { status: 500 });
  }
}
