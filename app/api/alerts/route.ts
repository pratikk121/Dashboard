import { NextRequest, NextResponse } from 'next/server';
import { getIncidentAlerts, updateIncidentStatus } from '@/lib/db/service';

export async function GET() {
  try {
    const { alerts, activeCount, criticalCount } = await getIncidentAlerts();
    return NextResponse.json({
      alerts,
      activeCount,
      criticalCount,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { alertId, action, operatorName, operatorNotes } = body;

    if (!alertId || !action) {
      return NextResponse.json({ error: 'alertId and action are required' }, { status: 400 });
    }

    if (action !== 'acknowledge' && action !== 'resolve') {
      return NextResponse.json(
        { error: `Invalid action '${action}'. Use 'acknowledge' or 'resolve'.` },
        { status: 400 }
      );
    }

    const result = await updateIncidentStatus(
      alertId,
      action as 'acknowledge' | 'resolve',
      operatorName,
      operatorNotes
    );

    if (!result.success) {
      return NextResponse.json({ error: `Alert ${alertId} not found or failed to update` }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      alert: result.alert,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
