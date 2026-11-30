#!/usr/bin/env node
/**
 * Demo preflight: fail early and loudly if the local stack is not ready.
 * Runs before "next dev". Never throws for optional components.
 */
import fs from 'node:fs';
import path from 'node:path';

function parseEnv(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

const env = { ...parseEnv('.env'), ...parseEnv('.env.local'), ...parseEnv('.env.demo') };
const config = { ...env, ...process.env };
const problems = [];
const notes = [];

const base = (config.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const chatModel = config.OLLAMA_MODEL || 'qwen2.5:7b';
const embedModel = config.OLLAMA_EMBED_MODEL || 'nomic-embed-text';
const chat = (config.AI_PROVIDER || '').toLowerCase() || (config.OLLAMA_BASE_URL ? 'ollama' : 'vertex');
const embeddings = (config.EMBEDDINGS_PROVIDER || '').toLowerCase() || 'ollama';

async function checkOllama() {
  if (chat !== 'ollama' && embeddings !== 'ollama') return;
  try {
    const response = await fetch(base + '/api/tags', { signal: AbortSignal.timeout(2500) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const body = await response.json();
    const models = (body.models || []).map((m) => m.name);
    notes.push('Ollama reachable (' + models.length + ' models)');
    const hasModel = (name) => models.some((m) => m === name || m === name + ':latest' || m.startsWith(name + ':'));
    if (chat === 'ollama' && !hasModel(chatModel)) {
      problems.push('Chat model missing: ollama pull ' + chatModel);
    }
    if (embeddings === 'ollama' && !hasModel(embedModel)) {
      problems.push('Embedding model missing: ollama pull ' + embedModel);
    }
  } catch (error) {
    problems.push('Ollama unreachable at ' + base + ' (' + error.message + '). Start it with: ollama serve');
  }
}

function checkVector() {
  const backend = (config.VECTOR_BACKEND || (config.PINECONE_API_KEY ? 'pinecone' : 'local')).toLowerCase();
  if (backend === 'pinecone') {
    notes.push('Vector backend: pinecone');
    return;
  }
  const target = config.LOCAL_VECTOR_PATH || path.join(process.cwd(), 'data', 'vector', 'vectors.jsonl');
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.appendFileSync(target + '.probe', 'ok');
    fs.rmSync(target + '.probe', { force: true });
    notes.push('Vector backend: local (' + target + ')');
  } catch (error) {
    problems.push('Vector path not writable: ' + target + ' (' + error.message + ')');
  }
}

function checkFirebase() {
  const projectId = config.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const useEmulators = config.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';
  const apiKey = config.NEXT_PUBLIC_FIREBASE_API_KEY || '';
  const isPlaceholder = !projectId || projectId.includes('YOUR_') || projectId === 'demo-spotlight'
    || !apiKey || apiKey === 'demo-api-key' || apiKey === 'YOUR_FIREBASE_API_KEY';
  if (isPlaceholder) {
    problems.push('Firebase config is still a placeholder. Put your free Spark project values in .env.local (NEXT_PUBLIC_FIREBASE_*).');
  } else {
    notes.push('Firebase project: ' + projectId + (useEmulators ? ' (emulators)' : ''));
  }
  if (useEmulators) {
    notes.push('Emulator mode: run "firebase emulators:start --only auth,firestore,storage" (requires Java for Firestore).');
  }
}

function checkMaps() {
  const provider = (config.MAPS_PROVIDER || (config.GOOGLE_MAPS_API_KEY ? 'google' : 'osm')).toLowerCase();
  if (provider === 'google' && !config.GOOGLE_MAPS_API_KEY) {
    problems.push('MAPS_PROVIDER=google but GOOGLE_MAPS_API_KEY is empty.');
  }
  notes.push('Maps provider: ' + provider + (provider === 'osm' ? ' (free, no reviews)' : ''));
}

await checkOllama();
checkVector();
checkFirebase();
checkMaps();

console.log('\nSpotlight Local demo preflight');
console.log('--------------------------------');
for (const note of notes) console.log('  ok   ' + note);
for (const problem of problems) console.log('  FAIL ' + problem);
console.log('--------------------------------');
console.log('Health check: http://localhost:3000/api/health\n');

if (problems.length > 0) {
  console.error('Preflight found ' + problems.length + ' blocking issue(s). Fix them, or start with "npm run dev" to ignore.');
  process.exit(1);
}
