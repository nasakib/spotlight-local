import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { generateEmbedding } from '../vector/embeddings';
import { getPineconeIndex } from '../vector/pinecone';

export const indexNewPost = onDocumentCreated('social_posts/{postId}', async (event) => {
  const data = event.data?.data();
  if (!data?.content) {
    console.log(`Skipping vector indexing for ${event.params.postId} - no content`);
    return;
  }

  try {
    const embedding = await generateEmbedding(data.content);
    const index = getPineconeIndex();

    await index.namespace('posts').upsert([{
      id: event.params.postId,
      values: embedding,
      metadata: {
        type: 'post',
        authorId: data.authorUserId || data.authorBusinessPageId || 'unknown',
        content_preview: data.content.substring(0, 200),
        city: data.city || '',
        state: data.state || '',
        latitude: data.latitude || 0,
        longitude: data.longitude || 0,
        createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
        firestoreId: event.params.postId,
      }
    }]);

    console.log(`Successfully indexed post ${event.params.postId} to Pinecone`);
  } catch (error) {
    console.error(`Error indexing post ${event.params.postId}:`, error);
  }
});
