import { getDistanceInMeters } from '@/services/server/geohash';

const TOKEN_PATTERN = /[a-z0-9]+/g;
const BM25_K1 = 1.2;
const BM25_B = 0.75;

const FIELD_BOOSTS = {
  title: 3.2,
  venue: 2.4,
  category: 2.1,
  authorName: 1.3,
  description: 1.15,
  content: 1,
} as const;

type RankableField = keyof typeof FIELD_BOOSTS;

export interface HybridSearchCandidate {
  firestoreId: string;
  vectorScore?: number;
  title?: string;
  venue?: string;
  category?: string;
  authorName?: string;
  description?: string;
  content?: string;
  createdAt?: string;
  latitude?: number;
  longitude?: number;
  isFeatured?: boolean;
  authorAuthTier?: number;
}

export interface HybridSearchOptions {
  latitude?: number;
  longitude?: number;
  radiusMiles?: number;
  now?: Date;
}

export interface HybridScoreBreakdown {
  vector: number;
  lexical: number;
  recency: number;
  local: number;
  featured: number;
  trust: number;
  final: number;
  matchedTokens: string[];
}

export type RankedHybridSearchCandidate<T extends HybridSearchCandidate = HybridSearchCandidate> = T & {
  finalScore: number;
  debug: HybridScoreBreakdown;
};

interface CandidateFieldStats {
  fieldLengths: Record<RankableField, number>;
  combinedTokenSet: Set<string>;
}

function normalizeText(value?: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value?: string): string[] {
  return normalizeText(value).match(TOKEN_PATTERN) ?? [];
}

function buildTokenCounts(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  tokens.forEach((token) => {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  });
  return counts;
}

function levenshteinDistance(left: string, right: string): number {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    let diagonal = previous[0];
    previous[0] = leftIndex + 1;

    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      const current = previous[rightIndex + 1];
      const substitutionCost = left[leftIndex] === right[rightIndex] ? 0 : 1;

      previous[rightIndex + 1] = Math.min(
        previous[rightIndex + 1] + 1,
        previous[rightIndex] + 1,
        diagonal + substitutionCost,
      );
      diagonal = current;
    }
  }

  return previous[right.length];
}

function hasNearTokenMatch(queryToken: string, candidateTokens: Iterable<string>): boolean {
  for (const token of candidateTokens) {
    if (token === queryToken) {
      return true;
    }

    if (Math.abs(token.length - queryToken.length) > 1) {
      continue;
    }

    if (token.startsWith(queryToken) || queryToken.startsWith(token)) {
      return true;
    }

    if (queryToken.length >= 4 && levenshteinDistance(token, queryToken) <= 1) {
      return true;
    }
  }

  return false;
}

function normalizeScore(value: number, minValue: number, maxValue: number): number {
  if (maxValue === minValue) {
    return value > 0 ? 1 : 0;
  }

  return (value - minValue) / (maxValue - minValue);
}

function getRecencyBoost(createdAt: string | undefined, now: Date): number {
  if (!createdAt) {
    return 0;
  }

  const createdAtMs = Date.parse(createdAt);
  if (Number.isNaN(createdAtMs)) {
    return 0;
  }

  const ageDays = Math.max(0, (now.getTime() - createdAtMs) / (1000 * 60 * 60 * 24));
  return Math.exp(-ageDays / 21);
}

function getLocalBoost(candidate: HybridSearchCandidate, options: HybridSearchOptions): number {
  if (
    options.latitude == null ||
    options.longitude == null ||
    candidate.latitude == null ||
    candidate.longitude == null
  ) {
    return 0;
  }

  const radiusMeters = (options.radiusMiles ?? 5) * 1609.34;
  const distanceMeters = getDistanceInMeters(
    options.latitude,
    options.longitude,
    candidate.latitude,
    candidate.longitude,
  );

  return Math.exp(-distanceMeters / Math.max(radiusMeters, 1));
}

function getTrustBoost(authorAuthTier?: number): number {
  if (!authorAuthTier || authorAuthTier <= 1) {
    return 0;
  }

  return Math.min(1, authorAuthTier / 5);
}

