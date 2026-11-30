
import fs from 'fs';
import path from 'path';

// Dynamically load dotenv if available (it's a regular dependency but may
// be missing during Firebase App Hosting Cloud Build where only production
// dependencies are installed).
let dotenv;
try {
  dotenv = await import('dotenv');
} catch {
  // dotenv not available – rely on process.env only
}

// Load environment variables from .env files
const CWD = process.cwd();
const ENV_FILES = [
  path.resolve(CWD, '.env'),
  process.env.NODE_ENV === 'production'
    ? path.resolve(CWD, '.env.production')
    : path.resolve(CWD, '.env.development'),
  path.resolve(CWD, '.env.local'),
].filter(fs.existsSync);

if (dotenv) {
  ENV_FILES.forEach(filePath => {
    dotenv.config({ path: filePath, override: true });
  });
}

function getRequiredEnvVars() {
  const envExamplePath = path.resolve(process.cwd(), '.env.example');
  if (!fs.existsSync(envExamplePath)) {
    return [];
  }
  const envExampleContent = fs.readFileSync(envExamplePath, 'utf-8');
  const lines = envExampleContent.split('\n');
  const requiredVars = [];

  for (const line of lines) {
    if (line.startsWith('#') || line.trim() === '') {
      continue;
    }
    const [key] = line.split('=');
    requiredVars.push(key);
  }

  return requiredVars;
}

const AI_CREDENTIAL_KEYS = [
  'GEMINI_API_KEY',
  'VERTEX_API_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIREBASE_SERVICE_ACCOUNT',
  'FIREBASE_SERVICE_ACCOUNT_BASE64',
];

// Variables that are only required at runtime and might be missing during 
// the BUILD phase in CI environments (like Firebase App Hosting Cloud Build).
const RUNTIME_ONLY_VARS = [
  'STRIPE_SECRET_KEY',
  'TICKETMASTER_API_KEY',
  'TICKETMASTER_SECRET_KEY',
  'OPENWEATHERMAP_API_KEY',
  'GOOGLE_MAPS_API_KEY',
  'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY',
  'NEXT_PUBLIC_GOOGLE_API_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIREBASE_SERVICE_ACCOUNT',
  'FIREBASE_SERVICE_ACCOUNT_BASE64',
];

export function checkEnvVars() {
  const requiredVars = getRequiredEnvVars();
  if (requiredVars.length === 0) {
    console.log('No .env.example found or no variables listed — skipping env check.');
    return;
  }

  const isCI = process.env.CI === 'true' || !!process.env.K_SERVICE || !!process.env.FIREBASE_CONFIG;
  const missingVars = [];
  const aiCredentialRequired = AI_CREDENTIAL_KEYS.some((key) => requiredVars.includes(key));
  const aiCredentialSet = AI_CREDENTIAL_KEYS.some((key) => !!process.env[key]);

  for (const requiredVar of requiredVars) {
    if (AI_CREDENTIAL_KEYS.includes(requiredVar)) {
      continue;
    }

    // Skip runtime-only vars during CI build to avoid noisy logs.
    // They are still checked locally.
    if (isCI && RUNTIME_ONLY_VARS.includes(requiredVar)) {
      continue;
    }

    if (!process.env[requiredVar]) {
      missingVars.push(requiredVar);
    }
  }

  if (aiCredentialRequired && !aiCredentialSet) {
    // Only warn about AI credentials in local dev; in CI they usually use 
    // Application Default Credentials from the service account.
    if (!isCI) {
        missingVars.push(`One AI credential is required: ${AI_CREDENTIAL_KEYS.join(', ')}`);
    }
  }

  if (missingVars.length > 0) {
    console.warn('Warning: Missing required environment variables:');
    for (const missingVar of missingVars) {
      console.warn(`- ${missingVar}`);
    }
  } else {
    console.log('All required environment variables are set.');
  }
}

checkEnvVars();
