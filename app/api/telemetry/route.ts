import { NextRequest, NextResponse } from 'next/server';
import { getStore, processIngestion } from '@/lib/store';
import { IngestionPayload } from '@/lib/types';

/**
 * POST /api/telemetry
 * Endpoint invoked by the Python Local Bridge script (bridge.py)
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

    const result = processIngestion(payload);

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
 * Fetch recent telemetry readings with optional query params:
 *   ?nodeId=1&limit=50
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeIdParam = searchParams.get('nodeId');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam, 10) : 50;

    const store = getStore();
    let readings = store.telemetry;

    if (nodeIdParam) {
      const nodeId = parseInt(nodeIdParam, 10);
      readings = readings.filter((r) => r.nodeId === nodeId);
    }

    return NextResponse.json({
      readings: readings.slice(0, Math.min(limit, 200)),
      totalBuffered: store.telemetry.length,
      packetCounter: store.packetCounter,
    });
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : 'Failed to retrieve telemetry';
    return NextResponse.json({ error: errMessage }, { status: 500 });
  }
}
