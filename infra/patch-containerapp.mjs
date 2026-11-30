#!/usr/bin/env node
// Build the Container App template patch (JSON) for Spotlight Local.
// Usage: node infra/patch-containerapp.mjs <exported.yaml> <out.json> [--image ref] [--ollama-image ref]
import fs from 'node:fs';
import YAML from 'yaml';

const [inFile, outFile] = process.argv.slice(2);
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};
if (!inFile || !outFile) {
  console.error('usage: patch-containerapp.mjs <in.yaml> <out.json> [--image ref] [--ollama-image ref]');
  process.exit(1);
}

const doc = YAML.parse(fs.readFileSync(inFile, 'utf8'));
const template = doc.properties.template;
const web = template.containers.find((c) => c.name === 'web');
if (!web) throw new Error('web container not found');

const image = arg('--image');
if (image) web.image = image;

const env = [
  ['NEXT_PUBLIC_URL', 'https://www.spotlight-local.xyz'],
  ['NEXT_PUBLIC_FIREBASE_API_KEY', '***REMOVED***'],
  ['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'your-firebase-project-id.firebaseapp.com'],
  ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'your-firebase-project-id'],
  ['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', 'your-firebase-project-id.firebasestorage.app'],
  ['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', '373164126157'],
  ['NEXT_PUBLIC_FIREBASE_APP_ID', '1:373164126157:web:e19e17b74da1611b809e84'],
  ['NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID', 'G-M3DNGYD9S4'],
  ['AI_PROVIDER', 'gemini'],
  ['GEMINI_MODEL', 'gemini-2.5-flash'],
  ['EMBEDDINGS_PROVIDER', 'gemini'],
  ['GEMINI_EMBED_MODEL', 'gemini-embedding-001'],
];

web.env = web.env || [];
for (const [name, value] of env) {
  const hit = web.env.find((e) => e.name === name);
  if (hit) {
    delete hit.secretRef;
    hit.value = value;
  } else {
    web.env.push({ name, value });
  }
}
const messageKey = web.env.find((e) => e.name === 'MESSAGE_CONTENT_ENCRYPTION_KEY');
if (messageKey) {
  delete messageKey.value;
  messageKey.secretRef = 'message-key';
} else {
  web.env.push({ name: 'MESSAGE_CONTENT_ENCRYPTION_KEY', secretRef: 'message-key' });
}

const gemini = web.env.find((e) => e.name === 'GEMINI_API_KEY');
if (gemini) {
  delete gemini.value;
  gemini.secretRef = 'gemini-key';
} else {
  web.env.push({ name: 'GEMINI_API_KEY', secretRef: 'gemini-key' });
}

const sa = web.env.find((e) => e.name === 'FIREBASE_SERVICE_ACCOUNT_BASE64');
if (sa) {
  delete sa.value;
  sa.secretRef = 'firebase-sa-b64';
} else {
  web.env.push({ name: 'FIREBASE_SERVICE_ACCOUNT_BASE64', secretRef: 'firebase-sa-b64' });
}

// KEDA-only fields in the exported YAML are rejected by the ARM PATCH schema.
template.scale = { minReplicas: 0, maxReplicas: 3 };

const ollamaImage = arg('--ollama-image');
template.containers = template.containers.filter((c) => c.name !== 'ollama');
if (ollamaImage) {
  template.containers.push({
    name: 'ollama',
    image: ollamaImage,
    env: [
      { name: 'OLLAMA_HOST', value: '0.0.0.0:11434' },
      { name: 'OLLAMA_KEEP_ALIVE', value: '15m' },
      { name: 'OLLAMA_MAX_LOADED_MODELS', value: '2' },
    ],
    resources: { cpu: 1.5, memory: '3Gi', ephemeralStorage: '2Gi' },
  });
  template.scale = { minReplicas: 0, maxReplicas: 1 };
}

// PATCH only the template so ingress, secrets and registries stay untouched.
const body = { properties: { template: { containers: template.containers, scale: template.scale } } };
fs.writeFileSync(outFile, JSON.stringify(body, null, 2), 'utf8');
console.log('wrote ' + outFile + ' containers=' + template.containers.map((c) => c.name).join(','));
