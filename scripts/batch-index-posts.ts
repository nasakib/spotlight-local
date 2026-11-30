import { config } from 'dotenv';
config({ path: '.env.local' });

import * as admin from 'firebase-admin';
import { generateEmbedding } from '../src/services/server/vector/embeddings';
import { upsertVector } from '../src/services/server/vector/index-manager';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '', 'base64').toString())),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
}
const db = admin.firestore();

async function batchIndexPosts() {
  console.log('Initializing Pinecone and Vertex AI/Gemini...');
  
  console.log('Fetching recent posts from Firestore...');
  const snap = await db.collection('social_posts')
    .orderBy('createdAt', 'desc')
    .limit(1000)
    .get();

  console.log(`Found ${snap.docs.length} posts to index.`);
  let count = 0;

  for (const doc of snap.docs) {
    const data = doc.data();
    if (!data.content) {
      console.log(`Skipping post ${doc.id} due to empty content`);
      continue;
    }

    try {
      console.log(`[${count + 1}/${snap.docs.length}] Embedding post ${doc.id}...`);
      const embedding = await generateEmbedding(data.content);
      
      await upsertVector({
        id: doc.id,
        values: embedding,
        metadata: {
          type: 'post',
          authorId: data.authorUserId || data.authorBusinessPageId || 'unknown',
          content_preview: data.content?.substring(0, 200) || '',
          city: data.city || '',
          state: data.state || '',
          latitude: data.latitude || 0,
          longitude: data.longitude || 0,
          createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
          firestoreId: doc.id,
        },
      });
      console.log(`   Upserted vector for ${doc.id}`);
      count++;
    } catch (e) {
      console.error(`Failed to index post ${doc.id}:`, e);
    }
  }

  console.log(`Successfully indexed ${count} posts.`);
}

batchIndexPosts().catch(console.error).finally(() => process.exit(0));
