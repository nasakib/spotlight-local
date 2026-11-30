import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';

import { appendCommentEscalationDecision, evaluateTribePostModeration } from './shared';

export const onModerationReportCreated = onDocumentCreated(
  {
    document: 'tribes/{tribeId}/reports/{reportId}',
    region: 'us-central1',
    memory: '256MiB',
    timeoutSeconds: 30,
    retry: false,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const reportData = snap.data();
    const tribeId = event.params.tribeId;
    const reportId = event.params.reportId;
    const targetId = typeof reportData.targetId === 'string' ? reportData.targetId : '';
    const targetType = reportData.targetType === 'comment' ? 'comment' : 'post';
    const reporterId = typeof reportData.reporterId === 'string' ? reportData.reporterId : undefined;

    if (!tribeId || !targetId) return;

    const db = getFirestore();

    try {
      if (targetType === 'comment') {
        await appendCommentEscalationDecision({
          db,
          tribeId,
          reportId,
          targetId,
          reason: typeof reportData.reason === 'string' ? reportData.reason : '',
          reporterId,
        });
        return;
      }

      const postSnap = await db.collection('social_posts').doc(targetId).get();
      if (!postSnap.exists) {
        logger.warn('[Moderation] Report target not found', { tribeId, reportId, targetId });
        return;
      }

      await evaluateTribePostModeration({
        db,
        tribeId,
        postId: targetId,
        postData: postSnap.data() || {},
        triggerSource: 'report',
        relatedReportId: reportId,
      });
    } catch (error) {
      logger.error('[Moderation] Error processing report trigger', {
        error,
        tribeId,
        reportId,
        targetId,
      });
    }
  },
);