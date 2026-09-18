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
    // 1. Fail-closed server authentication validation
    const expectedKey = process.env.GATEWAY_API_KEY;
    if (!expectedKey || expectedKey.trim() === '' || expectedKey === 'replace_with_secure_gateway_token_here' || expectedKey === 'wfc-live-hw-token-alpha') {
      console.error('[SECURITY ALERT] GATEWAY_API_KEY is missing or configured with insecure placeholder on server. Refusing ingestion (fail-closed).');
      return NextResponse.json(
        { error: 'Server misconfiguration: Ingestion authentication not configured.' },
        { status: 500 }
      );
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();

    if (!token && !apiKeyHeader) {
      return NextResponse.json(
        { error: 'Unauthorized gateway: Missing API key in Authorization Bearer or x-api-key header.' },
        { status: 401 }
      );
    }

    if (token !== expectedKey && apiKeyHeader !== expectedKey) {
      return NextResponse.json(
        { error: 'Unauthorized gateway: Invalid API key.' },
        { status: 401 }
      );
    }

    // 2. Body size protection (Reject payloads > 64 KB)
    const contentLength = parseInt(req.headers.get('content-length') || '0', 10);
    if (contentLength > 65536) {
      return NextResponse.json(
        { error: 'Payload too large: Ingestion packet exceeds 64 KB limit.' },
        { status: 413 }
      );
    }

    // 3. Parse request body (JSON or text)
    let payload: IngestionPayload = {};
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        payload = await req.json();
      } catch {
        return NextResponse.json(
          { error: 'Malformed JSON payload.' },
          { status: 400 }
        );
      }
    } else {
      const text = await req.text();
      if (text.length > 65536) {
        return NextResponse.json(
          { error: 'Payload too large: Ingestion packet exceeds 64 KB limit.' },
          { status: 413 }
        );
      }
      payload = { rawPayload: text.trim() };
    }

    if (!payload.rawPayload && !payload.payload && payload.nodeId === undefined && payload.temperature === undefined) {
      return NextResponse.json(
        { error: 'Invalid telemetry payload: Expected JSON telemetry object or raw LoRa string.' },
        { status: 400 }
      );
    }

    // 4. Persist reading with physical validation & deduplication
    const result = await persistTelemetryReading(payload);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Ingestion failed.' },
        { status: result.statusCode || 400 }
      );
    }

    // 5. Duplicate ACK (HTTP 200) vs Newly Created (HTTP 201)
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
    // Return concise operational errors, never leak internal DB credentials or stack traces
    console.error('Unhandled telemetry ingestion exception:', error);
    return NextResponse.json({ error: 'Internal ingestion error occurred.' }, { status: 500 });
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
