import { NextRequest, NextResponse } from 'next/server';
import { getSensorNodes, createSensorNode, updateSensorNode, deleteSensorNode } from '@/lib/db/service';
import { SensorNodeInput, NodeStatus } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const gatewayId = searchParams.get('gateway_id') || searchParams.get('gatewayId') || undefined;

    const { nodes, stats } = await getSensorNodes({ gatewayId });

    return NextResponse.json({
      nodes,
      stats,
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

    // Check if client sent an update command via POST
    if (body.action === 'update') {
      const nodeId = String(body.node_id || body.nodeId || body.id || '').trim();
      if (!nodeId) {
        return NextResponse.json({ error: 'Node ID is required for update.' }, { status: 400 });
      }
      const result = await updateSensorNode(nodeId, body);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, node: result.node });
    }

    const input: SensorNodeInput = {
      node_id: String(body.node_id || body.nodeId || body.id || '').trim(),
      name: String(body.name || '').trim(),
      gateway_id: String(body.gateway_id || body.gatewayId || '').trim(),
      sector: String(body.sector || '').trim(),
      latitude: body.latitude !== undefined && body.latitude !== null ? Number(body.latitude) : NaN,
      longitude: body.longitude !== undefined && body.longitude !== null ? Number(body.longitude) : NaN,
      elevation: body.elevation !== undefined && body.elevation !== null ? Number(body.elevation) : 0,
      status: (body.status as NodeStatus) || 'REGISTERED',
    };

    if (!input.node_id) {
      return NextResponse.json({ error: 'Sensor Node ID is required.' }, { status: 400 });
    }
    if (!input.name) {
      return NextResponse.json({ error: 'Sensor Node Name is required.' }, { status: 400 });
    }
    if (!input.gateway_id) {
      return NextResponse.json({ error: 'Target Gateway assignment is required.' }, { status: 400 });
    }
    if (!input.sector) {
      return NextResponse.json({ error: 'Sector classification is required.' }, { status: 400 });
    }
    if (input.latitude === undefined || isNaN(input.latitude) || input.latitude < -90 || input.latitude > 90) {
      return NextResponse.json({ error: 'Valid latitude between -90 and 90 is required.' }, { status: 400 });
    }
    if (input.longitude === undefined || isNaN(input.longitude) || input.longitude < -180 || input.longitude > 180) {
      return NextResponse.json({ error: 'Valid longitude between -180 and 180 is required.' }, { status: 400 });
    }

    const result = await createSensorNode(input);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      node: result.node,
    }, { status: 201 });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const nodeId = String(body.node_id || body.nodeId || body.id || '').trim();

    if (!nodeId) {
      return NextResponse.json({ error: 'Node ID is required for update.' }, { status: 400 });
    }

    const updates: Partial<SensorNodeInput> & { status?: NodeStatus } = {};
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.gateway_id !== undefined) updates.gateway_id = String(body.gateway_id).trim();
    if (body.gatewayId !== undefined) updates.gateway_id = String(body.gatewayId).trim();
    if (body.sector !== undefined) updates.sector = String(body.sector).trim();
    if (body.latitude !== undefined) updates.latitude = Number(body.latitude);
    if (body.longitude !== undefined) updates.longitude = Number(body.longitude);
    if (body.elevation !== undefined) updates.elevation = Number(body.elevation);
    if (body.status !== undefined) updates.status = body.status as NodeStatus;

    const result = await updateSensorNode(nodeId, updates);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      node: result.node,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let nodeId = searchParams.get('node_id') || searchParams.get('nodeId') || searchParams.get('id');

    if (!nodeId) {
      try {
        const body = await req.json();
        nodeId = body.node_id || body.nodeId || body.id;
      } catch {
        // empty body
      }
    }

    if (!nodeId) {
      return NextResponse.json({ error: 'Node ID is required for deletion.' }, { status: 400 });
    }

    const result = await deleteSensorNode(String(nodeId).trim());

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
