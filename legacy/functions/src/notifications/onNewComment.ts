import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';
import { sendPushNotification } from './sender';

export const onNewComment = onDocumentCreated(
  {
    document: 'social_posts/{postId}/comments/{commentId}',
    region: 'us-central1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const { authorId, authorName } = data;
    const postId = event.params.postId;

    // Fetch the post to get the authorId
    const db = getFirestore();
    const postDoc = await db.collection('social_posts').doc(postId).get();
    if (!postDoc.exists) return;

    const postData = postDoc.data();
    const postAuthorId = postData?.authorId;

    if (!postAuthorId || postAuthorId === authorId) return;

    logger.info(`Sending new comment notification to post author ${postAuthorId}`);
    
    await sendPushNotification(
      postAuthorId,
      'New Comment',
      `${authorName || 'Someone'} commented on your post.`,
      `/pulse`
    );
  }
);
