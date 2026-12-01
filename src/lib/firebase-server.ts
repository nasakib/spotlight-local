
'use server';
import 'server-only';
import { createLogger } from '@/lib/logger';

const log = createLogger('firebase-server');

import * as admin from 'firebase-admin';
import { initializeApp as initializeAppJS, getApps as getAppsJS } from 'firebase/app';
import { firebaseConfig } from '@/shared/providers/firebase/config';
import path from 'path';
import { existsSync } from 'fs';

// Environment variable names
const USE_EMULATORS = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';

// Force emulator setup as early as possible if requested
if (USE_EMULATORS) {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  process.env.FIREBASE_STORAGE_EMULATOR_HOST = '127.0.0.1:9199';
}

/**
 * Aggressively cleans a string of any hidden characters, non-breaking spaces, 
 * or literal line breaks that break JSON.parse.
 */
function safeJsonParse(str: string): Record<string, unknown> {
  try {
    return JSON.parse(str);
  } catch (e) {
    try {
      const sanitized = str
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t');
      return JSON.parse(sanitized);
    } catch {
      throw e; // Throw original error if sanitization doesn't help
    }
  }
}

function validateServiceAccount(parsed: Record<string, unknown>): boolean {
  return !!(parsed && parsed.project_id && parsed.private_key && parsed.client_email);
}

function getServiceAccountCredential(): admin.credential.Credential | null {
  if (USE_EMULATORS) {
    return admin.credential.applicationDefault();
  }

  // 1. Try local file first (most reliable for local dev)
  const localPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'service-account-file.json');
  if (existsSync(localPath)) {
    log.debug('🔑 [Firebase Server] Using credentials from local service-account-file.json');
    return admin.credential.cert(localPath);
  }

  // 2. Try inline JSON
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (inline && inline.trim().startsWith('{')) {
    try {
      const parsed = safeJsonParse(inline);
      if (validateServiceAccount(parsed)) {
        log.debug('🔑 [Firebase Server] Using credentials from FIREBASE_SERVICE_ACCOUNT');
        return admin.credential.cert(parsed as admin.ServiceAccount);
      }
    } catch {
      log.error('❌ [Firebase Server] Failed to parse inline Service Account JSON.');
    }
  }

  // 3. Try Base64
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (base64) {
    try {
      const decoded = Buffer.from(base64, 'base64').toString('utf8');
      const parsed = safeJsonParse(decoded);
      if (validateServiceAccount(parsed)) {
        log.debug('🔑 [Firebase Server] Using credentials from FIREBASE_SERVICE_ACCOUNT_BASE64');
        return admin.credential.cert(parsed as admin.ServiceAccount);
      }
    } catch {
      log.error('❌ [Firebase Server] Failed to decode Base64 Service Account.');
    }
  }

  const adcValue = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (adcValue) {
    const trimmed = adcValue.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = safeJsonParse(trimmed);
        if (validateServiceAccount(parsed)) {
          log.debug('🔑 [Firebase Server] Using credentials from GOOGLE_APPLICATION_CREDENTIALS (JSON)');
          return admin.credential.cert(parsed as admin.ServiceAccount);
        }
      } catch {
        log.error('❌ [Firebase Server] Failed to parse GOOGLE_APPLICATION_CREDENTIALS as JSON.');
      }
    } else {
      const resolved = path.isAbsolute(adcValue) ? adcValue : path.join(/*turbopackIgnore: true*/ process.cwd(), adcValue);
      if (existsSync(resolved)) {
        log.debug(`🔑 [Firebase Server] Using credentials from file: ${resolved}`);
        return admin.credential.cert(resolved);
      }
    }
  }

  return null;
}

// Singleton instances
let adminDb: admin.firestore.Firestore | null = null;
let initPromise: Promise<void> | null = null;

async function performInitialization() {
  // Initialize Admin SDK
  if (admin.apps.length === 0) {
    const credential = getServiceAccountCredential();
    
    if (!credential && !USE_EMULATORS) {
      log.warn('\n⚠️ [Firebase Server] No Service Account found. Falling back to Application Default Credentials.');
    }

    admin.initializeApp({
      credential: credential || admin.credential.applicationDefault(),
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    });
    log.debug('✅ [Firebase Server] Admin SDK Initialized for:', process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  }
  adminDb = admin.firestore();

  // Initialize Standard JS SDK
  const apps = getAppsJS();
  if (apps.length === 0) {
    initializeAppJS(firebaseConfig, 'server-app');
  }
}

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = performInitialization();
  }
  return initPromise;
}

export async function getAdminFirestore(): Promise<admin.firestore.Firestore> {
  await ensureInitialized();
  return adminDb!;
}

export async function getAdminAuth(): Promise<admin.auth.Auth> {
  await ensureInitialized();
  return admin.auth();
}

