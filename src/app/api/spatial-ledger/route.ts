import { NextRequest, NextResponse } from 'next/server';
import {
  CapitalEdge,
  MerchantNode,
  RoutingMode,
  createDefaultSpatialDemandNetwork,
  evaluateSpatialNetworkState,
  settleSpatialTransfer,
} from '@/services/server/finance/ledger';
import { ApiError, apiErrorResponse, clientIp, enforceRateLimit, requireUid } from '@/lib/http/api-guard';
import { createLogger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('spatial-ledger');

const MAX_NODES = 200;
const MAX_EDGES = 500;

interface SpatialLedgerActionBody {
  action?: 'evaluate' | 'settle_batch';
  nodes?: MerchantNode[];
  edges?: CapitalEdge[];
  routingModeOverride?: RoutingMode;
}

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(`spatial-ledger:get:${clientIp(request)}`, 60, 60_000);
    const network = createDefaultSpatialDemandNetwork();
    const evaluation = evaluateSpatialNetworkState(network.nodes, network.edges);
    return NextResponse.json({
      service: 'Spotlight Local Spatial Ledger',
      ...network,
      evaluation,
    });
  } catch (error: unknown) {
    if (!(error instanceof ApiError)) log.error('spatial ledger GET failed', error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    // Custom-graph simulation is CPU-heavy: authenticated callers only, bounded input.
    const uid = await requireUid(request);
    enforceRateLimit(`spatial-ledger:${uid}`, 20, 60_000);

    const body = (await request.json().catch(() => null)) as SpatialLedgerActionBody | null;
    if (!body || typeof body !== 'object') {
      throw new ApiError(400, 'Invalid spatial ledger payload.');
    }
    if (body.action !== undefined && body.action !== 'evaluate' && body.action !== 'settle_batch') {
      throw new ApiError(400, 'Invalid spatial ledger payload.');
    }
    if (body.nodes !== undefined && (!Array.isArray(body.nodes) || body.nodes.length > MAX_NODES)) {
      throw new ApiError(400, `At most ${MAX_NODES} nodes per request.`);
    }
    if (body.edges !== undefined && (!Array.isArray(body.edges) || body.edges.length > MAX_EDGES)) {
      throw new ApiError(400, `At most ${MAX_EDGES} edges per request.`);
    }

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
  } catch (error: unknown) {
    if (!(error instanceof ApiError)) log.error('spatial ledger POST failed', error);
    return apiErrorResponse(error, 'Invalid spatial ledger payload.');
  }
}
