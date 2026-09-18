import { NextResponse } from 'next/server';

/**
 * POST /api/simulate (DISABLED)
 * 
 * In accordance with Phase 5 Production & Real Hardware Architecture:
 * The simulator has been decommissioned.
 * All telemetry must originate from physical ESP32 sensors via the USB Serial Python Bridge.
 */
export async function POST() {
  return NextResponse.json(
    { 
      error: 'Simulation endpoint disabled. Physical hardware ingestion pipeline is authoritative.',
      pipeline: 'ESP32 Sensor -> LoRa SX1278 -> ESP32 Gateway -> USB Serial -> Python Bridge -> /api/telemetry'
    },
    { status: 410 }
  );
}

export async function GET() {
  return NextResponse.json(
    { 
      error: 'Simulation endpoint disabled. Physical hardware ingestion pipeline is authoritative.' 
    },
    { status: 410 }
  );
}
