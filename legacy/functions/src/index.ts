import { initializeApp } from 'firebase-admin/app';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';

import { vectorizePost } from './pinecone/vectorizePost';
import { PINECONE_API_KEY } from './pinecone/client';

initializeApp();

/**
 * onPostCreated
 * -------------
 * Fires for every new document in `social_posts`. Delegates to
 * `vectorizePost`, which itself enforces the E2E privacy boundary
 * (private_e2e posts are dropped before any external call is made).
 *
 * The handler always resolves successfully so a transient Pinecone
 * error does not put the function into a retry loop that could amplify
 * cost or leak partial data.
 */
export const onPostCreated = onDocumentCreated(
  {
    document: 'social_posts/{postId}',
    region: 'us-central1',
    secrets: [PINECONE_API_KEY],
    // No retries — failures are recorded on the doc for backfill instead.
    retry: false,
    memory: '512MiB',
    timeoutSeconds: 60,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) {
      logger.warn('onPostCreated: event.data is undefined');
      return;
    }

    const result = await vectorizePost(event.params.postId, snap.data() as never);
    logger.info('onPostCreated: done', { postId: event.params.postId, ...result });
  },
);

// ── Scheduled cleanup ──
export { cleanupExpiredStatuses } from './cleanup-expired-statuses';

// ── Demand aggregation (nightly cron) ──
export { aggregateDemandSignals } from './demand-aggregator';

// ── Notifications ──
export { onNewFollower } from './notifications/onNewFollower';
export { onPlanInvite } from './notifications/onPlanInvite';
export { onNearbyDeal } from './notifications/onNearbyDeal';
export { onNewComment } from './notifications/onNewComment';
export { indexNewPost } from './notifications/indexNewPost';
export { onLocationUpdate } from './notifications/onLocationUpdate';

// ── AI Moderation ──
export { moderateTribePost } from './moderation/moderateCommunityPost';
export { onModerationReportCreated } from './moderation/onModerationReportCreated';

// ── Geocoding ──
export { geocodeEvent } from './geocodeEvent';
