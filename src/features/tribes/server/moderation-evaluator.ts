import {
  clampModerationConfidence,
  type TribeContentModerationStateSnapshot,
  type TribeModerationAction,
  type TribeModerationPolicy,
} from './moderation-policy';

export interface TribeModerationEvaluationInput {
  policy: TribeModerationPolicy;
  aiLabel?: string | null;
  aiConfidence?: number | null;
  reportCount: number;
  uniqueReporterCount: number;
  weightedReportCount?: number;
  isHighTrustActor?: boolean;
}

export interface TribeModerationEvaluationResult {
  action: TribeModerationAction;
  reasonSummary: string;
  triggeredBy: 'ai' | 'reports' | 'both';
  severity: number;
}

const ACTION_SEVERITY: Record<TribeModerationAction, number> = {
  no_action: 0,
  escalate: 1,
  lock: 2,
  hide: 3,
  quarantine: 4,
  restore: 0,
  unlock: 0,
  override_false_positive: 0,
  dismiss_report: 0,
  warn: 0,
  ban: 0,
};

function getSignalSource(aiTriggered: boolean, reportTriggered: boolean): 'ai' | 'reports' | 'both' {
  if (aiTriggered && reportTriggered) return 'both';
  if (aiTriggered) return 'ai';
  return 'reports';
}

function getCurrentAutomaticAction(
  current?: Partial<TribeContentModerationStateSnapshot>,
): TribeModerationAction {
  if (!current) return 'no_action';
  if (current.quarantined) return 'quarantine';
  if (current.hidden) return 'hide';
  if (current.commentsLocked) return 'lock';
  return 'no_action';
}

export function getModerationActionSeverity(action: TribeModerationAction): number {
  return ACTION_SEVERITY[action];
}

export function getEffectiveAutomaticAction(
  proposedAction: TribeModerationAction,
  current?: Partial<TribeContentModerationStateSnapshot>,
): TribeModerationAction {
  const currentAction = getCurrentAutomaticAction(current);
  return ACTION_SEVERITY[currentAction] > ACTION_SEVERITY[proposedAction]
    ? currentAction
    : proposedAction;
}

export function evaluateTribeModeration(
  input: TribeModerationEvaluationInput,
): TribeModerationEvaluationResult {
  const aiConfidence = clampModerationConfidence(input.aiConfidence);
  const weightedReportCount = input.weightedReportCount ?? input.reportCount;
  const aiEscalates = aiConfidence >= input.policy.escalateToHuman.minAiConfidence;
  const reportsEscalate =
    weightedReportCount >= input.policy.escalateToHuman.minReports ||
    input.uniqueReporterCount >= input.policy.escalateToHuman.minUniqueReporters;
  const aiAutoHide = aiConfidence >= input.policy.autoHide.minAiConfidence;
  const reportsAutoHide =
    weightedReportCount >= input.policy.autoHide.minReports &&
    input.uniqueReporterCount >= input.policy.autoHide.minUniqueReporters;
  const reportsAutoLock =
    weightedReportCount >= input.policy.autoLock.minReports &&
    input.uniqueReporterCount >= input.policy.autoLock.minUniqueReporters;
  const signalSource = getSignalSource(aiEscalates, reportsEscalate);
  const reasonParts: string[] = [];

  if (input.aiLabel && aiConfidence > 0) {
    reasonParts.push(`${input.aiLabel} confidence ${Math.round(aiConfidence * 100)}%`);
  }

  if (input.reportCount > 0) {
    reasonParts.push(
      `${input.reportCount} report${input.reportCount === 1 ? '' : 's'} from ${input.uniqueReporterCount} reporter${input.uniqueReporterCount === 1 ? '' : 's'}`,
    );
  }

  if (input.isHighTrustActor && (aiEscalates || reportsEscalate)) {
    reasonParts.push('privileged actor requires human review');
    return {
      action: 'escalate',
      reasonSummary: reasonParts.join(' • ') || 'Privileged actor requires human review.',
      triggeredBy: signalSource,
      severity: ACTION_SEVERITY.escalate,
    };
  }

  if (aiAutoHide && reportsAutoHide) {
    reasonParts.push('AI and reports align strongly');
    return {
      action: 'quarantine',
      reasonSummary: reasonParts.join(' • ') || 'AI and reports align strongly.',
      triggeredBy: 'both',
      severity: ACTION_SEVERITY.quarantine,
    };
  }

  if (aiAutoHide) {
    reasonParts.push('AI confidence crossed auto-hide threshold');
    return {
      action: 'hide',
      reasonSummary: reasonParts.join(' • ') || 'AI confidence crossed auto-hide threshold.',
      triggeredBy: 'ai',
      severity: ACTION_SEVERITY.hide,
    };
  }

  if (reportsAutoLock) {
    reasonParts.push('report volume crossed lock threshold');
    return {
      action: 'lock',
      reasonSummary: reasonParts.join(' • ') || 'Report volume crossed lock threshold.',
      triggeredBy: 'reports',
      severity: ACTION_SEVERITY.lock,
    };
  }

  if (aiEscalates || reportsEscalate) {
    reasonParts.push('borderline signals routed to human review');
    return {
      action: 'escalate',
      reasonSummary: reasonParts.join(' • ') || 'Signals require human review.',
      triggeredBy: signalSource,
      severity: ACTION_SEVERITY.escalate,
    };
  }

  return {
    action: 'no_action',
    reasonSummary: reasonParts.join(' • ') || 'Signals remain below tribe policy thresholds.',
    triggeredBy: signalSource,
    severity: ACTION_SEVERITY.no_action,
  };
}

export function applyTribeModerationAction(
  action: TribeModerationAction,
  current?: Partial<TribeContentModerationStateSnapshot>,
): TribeContentModerationStateSnapshot {
  const nextState: TribeContentModerationStateSnapshot = {
    hidden: current?.hidden ?? false,
    commentsLocked: current?.commentsLocked ?? false,
    quarantined: current?.quarantined ?? false,
    latestAction: action,
    latestDecisionId: current?.latestDecisionId,
    decisionMode: current?.decisionMode,
    triggerSource: current?.triggerSource,
    reasonSummary: current?.reasonSummary,
    reportCount: current?.reportCount ?? 0,
    uniqueReporterCount: current?.uniqueReporterCount ?? 0,
    weightedReportCount: current?.weightedReportCount,
    aiLabel: current?.aiLabel,
    aiConfidence: current?.aiConfidence,
    updatedAt: current?.updatedAt,
  };

  switch (action) {
    case 'hide':
      nextState.hidden = true;
      break;
    case 'lock':
      nextState.commentsLocked = true;
      break;
    case 'quarantine':
      nextState.hidden = true;
      nextState.commentsLocked = true;
      nextState.quarantined = true;
      break;
    case 'restore':
      nextState.hidden = false;
      nextState.quarantined = false;
      break;
    case 'unlock':
      nextState.commentsLocked = false;
      nextState.quarantined = false;
      break;
    case 'override_false_positive':
      nextState.hidden = false;
      nextState.commentsLocked = false;
      nextState.quarantined = false;
      break;
    default:
      break;
  }

  return nextState;
}
