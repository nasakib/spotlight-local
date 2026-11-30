#!/usr/bin/env node
// Backfill the local vector store from Firestore.
//
// Usage:
//   FIREBASE_SERVICE_ACCOUNT_BASE64=... AZURE_OPENAI_ENDPOINT=... AZURE_OPENAI_KEY=... \
//     node scripts/backfill-vectors.mjs data/vector/vectors.jsonl
//
// Only posts that are eligible for search (shown on the map, with text and
// coordinates) are embedded, matching the privacy gate in index-post.ts.
import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';
import ngeohash from 'ngeohash';

const outPath = process.argv[2] || 'data/vector/vectors.jsonl';
const DIMENSIONS = Number(process.env.LOCAL_VECTOR_DIMENSIONS || 768);
const endpoint = (process.env.AZURE_OPENAI_ENDPOINT || '').replace(/\/+$/, '');
const apiKey = process.env.AZURE_OPENAI_KEY || '';
const deployment = process.env.AZURE_OPENAI_EMBED_DEPLOYMENT || 'text-embedding-3-small';
const apiVersion = process.env.AZURE_OPENAI_API_VERSION || '2024-10-21';

if (!endpoint || !apiKey) {
  console.error('AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_KEY are required.');
  process.exit(1);
}

function credential() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (inline) {
    const parsed = JSON.parse(Buffer.from(inline, 'base64').toString('utf8'));
    return admin.credential.cert(parsed);
  }
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (json) return admin.credential.cert(JSON.parse(json));
  return admin.credential.applicationDefault();
}

admin.initializeApp({ credential: credential(), projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID });

async function embed(text) {
  const url = endpoint + '/openai/deployments/' + encodeURIComponent(deployment)
    + '/embeddings?api-version=' + encodeURIComponent(apiVersion);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: text, dimensions: DIMENSIONS }),
  });
  if (!response.ok) throw new Error('embedding failed (' + response.status + '): ' + (await response.text()).slice(0, 200));
  const body = await response.json();
  const vector = body.data?.[0]?.embedding;
  if (!Array.isArray(vector)) throw new Error('embedding response had no vector');
  if (vector.length !== DIMENSIONS) throw new Error('embedding dimension ' + vector.length + ' != ' + DIMENSIONS);
  return vector;
}

const db = admin.firestore();
const snapshot = await db.collection('social_posts').get();

const rows = [];
let skipped = 0;
for (const doc of snapshot.docs) {
  const post = doc.data();
  const eligible = post.showOnMap
    && typeof post.content === 'string' && post.content.trim().length > 0
    && typeof post.latitude === 'number' && typeof post.longitude === 'number';
  if (!eligible) { skipped += 1; continue; }

  try {
    const vector = await embed(post.content.trim());
    const metadata = {
      firestoreId: doc.id,
      type: 'post',
      content_preview: post.content.trim().slice(0, 240),
      latitude: post.latitude,
      longitude: post.longitude,
      geohash_prefix: (post.geohash || ngeohash.encode(post.latitude, post.longitude, 4)).slice(0, 4),
      ...(post.city ? { city: post.city } : {}),
      ...(post.state ? { state: post.state } : {}),
      createdAt: Date.now(),
    };
    rows.push(JSON.stringify({ ns: 'default', id: doc.id, v: vector, m: metadata }));
    console.log('embedded', doc.id, post.content.trim().slice(0, 40));
  } catch (error) {
    skipped += 1;
    console.warn('skip', doc.id, error.message);
  }
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, rows.length ? rows.join('\n') + '\n' : '', 'utf8');
console.log('wrote ' + rows.length + ' vectors to ' + outPath + ' (skipped ' + skipped + ')');