export function rerankSearchCandidates<T extends HybridSearchCandidate>(
  query: string,
  candidates: T[],
  options: HybridSearchOptions = {},
): RankedHybridSearchCandidate<T>[] {
  const normalizedQuery = normalizeText(query);
  const queryTokens = tokenize(query);

  if (!normalizedQuery || queryTokens.length === 0 || candidates.length === 0) {
    return candidates
      .map((candidate) => ({
        ...candidate,
        finalScore: candidate.vectorScore ?? 0,
        debug: {
          vector: candidate.vectorScore ?? 0,
          lexical: 0,
          recency: 0,
          local: 0,
          featured: 0,
          trust: 0,
          final: candidate.vectorScore ?? 0,
          matchedTokens: [],
        },
      }))
      .sort((left, right) => right.finalScore - left.finalScore);
  }

  const candidateStats = new Map<string, CandidateFieldStats>();
  const averageFieldLengths: Record<RankableField, number> = {
    title: 0,
    venue: 0,
    category: 0,
    authorName: 0,
    description: 0,
    content: 0,
  };
  const docFrequency = new Map<string, number>();

  candidates.forEach((candidate) => {
    const fieldLengths = {
      title: tokenize(candidate.title).length,
      venue: tokenize(candidate.venue).length,
      category: tokenize(candidate.category).length,
      authorName: tokenize(candidate.authorName).length,
      description: tokenize(candidate.description).length,
      content: tokenize(candidate.content).length,
    } satisfies Record<RankableField, number>;

    const combinedTokenSet = new Set<string>([
      ...tokenize(candidate.title),
      ...tokenize(candidate.venue),
      ...tokenize(candidate.category),
      ...tokenize(candidate.authorName),
      ...tokenize(candidate.description),
      ...tokenize(candidate.content),
    ]);

    candidateStats.set(candidate.firestoreId, { fieldLengths, combinedTokenSet });

    (Object.keys(fieldLengths) as RankableField[]).forEach((field) => {
      averageFieldLengths[field] += fieldLengths[field];
    });

    queryTokens.forEach((token) => {
      if (combinedTokenSet.has(token) || hasNearTokenMatch(token, combinedTokenSet)) {
        docFrequency.set(token, (docFrequency.get(token) ?? 0) + 1);
      }
    });
  });

  const candidateCount = candidates.length;
  (Object.keys(averageFieldLengths) as RankableField[]).forEach((field) => {
    averageFieldLengths[field] = averageFieldLengths[field] / candidateCount || 1;
  });

  const scoredCandidates = candidates.map((candidate) => {
    const fieldTexts = {
      title: candidate.title,
      venue: candidate.venue,
      category: candidate.category,
      authorName: candidate.authorName,
      description: candidate.description,
      content: candidate.content,
    } satisfies Record<RankableField, string | undefined>;

    let lexicalRaw = 0;
    const matchedTokens = new Set<string>();

    (Object.keys(fieldTexts) as RankableField[]).forEach((field) => {
      const fieldTokens = tokenize(fieldTexts[field]);
      const fieldCounts = buildTokenCounts(fieldTokens);
      const fieldLength = Math.max(fieldTokens.length, 1);
      const averageLength = averageFieldLengths[field];

      queryTokens.forEach((token) => {
        const exactCount = fieldCounts.get(token) ?? 0;
        if (exactCount > 0) {
          matchedTokens.add(token);
          const idf = 1 + Math.log(1 + candidateCount / (1 + (docFrequency.get(token) ?? 0)));
          const tf = ((exactCount * (BM25_K1 + 1)) /
            (exactCount + BM25_K1 * (1 - BM25_B + BM25_B * (fieldLength / averageLength))));
          lexicalRaw += tf * idf * FIELD_BOOSTS[field];
          return;
        }

        if (hasNearTokenMatch(token, fieldCounts.keys())) {
          lexicalRaw += FIELD_BOOSTS[field] * 0.18;
        }
      });

      const normalizedFieldText = normalizeText(fieldTexts[field]);
      if (normalizedQuery.length >= 3 && normalizedFieldText.includes(normalizedQuery)) {
        lexicalRaw += FIELD_BOOSTS[field] * 0.65;
      }
    });

    const coverageBoost = matchedTokens.size / queryTokens.length;
    lexicalRaw += coverageBoost * 1.4;

    return {
      candidate,
      lexicalRaw,
      vectorRaw: candidate.vectorScore ?? 0,
      recencyRaw: getRecencyBoost(candidate.createdAt, options.now ?? new Date()),
      localRaw: getLocalBoost(candidate, options),
      featuredRaw: candidate.isFeatured ? 1 : 0,
      trustRaw: getTrustBoost(candidate.authorAuthTier),
      matchedTokens: Array.from(matchedTokens),
    };
  });

  const lexicalValues = scoredCandidates.map((candidate) => candidate.lexicalRaw);
  const vectorValues = scoredCandidates.map((candidate) => candidate.vectorRaw);
  const lexicalMin = Math.min(...lexicalValues);
  const lexicalMax = Math.max(...lexicalValues);
  const vectorMin = Math.min(...vectorValues);
  const vectorMax = Math.max(...vectorValues);

  return scoredCandidates
    .map(({ candidate, lexicalRaw, vectorRaw, recencyRaw, localRaw, featuredRaw, trustRaw, matchedTokens }) => {
      const lexical = normalizeScore(lexicalRaw, lexicalMin, lexicalMax);
      const vector = normalizeScore(vectorRaw, vectorMin, vectorMax);
      const final =
        lexical * 0.52 +
        vector * 0.31 +
        recencyRaw * 0.07 +
        localRaw * 0.05 +
        featuredRaw * 0.03 +
        trustRaw * 0.02;

      return {
        ...candidate,
        finalScore: final,
        debug: {
          vector,
          lexical,
          recency: recencyRaw,
          local: localRaw,
          featured: featuredRaw,
          trust: trustRaw,
          final,
          matchedTokens,
        },
      };
    })
    .sort((left, right) => {
      if (right.finalScore !== left.finalScore) {
        return right.finalScore - left.finalScore;
      }
      if (right.debug.lexical !== left.debug.lexical) {
        return right.debug.lexical - left.debug.lexical;
      }
      return right.debug.vector - left.debug.vector;
    });
}
