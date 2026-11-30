'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { verifyIdToken } from '@/lib/server-auth';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { appendModerationDecision, mapModerationDecisionDoc } from '@/features/tribes/server/moderation-log';
import { applyTribeModerationAction } from '@/features/tribes/server/moderation-evaluator';
import {
  isTribeModeratorRole,
  type TribeModerationDashboardReport,
  type TribeModerationDecisionRecord,
} from '@/features/tribes/server/moderation-policy';

export type ModerationReport = TribeModerationDashboardReport;

interface ModerationActionResult {
  success?: boolean;
  error?: string;
  decision?: TribeModerationDecisionRecord;
  reportStatus?: ModerationReport['status'];
}

interface StoredReportData {
  reporterId?: string;
  targetId?: string;
  targetType?: 'post' | 'comment';
  reason?: string;
  status?: ModerationReport['status'];
  adminNotes?: string;
}

/**
 * Ensures the acting user is an admin of the specified tribe.
 */
async function assertTribeAdmin(db: FirebaseFirestore.Firestore, idToken: string, tribeId: string): Promise<string> {
  const decoded = await verifyIdToken(idToken);
  const adminId = decoded.uid;
  
  const memberDoc = await db
    .collection(COLLECTIONS.TRIBES)
    .doc(tribeId)
    .collection(SUBCOLLECTIONS.MEMBERS)
    .doc(adminId)
    .get();

  if (!memberDoc.exists || !isTribeModeratorRole(memberDoc.data()?.role)) {
    throw new Error('Unauthorized: You must be a tribe admin to perform this action.');
  }

  return adminId;
}

async function getTargetReportStats(
  db: FirebaseFirestore.Firestore,
  tribeId: string,
  targetId: string,
  targetType: 'post' | 'comment',
) {
  const reportsSnap = await db.collection(COLLECTIONS.TRIBES)
    .doc(tribeId)
    .collection(SUBCOLLECTIONS.REPORTS)
    .where('targetId', '==', targetId)
    .where('targetType', '==', targetType)
    .get();

  const activeReports = reportsSnap.docs.filter((doc) => doc.data().status !== 'dismissed');
  const uniqueReporterCount = new Set(
    activeReports
      .map((doc) => doc.data().reporterId)
      .filter((reporterId): reporterId is string => typeof reporterId === 'string' && reporterId.length > 0),
  ).size;

  return {
    reportCount: activeReports.length,
    uniqueReporterCount,
  };
}

async function getReportContext(
  db: FirebaseFirestore.Firestore,
  tribeId: string,
  reportId: string,
) {
  const reportRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.REPORTS).doc(reportId);
  const reportDoc = await reportRef.get();
  if (!reportDoc.exists) {
    throw new Error('Report not found.');
  }

  const reportData = (reportDoc.data() || {}) as StoredReportData;
  const targetType = reportData.targetType === 'comment' ? 'comment' : 'post';
  const targetId = typeof reportData.targetId === 'string' ? reportData.targetId : '';
  if (!targetId) {
    throw new Error('Report target is missing.');
  }

  if (targetType !== 'post') {
    const stats = await getTargetReportStats(db, tribeId, targetId, targetType);
    return {
      reportRef,
      reportData,
      targetId,
      targetType,
      stats,
      targetPreview: undefined,
      reportedActorId: undefined,
      targetPath: undefined,
      aiLabel: undefined,
      aiConfidence: undefined,
    };
  }

  const postRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(targetId);
  const postDoc = await postRef.get();
  const postData = postDoc.data() || {};
  const stats = await getTargetReportStats(db, tribeId, targetId, targetType);

  return {
    reportRef,
    reportData,
    targetId,
    targetType,
    stats,
    targetPreview: typeof postData.content === 'string' ? postData.content.slice(0, 220) : undefined,
    reportedActorId:
      typeof postData.authorUserId === 'string'
        ? postData.authorUserId
        : typeof postData.authorBusinessPageId === 'string'
          ? postData.authorBusinessPageId
          : undefined,
    targetPath: postRef.path,
    aiLabel:
      typeof postData.aiModeration?.category === 'string'
        ? postData.aiModeration.category
        : undefined,
    aiConfidence:
      typeof postData.aiModeration?.confidence === 'number'
        ? postData.aiModeration.confidence
        : undefined,
  };
}

