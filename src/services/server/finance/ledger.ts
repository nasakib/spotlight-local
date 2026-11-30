import * as crypto from 'crypto';

export type RoutingMode = 'CLOUD_HUB' | 'PEER_TO_PEER';

export const CLOUD_FRICTION_BPS = 300; // 3.00% Centralized Cloud Toll
export const P2P_FRICTION_BPS = 0;     // 0.00% Direct Peer-to-Peer Settlement
export const CLOUD_LATENCY_MS = 180;
export const P2P_LATENCY_MS = 4;

export interface MerchantNode {
  id: string;
  name: string;
  category: string;
  demandScore: number;       // [0..100]
  precisionWeight: number;   // [0.1..2.0] \Pi weighting
  balanceCents: number;
  position: [number, number, number];
  isCloudHub?: boolean;
}

export interface CapitalEdge {
  id: string;
  sourceId: string;
  targetId: string;
  amountCents: number;
  routingMode: RoutingMode;
}

export interface GraphLaplacianMetrics {
  nodeOrder: string[];
  eigenvalues: number[];
  fiedlerValue: number;        // \lambda_2 (Algebraic Connectivity)
  spectralGap: number;         // \lambda_2 / \lambda_max
  effectiveResistance: number; // Kirchhoff index R_eff
  fiedlerVector: Record<string, number>;
  connectedComponents: number;
  isConnected: boolean;
}

export interface LedgerSettlementRecord {
  txId: string;
  edgeId: string;
  sourceId: string;
  targetId: string;
  routingMode: RoutingMode;
  grossCents: number;
  frictionFeeCents: number;
  netDeliveredCents: number;
  latencyMs: number;
  hmacSignature: string;
  timestamp: string;
}

export interface SpatialNetworkEvaluation {
  grossVolumeCents: number;
  totalFrictionCents: number;
  netDeliveredCents: number;
  frictionPenaltyPct: number;
  avgLatencyMs: number;
  cloudRoutedRatio: number;
  p2pEdgeCount: number;
  cloudEdgeCount: number;
  laplacian: GraphLaplacianMetrics;
  optimizationScore: number;
  isOptimalP2P: boolean;
}

function getLedgerSecret(): string {
  return process.env.STRIPE_SECRET_KEY || 'spotlight-local-spatial-ledger-key';
}

export function signSpatialLedgerPayload(payload: Record<string, unknown>): string {
  return crypto
    .createHmac('sha256', getLedgerSecret())
    .update(JSON.stringify(payload))
    .digest('hex');
}

/**
 * Computes exact eigenvalues & Fiedler vector of the real symmetric Graph Laplacian L = D - A
 * using Jacobi cyclic rotations (zero external linear algebra dependencies).
 */
