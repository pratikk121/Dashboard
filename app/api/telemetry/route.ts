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
    // 1. Pre-shared gateway token authentication
    const expectedKey = process.env.GATEWAY_API_KEY || 'wfc-live-hw-token-alpha';
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const apiKeyHeader = req.headers.get('x-api-key') || '';

    if (token !== expectedKey && apiKeyHeader !== expectedKey) {
      return NextResponse.json(
        { error: 'Unauthorized gateway. Invalid or missing API key.' },
        { status: 401 }
      );
    }

    // 2. Parse request body (JSON or text)
    let payload: IngestionPayload = {};
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await req.json();
    } else {
      const text = await req.text();
      payload = { rawPayload: text.trim() };
    }

    if (!payload.rawPayload && !payload.payload && payload.nodeId === undefined && payload.temperature === undefined) {
      return NextResponse.json(
        { error: 'Invalid telemetry payload. Expected JSON telemetry object or raw LoRa string.' },
        { status: 400 }
      );
    }

    // 3. Persist reading with physical validation & deduplication
    const result = await persistTelemetryReading(payload);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Ingestion failed.' },
        { status: result.statusCode || 400 }
      );
    }

    // 4. Duplicate ACK (HTTP 200) vs Newly Created (HTTP 201)
    if (result.isDuplicate) {
      return NextResponse.json(
        {
          success: true,
          duplicate: true,
          message: 'Duplicate packet acknowledged',
          reading: result.reading,
          timestamp: new Date().toISOString(),
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        reading: result.reading,
        alertsTriggered: (result.triggeredAlerts || []).map((a) => ({
          id: a.id,
          type: a.type,
          severity: a.severity,
          title: a.title,
        })),
        timestamp: new Date().toISOString(),
      },
      { status: 201 }
    );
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
    const nodeId = nodeIdParam ? nodeIdParam.trim() : undefined;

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
