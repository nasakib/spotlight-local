export type TribeModerationAction =
  | 'no_action'
  | 'escalate'
  | 'hide'
  | 'lock'
  | 'quarantine'
  | 'restore'
  | 'unlock'
  | 'override_false_positive'
  | 'dismiss_report'
  | 'warn'
  | 'ban';

export interface TribeModerationThresholds {
  minAiConfidence: number;
  minReports: number;
  minUniqueReporters: number;
}

export interface TribeReporterWeightPolicy {
  verifiedUserMultiplier: number;
  moderatorMultiplier: number;
  adminMultiplier: number;
}

export interface TribeModerationPolicy {
  autoHide: TribeModerationThresholds;
  autoLock: TribeModerationThresholds;
  escalateToHuman: TribeModerationThresholds;
  reporterWeights: TribeReporterWeightPolicy;
}

export interface TribeAiModerationSignal {
  safe: boolean;
  category: string;
  reason: string;
  confidence: number;
}

const DEFAULT_POLICY: TribeModerationPolicy = {
  autoHide: {
    minAiConfidence: 0.92,
    minReports: 3,
    minUniqueReporters: 2,
  },
  autoLock: {
    minAiConfidence: 0.78,
    minReports: 2,
    minUniqueReporters: 2,
  },
  escalateToHuman: {
    minAiConfidence: 0.55,
    minReports: 1,
    minUniqueReporters: 1,
  },
  reporterWeights: {
    verifiedUserMultiplier: 1.2,
    moderatorMultiplier: 1.4,
    adminMultiplier: 1.6,
  },
};

function clampThresholds(
  raw: Partial<TribeModerationThresholds> | undefined,
  fallback: TribeModerationThresholds,
): TribeModerationThresholds {
  return {
    minAiConfidence: clampModerationConfidence(raw?.minAiConfidence ?? fallback.minAiConfidence),
    minReports: Math.max(0, Math.floor(raw?.minReports ?? fallback.minReports)),
    minUniqueReporters: Math.max(0, Math.floor(raw?.minUniqueReporters ?? fallback.minUniqueReporters)),
  };
}

function clampReporterWeights(
  raw: Partial<TribeReporterWeightPolicy> | undefined,
  fallback: TribeReporterWeightPolicy,
): TribeReporterWeightPolicy {
  return {
    verifiedUserMultiplier: Math.max(1, raw?.verifiedUserMultiplier ?? fallback.verifiedUserMultiplier),
    moderatorMultiplier: Math.max(1, raw?.moderatorMultiplier ?? fallback.moderatorMultiplier),
    adminMultiplier: Math.max(1, raw?.adminMultiplier ?? fallback.adminMultiplier),
  };
}

export function clampModerationConfidence(value: number | null | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 0;
  }

  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function normalizeTribeModerationPolicy(
  raw: Partial<TribeModerationPolicy> | null | undefined,
): TribeModerationPolicy {
  return {
    autoHide: clampThresholds(raw?.autoHide, DEFAULT_POLICY.autoHide),
    autoLock: clampThresholds(raw?.autoLock, DEFAULT_POLICY.autoLock),
    escalateToHuman: clampThresholds(raw?.escalateToHuman, DEFAULT_POLICY.escalateToHuman),
    reporterWeights: clampReporterWeights(raw?.reporterWeights, DEFAULT_POLICY.reporterWeights),
  };
}

export function getDefaultTribeModerationPolicy(): TribeModerationPolicy {
  return normalizeTribeModerationPolicy(DEFAULT_POLICY);
}

export function isTribeModeratorRole(role: unknown): boolean {
  if (typeof role !== 'string') return false;
  const normalizedRole = role.toUpperCase();
  return normalizedRole === 'ADMIN' || normalizedRole === 'MODERATOR';
}