export function computeGraphLaplacianMetrics(
  nodes: readonly MerchantNode[],
  edges: readonly CapitalEdge[]
): GraphLaplacianMetrics {
  const merchants = nodes.filter((n) => !n.isCloudHub);
  const n = merchants.length;
  const nodeOrder = merchants.map((m) => m.id);

  if (n === 0) {
    return {
      nodeOrder: [],
      eigenvalues: [],
      fiedlerValue: 0,
      spectralGap: 0,
      effectiveResistance: Infinity,
      fiedlerVector: {},
      connectedComponents: 0,
      isConnected: false,
    };
  }

  const indexMap = new Map<string, number>();
  merchants.forEach((m, idx) => indexMap.set(m.id, idx));

  // Weighted adjacency & degree matrix for direct P2P merchant channels
  const L: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );

  const adjList: number[][] = Array.from({ length: n }, () => []);

  for (const edge of edges) {
    if (edge.routingMode !== 'PEER_TO_PEER') {
      // Cloud-routed flows bypass direct merchant mesh topology, leaving P2P Laplacian disconnected
      continue;
    }
    const i = indexMap.get(edge.sourceId);
    const j = indexMap.get(edge.targetId);
    if (i === undefined || j === undefined || i === j) continue;

    // Conductance weight normalized around $100 flow = 1.0 scaled by mean precision
    const piMean = 0.5 * (merchants[i].precisionWeight + merchants[j].precisionWeight);
    const weight = Math.max(0.1, (edge.amountCents / 10000) * piMean);

    L[i][j] -= weight;
    L[j][i] -= weight;
    L[i][i] += weight;
    L[j][j] += weight;

    adjList[i].push(j);
    adjList[j].push(i);
  }

  // BFS for connected components
  const visited = new Array<boolean>(n).fill(false);
  let connectedComponents = 0;
  for (let start = 0; start < n; start++) {
    if (visited[start]) continue;
    connectedComponents++;
    const queue = [start];
    visited[start] = true;
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const nxt of adjList[curr]) {
        if (!visited[nxt]) {
          visited[nxt] = true;
          queue.push(nxt);
        }
      }
    }
  }

  // Jacobi eigenvalue iteration on real symmetric L (6x6 converges in < 30 sweeps)
  const A = L.map((row) => [...row]);
  const maxSweeps = 40;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOffDiag = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const absVal = Math.abs(A[i][j]);
        if (absVal > maxOffDiag) {
          maxOffDiag = absVal;
          p = i;
          q = j;
        }
      }
    }
    if (maxOffDiag < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r === p || r === q) continue;
      const arp = A[r][p];
      const arq = A[r][q];
      A[r][p] = c * arp - s * arq;
      A[p][r] = A[r][p];
      A[r][q] = s * arp + c * arq;
      A[q][r] = A[r][q];
    }

    for (let r = 0; r < n; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  // Sort eigenpairs ascending
  const pairs = Array.from({ length: n }, (_, k) => ({
    val: Math.abs(A[k][k]) < 1e-9 ? 0 : Number(A[k][k].toFixed(6)),
    vec: V.map((row) => row[k]),
  })).sort((a, b) => a.val - b.val);

  const eigenvalues = pairs.map((p) => p.val);
  const fiedlerValue = n > 1 ? pairs[1].val : 0;
  const lambdaMax = eigenvalues[n - 1] || 0;
  const spectralGap = lambdaMax > 1e-9 ? Number((fiedlerValue / lambdaMax).toFixed(6)) : 0;

  let effectiveResistance = Infinity;
  if (connectedComponents === 1 && fiedlerValue > 1e-7) {
    let invSum = 0;
    for (let k = 1; k < n; k++) {
      invSum += 1 / Math.max(1e-7, pairs[k].val);
    }
    effectiveResistance = Number((n * invSum).toFixed(4));
  }

  const fiedlerVector: Record<string, number> = {};
  if (n > 1) {
    merchants.forEach((m, idx) => {
      fiedlerVector[m.id] = Number(pairs[1].vec[idx].toFixed(5));
    });
  }

  return {
    nodeOrder,
    eigenvalues,
    fiedlerValue,
    spectralGap,
    effectiveResistance,
    fiedlerVector,
    connectedComponents,
    isConnected: connectedComponents === 1,
  };
}

/**
 * Settles a spatial capital transfer across either the Centralized Cloud Node (3% toll + 180ms lag)
 * or direct Peer-to-Peer mesh clearing (0% toll + 4ms lag) with HMAC-SHA256 signature.
 */
export function settleSpatialTransfer(params: {
  edgeId: string;
  sourceId: string;
  targetId: string;
  amountCents: number;
  routingMode: RoutingMode;
}): LedgerSettlementRecord {
  const grossCents = Math.max(0, Math.round(params.amountCents));
  const feeBps = params.routingMode === 'CLOUD_HUB' ? CLOUD_FRICTION_BPS : P2P_FRICTION_BPS;
  const frictionFeeCents = Math.round((grossCents * feeBps) / 10000);
  const netDeliveredCents = grossCents - frictionFeeCents;
  const latencyMs = params.routingMode === 'CLOUD_HUB' ? CLOUD_LATENCY_MS : P2P_LATENCY_MS;
  const timestamp = new Date().toISOString();
  const txId = `sl-tx-${crypto.randomBytes(6).toString('hex')}`;

  const hmacSignature = signSpatialLedgerPayload({
    txId,
    edgeId: params.edgeId,
    sourceId: params.sourceId,
    targetId: params.targetId,
    routingMode: params.routingMode,
    grossCents,
    frictionFeeCents,
    netDeliveredCents,
    latencyMs,
    timestamp,
  });

  return {
    txId,
    edgeId: params.edgeId,
    sourceId: params.sourceId,
    targetId: params.targetId,
    routingMode: params.routingMode,
    grossCents,
    frictionFeeCents,
    netDeliveredCents,
    latencyMs,
    hmacSignature,
    timestamp,
  };
}

/**
 * Evaluates full Spotlight Local network economics and Graph Laplacian telemetry.
 */