async function loadDecisionContext(
  db: FirebaseFirestore.Firestore,
  tribeId: string,
  decisionId: string,
) {
  const decisionRef = db.collection(COLLECTIONS.TRIBES)
    .doc(tribeId)
    .collection(SUBCOLLECTIONS.MODERATION_DECISIONS)
    .doc(decisionId);
  const decisionDoc = await decisionRef.get();
  if (!decisionDoc.exists) {
    throw new Error('Moderation decision not found.');
  }

  const decision = mapModerationDecisionDoc(decisionDoc);
  if (decision.sourceContentType !== 'post') {
    throw new Error('This moderation action currently supports post content only.');
  }

  const targetPath = decision.targetPath || `${COLLECTIONS.SOCIAL_POSTS}/${decision.sourceContentId}`;
  const contentRef = db.doc(targetPath);
  const contentDoc = await contentRef.get();
  if (!contentDoc.exists) {
    throw new Error('Target content no longer exists.');
  }

  return {
    decision,
    contentRef,
    contentData: contentDoc.data() || {},
  };
}

async function applyReportReview(
  db: FirebaseFirestore.Firestore,
  adminId: string,
  tribeId: string,
  reportId: string,
  action: TribeModerationDecisionRecord['action'],
  nextStatus: ModerationReport['status'],
  defaultNote: string,
  adminNotes?: string,
): Promise<ModerationActionResult> {
  const context = await getReportContext(db, tribeId, reportId);
  const note = adminNotes?.trim() || defaultNote;

  await context.reportRef.update(sanitizeForFirestore({
    status: nextStatus,
    adminNotes: note,
    reviewedBy: adminId,
    reviewedAt: FieldValue.serverTimestamp(),
  }));

  const decision = await appendModerationDecision(db, {
    tribeId,
    sourceContentId: context.targetId,
    sourceContentType: context.targetType as TribeModerationDecisionRecord['sourceContentType'],
    action,
    decisionMode: 'manual',
    triggerSource: 'manual',
    reasonSummary: note,
    reportCount: context.stats.reportCount,
    uniqueReporterCount: context.stats.uniqueReporterCount,
    weightedReportCount: context.stats.reportCount,
    aiLabel: context.aiLabel,
    aiConfidence: context.aiConfidence,
    contentPreview: context.targetPreview,
    reportedActorId: context.reportedActorId,
    targetPath: context.targetPath,
    relatedReportId: reportId,
    adminNotes: note,
  });

  return {
    success: true,
    decision,
    reportStatus: nextStatus,
  };
}

