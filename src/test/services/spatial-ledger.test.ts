import { describe, expect, it } from 'vitest';
import {
  CLOUD_FRICTION_BPS,
  CLOUD_LATENCY_MS,
  P2P_FRICTION_BPS,
  P2P_LATENCY_MS,
  computeGraphLaplacianMetrics,
  createDefaultSpatialDemandNetwork,
  evaluateSpatialNetworkState,
  settleSpatialTransfer,
} from '@/services/server/finance/ledger';

describe('Spotlight Local spatial demand ledger & Graph Laplacian', () => {
  it('incurs 3% friction penalty and 180ms latency when routed through Centralized Cloud Node', () => {
    const receipt = settleSpatialTransfer({
      edgeId: 'e-1',
      sourceId: 'm-roastery',
      targetId: 'm-bakery',
      amountCents: 10000,
      routingMode: 'CLOUD_HUB',
    });

    expect(CLOUD_FRICTION_BPS).toBe(300);
    expect(receipt.frictionFeeCents).toBe(300);
    expect(receipt.netDeliveredCents).toBe(9700);
    expect(receipt.latencyMs).toBe(CLOUD_LATENCY_MS);
    expect(receipt.hmacSignature).toMatch(/^[0-9a-f]{64}$/);
  });

  it('delivers 0% friction and 4ms latency when routed directly peer-to-peer', () => {
    const receipt = settleSpatialTransfer({
      edgeId: 'e-1',
      sourceId: 'm-roastery',
      targetId: 'm-bakery',
      amountCents: 10000,
      routingMode: 'PEER_TO_PEER',
    });

    expect(P2P_FRICTION_BPS).toBe(0);
    expect(receipt.frictionFeeCents).toBe(0);
    expect(receipt.netDeliveredCents).toBe(10000);
    expect(receipt.latencyMs).toBe(P2P_LATENCY_MS);
  });

  it('optimizes Graph Laplacian algebraic connectivity (lambda_2) when converting Cloud edges to P2P', () => {
    const { nodes, edges } = createDefaultSpatialDemandNetwork();
    const cloudEval = evaluateSpatialNetworkState(nodes, edges);

    expect(cloudEval.frictionPenaltyPct).toBe(3);
    expect(cloudEval.avgLatencyMs).toBe(CLOUD_LATENCY_MS);
    expect(cloudEval.laplacian.fiedlerValue).toBe(0);
    expect(cloudEval.laplacian.isConnected).toBe(false);
    expect(cloudEval.isOptimalP2P).toBe(false);

    const p2pEdges = edges.map((e) => ({ ...e, routingMode: 'PEER_TO_PEER' as const }));
    const p2pEval = evaluateSpatialNetworkState(nodes, p2pEdges);

    expect(p2pEval.frictionPenaltyPct).toBe(0);
    expect(p2pEval.avgLatencyMs).toBe(P2P_LATENCY_MS);
    expect(p2pEval.laplacian.isConnected).toBe(true);
    expect(p2pEval.laplacian.fiedlerValue).toBeGreaterThan(1.0);
    expect(p2pEval.laplacian.effectiveResistance).toBeLessThan(Infinity);
    expect(p2pEval.isOptimalP2P).toBe(true);

    const laplacian = computeGraphLaplacianMetrics(nodes, p2pEdges);
    expect(laplacian.eigenvalues[0]).toBe(0);
    expect(Object.keys(laplacian.fiedlerVector)).toHaveLength(6);
  });
});
