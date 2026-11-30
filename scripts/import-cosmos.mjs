#!/usr/bin/env node
/**
 * Import the Firestore REST export into Cosmos DB (SQL API) via REST.
 *
 *   COSMOS_ENDPOINT=https://<acct>.documents.azure.com:443/ \
 *   COSMOS_KEY=<primary master key> \
 *   COSMOS_DB=spotlight \
 *   node scripts/import-cosmos.mjs <exportDir> [--verify]
 *
 * Reads the *.jsonl files produced by the Firestore export, converts each
 * document (typed Firestore values -> plain JSON) and upserts it into the
 * container named after its collection. Retries on 429/449 throttling.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCosmosClient } from './cosmos-rest.mjs';
import { convertDocument } from './firestore-to-cosmos.mjs';

const endpoint = process.env.COSMOS_ENDPOINT;
const key = process.env.COSMOS_KEY;
const database = process.env.COSMOS_DB || 'spotlight';
const exportDir = process.argv[2];
const verify = process.argv.includes('--verify');

if (!endpoint || !key || !exportDir) {
  console.error('usage: COSMOS_ENDPOINT=... COSMOS_KEY=... node import-cosmos.mjs <exportDir> [--verify]');
  process.exit(1);
}

const client = createCosmosClient({ endpoint, key, database });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function upsertWithRetry(container, doc) {
  let attempt = 0;
  for (;;) {
    try {
      return await client.upsert(container, doc);
    } catch (error) {
      attempt += 1;
      const retryable = error.status === 429 || error.status === 449 || error.status === 503;
      if (!retryable || attempt > 6) throw error;
      await sleep(error.retryAfterMs || 400 * attempt);
    }
  }
}

async function main() {
  const files = fs.readdirSync(exportDir).filter((f) => f.endsWith('.jsonl'));
  const totals = {};
  let failed = 0;

  for (const file of files) {
    const lines = fs.readFileSync(path.join(exportDir, file), 'utf8').split('\n').filter(Boolean);
    if (!lines.length) continue;

    // group by real collection (subcollections may live in a different file name)
    const groups = new Map();
    for (const line of lines) {
      const doc = convertDocument(JSON.parse(line));
      if (!groups.has(doc._collection)) groups.set(doc._collection, []);
      groups.get(doc._collection).push(doc);
    }

    for (const [container, docs] of groups) {
      let count = 0;
      for (const doc of docs) {
        try {
          await upsertWithRetry(container, doc);
          count += 1;
        } catch (error) {
          failed += 1;
          if (failed <= 5) console.warn('  !', container, doc.id, error.message.slice(0, 140));
        }
      }
      totals[container] = (totals[container] || 0) + count;
      console.log(String(count).padStart(5), container);
    }
  }

  console.log('--- totals ---');
  for (const [container, count] of Object.entries(totals).sort((a, b) => b[1] - a[1])) {
    console.log(String(count).padStart(5), container);
  }
  console.log('imported', Object.values(totals).reduce((a, b) => a + b, 0), 'documents;', failed, 'failed');

  if (verify) {
    console.log('--- verification (SELECT VALUE COUNT(1)) ---');
    for (const container of Object.keys(totals)) {
      try {
        const rows = await client.query(container, 'SELECT VALUE COUNT(1) FROM c');
        console.log(String(rows[0] ?? 0).padStart(5), container);
      } catch (error) {
        console.log('  ?', container, error.message.slice(0, 100));
      }
    }
  }
}

main().catch((error) => {
  console.error('import failed:', error.message);
  process.exit(1);
});
