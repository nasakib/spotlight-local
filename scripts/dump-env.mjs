import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const envFiles = ['.env.local', '.env'];

for (const file of envFiles) {
  const fullPath = resolve(process.cwd(), file);
  if (!existsSync(fullPath)) continue;

  const lines = readFileSync(fullPath, 'utf8').split('\n');
  for (const line of lines) {
    if (!line || line.trim().startsWith('#')) continue;
    const [rawKey, ...rest] = line.split('=');
    if (!rawKey || rest.length === 0) continue;
    const key = rawKey.trim();
    const rawValue = rest
      .join('=')
      .trim()
      .replace(/^['"]/, '')
      .replace(/['"]$/, '');
    if (!(key in process.env)) {
      process.env[key] = rawValue;
    }
  }
}

console.log('FIREBASE_SERVICE_ACCOUNT =', (process.env.FIREBASE_SERVICE_ACCOUNT ?? 'unset').slice(0, 80));
console.log('FIREBASE_SERVICE_ACCOUNT_JSON =', (process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? 'unset').slice(0, 80));
console.log('FIREBASE_SERVICE_ACCOUNT_BASE64 =', process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ? '[set]' : 'unset');
console.log('GOOGLE_APPLICATION_CREDENTIALS =', process.env.GOOGLE_APPLICATION_CREDENTIALS ?? 'unset');
console.log('VERTEX_API_KEY =', process.env.VERTEX_API_KEY ? '[set]' : 'unset');
console.log('GEMINI_API_KEY =', process.env.GEMINI_API_KEY ? '[set]' : 'unset');
console.log('NEXT_PUBLIC_FIREBASE_PROJECT_ID =', process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'unset');
console.log('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY =', (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? 'unset').slice(0, 8) + '...');
console.log('GOOGLE_MAPS_API_KEY =', (process.env.GOOGLE_MAPS_API_KEY ?? 'unset').slice(0, 8) + '...');
console.log('OPENWEATHERMAP_API_KEY =', (process.env.OPENWEATHERMAP_API_KEY ?? 'unset').slice(0, 8) + '...');
