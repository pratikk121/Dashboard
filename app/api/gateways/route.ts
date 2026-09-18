import { NextRequest, NextResponse } from 'next/server';
import { getGateways, createGateway, updateGateway, deleteGateway } from '@/lib/db/service';
import { GatewayInput } from '@/lib/types';

export async function GET() {
  try {
    const { gateways } = await getGateways();
    return NextResponse.json({
      gateways,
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

    const input: GatewayInput = {
      gateway_id: body.gateway_id || body.gatewayId || body.id,
      name: body.name,
      description: body.description,
      location: body.location,
      latitude: body.latitude !== undefined ? Number(body.latitude) : undefined,
      longitude: body.longitude !== undefined ? Number(body.longitude) : undefined,
      status: body.status || 'ONLINE',
    };

    if (!input.gateway_id || !input.gateway_id.trim()) {
      return NextResponse.json({ error: 'Gateway ID is required.' }, { status: 400 });
    }
    if (!input.name || !input.name.trim()) {
      return NextResponse.json({ error: 'Gateway Name is required.' }, { status: 400 });
    }

    const result = await createGateway(input);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      gateway: result.gateway,
    }, { status: 201 });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const gatewayId = body.gateway_id || body.gatewayId || body.id;

    if (!gatewayId) {
      return NextResponse.json({ error: 'Gateway ID is required for update.' }, { status: 400 });
    }

    const updates: Partial<GatewayInput> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.description !== undefined) updates.description = body.description;
    if (body.location !== undefined) updates.location = body.location;
    if (body.latitude !== undefined) updates.latitude = Number(body.latitude);
    if (body.longitude !== undefined) updates.longitude = Number(body.longitude);
    if (body.status !== undefined) updates.status = body.status;

    const result = await updateGateway(gatewayId, updates);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      gateway: result.gateway,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let gatewayId = searchParams.get('gateway_id') || searchParams.get('gatewayId') || searchParams.get('id');

    if (!gatewayId) {
      try {
        const body = await req.json();
        gatewayId = body.gateway_id || body.gatewayId || body.id;
      } catch {
        // body was empty or not json
      }
    }

    if (!gatewayId) {
      return NextResponse.json({ error: 'Gateway ID is required for deletion.' }, { status: 400 });
    }

    const result = await deleteGateway(gatewayId);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      action: result.action,
      message: result.message,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
