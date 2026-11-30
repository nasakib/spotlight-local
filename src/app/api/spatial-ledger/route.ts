import { NextRequest, NextResponse } from 'next/server';
import {
  CapitalEdge,
  MerchantNode,
  RoutingMode,
  createDefaultSpatialDemandNetwork,
  evaluateSpatialNetworkState,
  settleSpatialTransfer,
} from '@/services/server/finance/ledger';

export async function GET() {
  const network = createDefaultSpatialDemandNetwork();
  const evaluation = evaluateSpatialNetworkState(network.nodes, network.edges);
  return NextResponse.json({
    service: 'Spotlight Local Spatial Ledger',
    ...network,
    evaluation,
  });
}

interface SpatialLedgerActionBody {
  action?: 'evaluate' | 'settle_batch';
  nodes?: MerchantNode[];
  edges?: CapitalEdge[];
  routingModeOverride?: RoutingMode;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SpatialLedgerActionBody;
    const defaults = createDefaultSpatialDemandNetwork();
    const nodes = Array.isArray(body.nodes) && body.nodes.length > 0 ? body.nodes : defaults.nodes;
    const rawEdges = Array.isArray(body.edges) && body.edges.length > 0 ? body.edges : defaults.edges;

    const edges = body.routingModeOverride
      ? rawEdges.map((e) => ({ ...e, routingMode: body.routingModeOverride! }))
      : rawEdges;

    const evaluation = evaluateSpatialNetworkState(nodes, edges);

    if (body.action === 'settle_batch') {
      const receipts = edges.map((edge) =>
        settleSpatialTransfer({
          edgeId: edge.id,
          sourceId: edge.sourceId,
          targetId: edge.targetId,
          amountCents: edge.amountCents,
          routingMode: edge.routingMode,
        })
      );
      return NextResponse.json({
        service: 'Spotlight Local Spatial Ledger',
        evaluation,
        receipts,
      });
    }

    return NextResponse.json({
      service: 'Spotlight Local Spatial Ledger',
      evaluation,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid spatial ledger payload' },
      { status: 400 }
    );
  }
}
