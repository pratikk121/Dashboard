import { NextRequest, NextResponse } from 'next/server';
import { persistTelemetryReading, getTelemetryReadings } from '@/lib/db/service';
import { IngestionPayload } from '@/lib/types';

/**
 * POST /api/telemetry
 * Ingestion endpoint invoked by the Python USB Serial Bridge (bridge.py).
 * Persists incoming LoRa packets directly into Supabase PostgreSQL (telemetry & incidents).
 */
export async function POST(req: NextRequest) {
  try {
    // Optional gateway token authentication if configured in environment
    const expectedKey = process.env.GATEWAY_API_KEY;
    if (expectedKey) {
      const authHeader = req.headers.get('authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const apiKeyHeader = req.headers.get('x-api-key') || '';
      if (token !== expectedKey && apiKeyHeader !== expectedKey) {
        return NextResponse.json(
          { error: 'Unauthorized gateway. Invalid or missing API key.' },
          { status: 401 }
        );
      }
    }

    let payload: IngestionPayload = {};

    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await req.json();
    } else {
      const text = await req.text();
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
 * Fetch persistent telemetry records from Supabase with optional parameters:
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
