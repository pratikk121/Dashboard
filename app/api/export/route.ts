import { NextRequest, NextResponse } from 'next/server';
import { getTelemetryReadings } from '@/lib/db/service';

/**
 * GET /api/export
 * Exports persistent telemetry records from Supabase PostgreSQL in CSV or JSON format.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const format = searchParams.get('format') || 'csv';
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam, 10) : 5000;

    const { readings } = await getTelemetryReadings({ limit });

    if (format === 'json') {
      return NextResponse.json({
        exportDate: new Date().toISOString(),
        totalReadings: readings.length,
        readings,
      });
    }

    // CSV format
    const headers = [
      'PacketSeq',
      'Timestamp',
      'NodeID',
      'TemperatureC',
      'HumidityPct',
      'SmokeADC',
      'FlameDetected',
      'FlameRawADC',
      'RSSI_dBm',
      'SNR_dB',
      'BatteryVolts',
      'GatewayID',
      'RawPayload',
    ];

    const rows = readings.map((r) => [
      r.packetSequence ?? '',
      r.timestamp,
      r.nodeId,
      r.temperature,
      r.humidity,
      r.smokeAdc,
      r.flameDetected ? 1 : 0,
      r.flameRaw,
      r.rssi,
      r.snr,
      r.batteryVoltage,
      r.gatewayId,
      `"${(r.rawPayload || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="wildfire_telemetry_${Date.now()}.csv"`,
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Export failed';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
