import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { sendPushNotification } from './sender';

export const onPlanInvite = onDocumentCreated(
  {
    document: 'publicPlans/{planId}/invites/{inviteId}',
    region: 'us-central1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const { inviteeId, inviterName } = data;

    if (!inviteeId) return;

    logger.info(`Sending plan invite notification to ${inviteeId}`);
    
    await sendPushNotification(
      inviteeId,
      'New Plan Invite',
      `${inviterName || 'Someone'} invited you to a plan.`,
      `/planner`
    );
  }
);
