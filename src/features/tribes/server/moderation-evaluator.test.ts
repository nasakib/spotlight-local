import { describe, expect, it } from 'vitest';

import { evaluateTribeModeration, applyTribeModerationAction } from './moderation-evaluator';
import { getDefaultTribeModerationPolicy } from './moderation-policy';

describe('tribe moderation evaluator', () => {
  const policy = getDefaultTribeModerationPolicy();

  it('auto-hides high-confidence violations', () => {
    const result = evaluateTribeModeration({
      policy,
      aiLabel: 'harassment',
      aiConfidence: 0.97,
      reportCount: 1,
      uniqueReporterCount: 1,
      weightedReportCount: 1,
    });

    expect(result.action).toBe('hide');
    expect(result.triggeredBy).toBe('ai');
  });

  it('escalates ambiguous borderline signals', () => {
    const result = evaluateTribeModeration({
      policy,
      aiLabel: 'off_topic',
      aiConfidence: 0.62,
      reportCount: 1,
      uniqueReporterCount: 1,
      weightedReportCount: 1,
    });

    expect(result.action).toBe('escalate');
    expect(result.reasonSummary).toContain('human review');
  });

  it('takes no action when signals stay below thresholds', () => {
    const result = evaluateTribeModeration({
      policy,
      aiLabel: 'safe',
      aiConfidence: 0.2,
      reportCount: 0,
      uniqueReporterCount: 0,
      weightedReportCount: 0,
    });

    expect(result.action).toBe('no_action');
  });

  it('supports manual false-positive overrides', () => {
    const result = applyTribeModerationAction('override_false_positive', {
      hidden: true,
      commentsLocked: true,
      quarantined: true,
      latestAction: 'quarantine',
      reportCount: 4,
      uniqueReporterCount: 3,
    });

    expect(result.hidden).toBe(false);
    expect(result.commentsLocked).toBe(false);
    expect(result.quarantined).toBe(false);
    expect(result.latestAction).toBe('override_false_positive');
  });
});
