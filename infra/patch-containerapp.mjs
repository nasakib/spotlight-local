#!/usr/bin/env node
// Build the Container App template patch (JSON) for Spotlight Local.
// Usage: node infra/patch-containerapp.mjs <exported.yaml> <out.json> [--image ref] [--ollama-image ref]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

// Deploy-time configuration lives in .env.deploy (gitignored) or the shell.
// The tracked defaults are placeholders so the repo can be public.
const here = path.dirname(fileURLToPath(import.meta.url));
try {
  const raw = fs.readFileSync(path.join(here, '..', '.env.deploy'), 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^"|"$/g, '');
    }
  }
} catch {
  // No .env.deploy: rely on the environment.
}
const cfg = (name, fallback = '') => process.env[name] || fallback;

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

// Persist the local vector store on the Azure Files share registered on the env.
if (process.argv.includes('--data-volume')) {
  template.volumes = [{ name: 'appdata', storageType: 'AzureFile', storageName: 'appdata' }];
  web.volumeMounts = [{ volumeName: 'appdata', mountPath: '/app/data' }];
}

const projectId = cfg('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'your-firebase-project-id');
const env = [
  ['NEXT_PUBLIC_URL', cfg('NEXT_PUBLIC_URL', 'https://www.spotlight-local.xyz')],
  ['NEXT_PUBLIC_FIREBASE_API_KEY', cfg('NEXT_PUBLIC_FIREBASE_API_KEY')],
  ['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', cfg('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', projectId + '.firebaseapp.com')],
  ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', projectId],
  ['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', cfg('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', projectId + '.firebasestorage.app')],
  ['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', cfg('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID')],
  ['NEXT_PUBLIC_FIREBASE_APP_ID', cfg('NEXT_PUBLIC_FIREBASE_APP_ID')],
  ['NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID', cfg('NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID')],
  ['AI_PROVIDER', cfg('AI_PROVIDER', 'azure')],
  ['AZURE_OPENAI_ENDPOINT', cfg('AZURE_OPENAI_ENDPOINT')],
  ['AZURE_OPENAI_CHAT_DEPLOYMENT', cfg('AZURE_OPENAI_CHAT_DEPLOYMENT', 'gpt-4.1-mini')],
  ['AZURE_OPENAI_EMBED_DEPLOYMENT', cfg('AZURE_OPENAI_EMBED_DEPLOYMENT', 'text-embedding-3-small')],
  ['AZURE_OPENAI_API_VERSION', cfg('AZURE_OPENAI_API_VERSION', '2024-10-21')],
  ['EMBEDDINGS_PROVIDER', cfg('EMBEDDINGS_PROVIDER', 'azure')],
  ['MAPS_PROVIDER', cfg('MAPS_PROVIDER', 'azure')],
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

// Drop provider fallbacks that are no longer part of the Azure runtime.
web.env = web.env.filter((e) => !e.name.startsWith('OLLAMA_') && !e.name.startsWith('GEMINI_'));

// Secret-backed integrations.
for (const [name, secret] of [
  ['OPENWEATHERMAP_API_KEY', 'openweather-key'],
  ['TICKETMASTER_API_KEY', 'ticketmaster-key'],
  ['TICKETMASTER_SECRET_KEY', 'ticketmaster-secret'],
]) {
  const hit = web.env.find((e) => e.name === name);
  if (hit) {
    delete hit.value;
    hit.secretRef = secret;
  } else {
    web.env.push({ name, secretRef: secret });
  }
}

const sa = web.env.find((e) => e.name === 'FIREBASE_SERVICE_ACCOUNT_BASE64');
if (sa) {
  delete sa.value;
  sa.secretRef = 'firebase-sa-b64';
} else {
  web.env.push({ name: 'FIREBASE_SERVICE_ACCOUNT_BASE64', secretRef: 'firebase-sa-b64' });
}

// KEDA-only fields in the exported YAML are rejected by the ARM PATCH schema.
// The local vector store is a single JSONL file, so keep one writer replica.
template.scale = { minReplicas: 0, maxReplicas: 1 };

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
const body = {
  properties: {
    template: {
      containers: template.containers,
      scale: template.scale,
      ...(template.volumes ? { volumes: template.volumes } : {}),
    },
  },
};
fs.writeFileSync(outFile, JSON.stringify(body, null, 2), 'utf8');
console.log('wrote ' + outFile + ' containers=' + template.containers.map((c) => c.name).join(','));
