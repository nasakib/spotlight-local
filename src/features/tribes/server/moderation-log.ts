import { FieldValue } from 'firebase-admin/firestore';

import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { sanitizeForFirestore } from '@/shared/utils/firestore';

import type { TribeModerationDecisionRecord } from './moderation-policy';

interface AppendModerationDecisionInput {
  tribeId: string;
  sourceContentId: string;
  sourceContentType: TribeModerationDecisionRecord['sourceContentType'];
  action: TribeModerationDecisionRecord['action'];
  decisionMode: TribeModerationDecisionRecord['decisionMode'];
  triggerSource: TribeModerationDecisionRecord['triggerSource'];
  reasonSummary: string;
  reportCount: number;
  uniqueReporterCount: number;
  weightedReportCount?: number;
  aiLabel?: string | null;
  aiConfidence?: number | null;
  aiReason?: string | null;
  contentPreview?: string;
  reportedActorId?: string | null;
  reportedActorName?: string | null;
  targetPath?: string;
  relatedDecisionId?: string;
  relatedReportId?: string;
  adminNotes?: string;
}

function getDecisionCollection(db: FirebaseFirestore.Firestore, tribeId: string) {
  return db.collection(COLLECTIONS.TRIBES)
    .doc(tribeId)
    .collection(SUBCOLLECTIONS.MODERATION_DECISIONS);
}

export function mapModerationDecisionDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot,
): TribeModerationDecisionRecord {
  const data = (doc.data() || {}) as Record<string, unknown>;

  return {
    id: doc.id,
    tribeId: (data.tribeId as string) || doc.ref.parent.parent?.id || '',
    sourceContentId: (data.sourceContentId as string) || '',
    sourceContentType: data.sourceContentType === 'comment' ? 'comment' : 'post',
    action: (data.action as TribeModerationDecisionRecord['action']) || 'no_action',
    decisionMode: data.decisionMode === 'manual' ? 'manual' : 'automatic',
    triggerSource: data.triggerSource === 'manual'
      ? 'manual'
      : data.triggerSource === 'report'
        ? 'report'
        : 'ai',
    reasonSummary: (data.reasonSummary as string) || 'No summary recorded.',
    reportCount: Number(data.reportCount ?? 0),
    uniqueReporterCount: Number(data.uniqueReporterCount ?? 0),
    weightedReportCount: typeof data.weightedReportCount === 'number' ? data.weightedReportCount : undefined,
    aiLabel: typeof data.aiLabel === 'string' ? data.aiLabel : undefined,
    aiConfidence: typeof data.aiConfidence === 'number' ? data.aiConfidence : undefined,
    aiReason: typeof data.aiReason === 'string' ? data.aiReason : undefined,
    contentPreview: typeof data.contentPreview === 'string' ? data.contentPreview : undefined,
    reportedActorId: typeof data.reportedActorId === 'string' ? data.reportedActorId : undefined,
    reportedActorName: typeof data.reportedActorName === 'string' ? data.reportedActorName : undefined,
    targetPath: typeof data.targetPath === 'string' ? data.targetPath : undefined,
    relatedDecisionId: typeof data.relatedDecisionId === 'string' ? data.relatedDecisionId : undefined,
    relatedReportId: typeof data.relatedReportId === 'string' ? data.relatedReportId : undefined,
    adminNotes: typeof data.adminNotes === 'string' ? data.adminNotes : undefined,
    createdAt: serializeTimestamp(data.createdAt) || new Date().toISOString(),
  };
}

export async function appendModerationDecision(
  db: FirebaseFirestore.Firestore,
  input: AppendModerationDecisionInput,
): Promise<TribeModerationDecisionRecord> {
  const ref = getDecisionCollection(db, input.tribeId).doc();
  const createdAt = new Date().toISOString();

  await ref.set(sanitizeForFirestore({
    ...input,
    aiLabel: input.aiLabel || null,
    aiConfidence: input.aiConfidence ?? null,
    aiReason: input.aiReason || null,
    contentPreview: input.contentPreview || null,
    reportedActorId: input.reportedActorId || null,
    reportedActorName: input.reportedActorName || null,
    targetPath: input.targetPath || null,
    relatedDecisionId: input.relatedDecisionId || null,
    relatedReportId: input.relatedReportId || null,
    adminNotes: input.adminNotes || null,
    createdAt: FieldValue.serverTimestamp(),
  }));

  return {
    id: ref.id,
    tribeId: input.tribeId,
    sourceContentId: input.sourceContentId,
    sourceContentType: input.sourceContentType,
    action: input.action,
    decisionMode: input.decisionMode,
    triggerSource: input.triggerSource,
    reasonSummary: input.reasonSummary,
    reportCount: input.reportCount,
    uniqueReporterCount: input.uniqueReporterCount,
    weightedReportCount: input.weightedReportCount,
    aiLabel: input.aiLabel ?? undefined,
    aiConfidence: input.aiConfidence ?? undefined,
    aiReason: input.aiReason ?? undefined,
    contentPreview: input.contentPreview,
    reportedActorId: input.reportedActorId ?? undefined,
    reportedActorName: input.reportedActorName ?? undefined,
    targetPath: input.targetPath,
    relatedDecisionId: input.relatedDecisionId,
    relatedReportId: input.relatedReportId,
    adminNotes: input.adminNotes,
    createdAt,
  };
}