export function evaluateSpatialNetworkState(
  nodes: readonly MerchantNode[],
  edges: readonly CapitalEdge[]
): SpatialNetworkEvaluation {
  let grossVolumeCents = 0;
  let totalFrictionCents = 0;
  let weightedLatencySum = 0;
  let p2pEdgeCount = 0;
  let cloudEdgeCount = 0;

  for (const edge of edges) {
    const gross = Math.max(0, Math.round(edge.amountCents));
    const isCloud = edge.routingMode === 'CLOUD_HUB';
    const fee = isCloud ? Math.round((gross * CLOUD_FRICTION_BPS) / 10000) : 0;
    const latency = isCloud ? CLOUD_LATENCY_MS : P2P_LATENCY_MS;

    grossVolumeCents += gross;
    totalFrictionCents += fee;
    weightedLatencySum += gross * latency;

    if (isCloud) cloudEdgeCount++;
    else p2pEdgeCount++;
  }

  const netDeliveredCents = grossVolumeCents - totalFrictionCents;
  const frictionPenaltyPct =
    grossVolumeCents > 0 ? Number(((totalFrictionCents / grossVolumeCents) * 100).toFixed(2)) : 0;
  const avgLatencyMs =
    grossVolumeCents > 0 ? Number((weightedLatencySum / grossVolumeCents).toFixed(1)) : 0;
  const totalEdges = Math.max(1, edges.length);
  const cloudRoutedRatio = Number((cloudEdgeCount / totalEdges).toFixed(4));

  const laplacian = computeGraphLaplacianMetrics(nodes, edges);

  const p2pScore = (1 - cloudRoutedRatio) * 55;
  const spectralScore = Math.min(45, laplacian.fiedlerValue * 25);
  const optimizationScore = Math.round(p2pScore + spectralScore);
  const isOptimalP2P =
    cloudEdgeCount === 0 &&
    p2pEdgeCount > 0 &&
    laplacian.isConnected &&
    laplacian.fiedlerValue >= 1.0;

  return {
    grossVolumeCents,
    totalFrictionCents,
    netDeliveredCents,
    frictionPenaltyPct,
    avgLatencyMs,
    cloudRoutedRatio,
    p2pEdgeCount,
    cloudEdgeCount,
    laplacian,
    optimizationScore,
    isOptimalP2P,
  };
}

export function createDefaultSpatialDemandNetwork(): {
  nodes: MerchantNode[];
  edges: CapitalEdge[];
} {
  const nodes: MerchantNode[] = [
    {
      id: 'cloud-monolith',
      name: 'Centralized Cloud Node',
      category: 'Legacy Toll Processor (3% Fee)',
      demandScore: 0,
      precisionWeight: 0.5,
      balanceCents: 0,
      position: [0, 2.85, 0],
      isCloudHub: true,
    },
    {
      id: 'm-roastery',
      name: 'Solstice Roastery',
      category: 'Coffee & Provisions',
      demandScore: 88,
      precisionWeight: 1.2,
      balanceCents: 185000,
      position: [-3.1, 0.2, -1.8],
    },
    {
      id: 'm-bakery',
      name: 'Hearth & Grain',
      category: 'Artisan Bakery',
      demandScore: 82,
      precisionWeight: 1.0,
      balanceCents: 142000,
      position: [0.2, 0.2, -2.9],
    },
    {
      id: 'm-apothecary',
      name: 'Mycos Botanicals',
      category: 'Natural Apothecary',
      demandScore: 76,
      precisionWeight: 1.1,
      balanceCents: 164000,
      position: [3.1, 0.2, -1.4],
    },
    {
      id: 'm-market',
      name: 'Piedmont Commons',
      category: 'Neighborhood Grocer',
      demandScore: 91,
      precisionWeight: 1.3,
      balanceCents: 240000,
      position: [2.7, 0.2, 2.1],
    },
    {
      id: 'm-foundry',
      name: 'ClothOS Compute Co-op',
      category: 'Local Edge Compute',
      demandScore: 79,
      precisionWeight: 1.15,
      balanceCents: 198000,
      position: [-0.4, 0.2, 2.8],
    },
    {
      id: 'm-press',
      name: 'Apostrophie Press',
      category: 'Design & Print Studio',
      demandScore: 74,
      precisionWeight: 1.0,
      balanceCents: 129000,
      position: [-3.0, 0.2, 1.7],
    },
  ];

  const edges: CapitalEdge[] = [
    { id: 'e-roast-bake', sourceId: 'm-roastery', targetId: 'm-bakery', amountCents: 14500, routingMode: 'CLOUD_HUB' },
    { id: 'e-bake-apoth', sourceId: 'm-bakery', targetId: 'm-apothecary', amountCents: 11200, routingMode: 'CLOUD_HUB' },
    { id: 'e-apoth-mkt', sourceId: 'm-apothecary', targetId: 'm-market', amountCents: 16800, routingMode: 'CLOUD_HUB' },
    { id: 'e-mkt-fnd', sourceId: 'm-market', targetId: 'm-foundry', amountCents: 19200, routingMode: 'CLOUD_HUB' },
    { id: 'e-fnd-press', sourceId: 'm-foundry', targetId: 'm-press', amountCents: 12600, routingMode: 'CLOUD_HUB' },
    { id: 'e-press-roast', sourceId: 'm-press', targetId: 'm-roastery', amountCents: 13400, routingMode: 'CLOUD_HUB' },
    { id: 'e-roast-mkt', sourceId: 'm-roastery', targetId: 'm-market', amountCents: 15800, routingMode: 'CLOUD_HUB' },
  ];

  return { nodes, edges };
}
