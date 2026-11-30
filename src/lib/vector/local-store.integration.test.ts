import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalVectorStore } from './local-store';

// End-to-end check of the real local pipeline: Ollama embeddings + local index.
// Skips automatically when Ollama is not running, so CI stays green.

const BASE = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';

let available = false;
let dir = '';
let file = '';

async function embed(text: string): Promise<number[]> {
  const response = await fetch(BASE + '/api/embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, input: text }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('embed failed: ' + response.status);
  const body = await response.json() as { embeddings?: number[][] };
  const vector = body.embeddings?.[0];
  if (!vector) throw new Error('no embedding');
  return vector;
}

beforeAll(async () => {
  try {
    const tags = await fetch(BASE + '/api/tags', { signal: AbortSignal.timeout(2000) });
    const body = await tags.json() as { models?: { name: string }[] };
    available = !!body.models?.some((m) => m.name.startsWith(MODEL));
  } catch {
    available = false;
  }
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-vector-int-'));
  file = path.join(dir, 'vectors.jsonl');
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe.runIf(process.env.OLLAMA_BASE_URL || true)('local pipeline', () => {
  it('embeds with Ollama and ranks by meaning', async () => {
    if (!available) {
      console.warn('[skip] Ollama/' + MODEL + ' not available');
      return;
    }

    const store = new LocalVectorStore({ filePath: file, dimensions: 768 });
    const ns = store.namespace('default');

    const docs = [
      { id: 'coffee', text: 'a quiet espresso bar with oat milk lattes and pastries', meta: { city: 'Hoschton' } },
      { id: 'park', text: 'a green park with a walking trail and a playground', meta: { city: 'Hoschton' } },
      { id: 'garage', text: 'car repair shop for brakes and oil changes', meta: { city: 'Braselton' } },
    ];

    for (const doc of docs) {
      await ns.upsert([{ id: doc.id, values: await embed(doc.text), metadata: doc.meta }]);
    }

    const result = await ns.query({ vector: await embed('where can I get a latte?'), topK: 2 });
    expect(result.matches[0].id).toBe('coffee');
    expect(result.matches[0].score).toBeGreaterThan(0.5);

    const filtered = await ns.query({
      vector: await embed('somewhere to walk outside'),
      topK: 3,
      filter: { city: { $eq: 'Hoschton' } },
    });
    expect(filtered.matches.map((m) => m.id).sort()).toEqual(['coffee', 'park']);
  }, 60000);
});