async function applyContentOverride(
  db: FirebaseFirestore.Firestore,
  tribeId: string,
  decisionId: string,
  adminId: string,
  action: 'restore' | 'unlock' | 'override_false_positive',
  adminNotes?: string,
): Promise<ModerationActionResult> {
  const { decision, contentRef, contentData } = await loadDecisionContext(db, tribeId, decisionId);
  const note = adminNotes?.trim() || (
    action === 'restore'
      ? 'Content restored after moderator review.'
      : action === 'unlock'
        ? 'Comments unlocked after moderator review.'
        : 'Marked as a false positive after moderator review.'
  );
  const nextState = applyTribeModerationAction(action, {
    hidden: Boolean(contentData.hidden),
    commentsLocked: Boolean(contentData.commentsLocked),
    quarantined: Boolean(contentData.quarantined),
  });

  const manualDecision = await appendModerationDecision(db, {
    tribeId,
    sourceContentId: decision.sourceContentId,
    sourceContentType: decision.sourceContentType,
    action,
    decisionMode: 'manual',
    triggerSource: 'manual',
    reasonSummary: note,
    reportCount: decision.reportCount,
    uniqueReporterCount: decision.uniqueReporterCount,
    weightedReportCount: decision.weightedReportCount ?? decision.reportCount,
    aiLabel: decision.aiLabel,
    aiConfidence: decision.aiConfidence,
    aiReason: decision.aiReason,
    contentPreview: decision.contentPreview,
    reportedActorId: decision.reportedActorId,
    reportedActorName: decision.reportedActorName,
    targetPath: decision.targetPath,
    relatedDecisionId: decisionId,
    adminNotes: note,
  });

  await contentRef.set(sanitizeForFirestore({
    hidden: nextState.hidden,
    commentsLocked: nextState.commentsLocked,
    quarantined: nextState.quarantined,
    moderationReason: note,
    moderatedAt: FieldValue.serverTimestamp(),
    moderationState: {
      latestAction: action,
      latestDecisionId: manualDecision.id,
      decisionMode: 'manual',
      triggerSource: 'manual',
      reasonSummary: note,
      reportCount: decision.reportCount,
      uniqueReporterCount: decision.uniqueReporterCount,
      weightedReportCount: decision.weightedReportCount ?? decision.reportCount,
      aiLabel: decision.aiLabel || null,
      aiConfidence: decision.aiConfidence ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    },
  }), { merge: true });

  return {
    success: true,
    decision: manualDecision,
  };
}

export async function dismissReportAction(idToken: string, tribeId: string, reportId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    return await applyReportReview(db, adminId, tribeId, reportId, 'dismiss_report', 'dismissed', 'Dismissed by moderator.', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to dismiss report' };
  }
}

export async function warnUserAction(idToken: string, tribeId: string, reportId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    return await applyReportReview(db, adminId, tribeId, reportId, 'warn', 'action_taken', 'Warning issued by moderator.', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to warn user' };
  }
}

export async function banUserAction(idToken: string, tribeId: string, reportId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    const context = await getReportContext(db, tribeId, reportId);

    if (context.reportedActorId) {
      await db.collection(COLLECTIONS.TRIBES)
        .doc(tribeId)
        .collection(SUBCOLLECTIONS.MEMBERS)
        .doc(context.reportedActorId)
        .delete()
        .catch(() => {});
    }

    return await applyReportReview(db, adminId, tribeId, reportId, 'ban', 'action_taken', 'Removed from tribe by moderator.', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to ban user' };
  }
}

export async function escalateReportAction(idToken: string, tribeId: string, reportId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    const context = await getReportContext(db, tribeId, reportId);
    const note = adminNotes?.trim() || 'Escalated to platform admin.';

    await db.collection(COLLECTIONS.PLATFORM_ESCALATIONS).add(sanitizeForFirestore({
        ...context.reportData,
        escalatedByAdmin: adminId,
        escalatedAt: FieldValue.serverTimestamp(),
        escalationNotes: note,
        originalTribeId: tribeId,
      }));

    return await applyReportReview(db, adminId, tribeId, reportId, 'escalate', 'action_taken', note, note);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to escalate report' };
  }
}

export async function restoreContentAction(idToken: string, tribeId: string, decisionId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    return await applyContentOverride(db, tribeId, decisionId, adminId, 'restore', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to restore content' };
  }
}

export async function unlockContentAction(idToken: string, tribeId: string, decisionId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    return await applyContentOverride(db, tribeId, decisionId, adminId, 'unlock', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to unlock content' };
  }
}

export async function overrideFalsePositiveAction(idToken: string, tribeId: string, decisionId: string, adminNotes?: string): Promise<ModerationActionResult> {
  try {
    const db = await getAdminFirestore();
    const adminId = await assertTribeAdmin(db, idToken, tribeId);
    return await applyContentOverride(db, tribeId, decisionId, adminId, 'override_false_positive', adminNotes);
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to override moderation decision' };
  }
}

