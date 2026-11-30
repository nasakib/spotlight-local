import {
  clampModerationConfidence,
  type TribeModerationAction,
  type TribeModerationPolicy,
} from './policy';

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

export function getModerationActionSeverity(action: TribeModerationAction): number {
  return ACTION_SEVERITY[action];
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
    };
  }

  if (aiAutoHide && reportsAutoHide) {
    reasonParts.push('AI and reports align strongly');
    return {
      action: 'quarantine',
      reasonSummary: reasonParts.join(' • ') || 'AI and reports align strongly.',
    };
  }

  if (aiAutoHide) {
    reasonParts.push('AI confidence crossed auto-hide threshold');
    return {
      action: 'hide',
      reasonSummary: reasonParts.join(' • ') || 'AI confidence crossed auto-hide threshold.',
    };
  }

  if (reportsAutoLock) {
    reasonParts.push('report volume crossed lock threshold');
    return {
      action: 'lock',
      reasonSummary: reasonParts.join(' • ') || 'Report volume crossed lock threshold.',
    };
  }

  if (aiEscalates || reportsEscalate) {
    reasonParts.push('borderline signals routed to human review');
    return {
      action: 'escalate',
      reasonSummary: reasonParts.join(' • ') || 'Signals require human review.',
    };
  }

  return {
    action: 'no_action',
    reasonSummary: reasonParts.join(' • ') || 'Signals remain below tribe policy thresholds.',
  };
}

export function getEffectiveAutomaticAction(
  proposedAction: TribeModerationAction,
  current: { hidden?: boolean; commentsLocked?: boolean; quarantined?: boolean } | undefined,
): TribeModerationAction {
  const currentAction = current?.quarantined
    ? 'quarantine'
    : current?.hidden
      ? 'hide'
      : current?.commentsLocked
        ? 'lock'
        : 'no_action';

  return ACTION_SEVERITY[currentAction] > ACTION_SEVERITY[proposedAction]
    ? currentAction
    : proposedAction;
}

export function applyTribeModerationAction(
  action: TribeModerationAction,
  current: { hidden?: boolean; commentsLocked?: boolean; quarantined?: boolean } | undefined,
): { hidden: boolean; commentsLocked: boolean; quarantined: boolean } {
  const nextState = {
    hidden: current?.hidden ?? false,
    commentsLocked: current?.commentsLocked ?? false,
    quarantined: current?.quarantined ?? false,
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