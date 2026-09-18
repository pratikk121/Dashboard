import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/store';

export async function GET() {
  try {
    const store = getStore();
    return NextResponse.json({
      alerts: store.alerts,
      activeCount: store.alerts.filter((a) => a.status === 'ACTIVE').length,
      criticalCount: store.alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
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

    const store = getStore();
    const alert = store.alerts.find((a) => a.id === alertId);

    if (!alert) {
      return NextResponse.json({ error: `Alert ${alertId} not found` }, { status: 404 });
    }

    const now = new Date().toISOString();

    if (action === 'acknowledge') {
      alert.status = 'ACKNOWLEDGED';
      alert.acknowledgedAt = now;
      alert.acknowledgedBy = operatorName || 'Command Center Dispatcher';
      if (operatorNotes) {
        alert.message += ` [Ack Notes: ${operatorNotes}]`;
      }
    } else if (action === 'resolve') {
      alert.status = 'RESOLVED';
      alert.resolvedAt = now;
      alert.resolvedBy = operatorName || 'Command Center Dispatcher';
      if (operatorNotes) {
        alert.message += ` [Resolution Notes: ${operatorNotes}]`;
      }

      // If no active critical alerts for this node remain, restore status to ONLINE
      const remainingCritical = store.alerts.some(
        (a) => a.nodeId === alert.nodeId && a.status === 'ACTIVE' && a.severity === 'CRITICAL'
      );
      if (!remainingCritical) {
        const node = store.nodes.get(alert.nodeId);
        if (node) {
          node.status = 'ONLINE';
        }
      }
    } else {
      return NextResponse.json({ error: `Invalid action '${action}'. Use 'acknowledge' or 'resolve'.` }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      alert,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
