import fs from 'fs';
import path from 'path';

import admin from 'firebase-admin';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const BUSINESS_COLLECTION = 'businesses';
const DEFAULT_FIREBASE_PROJECT_ID = 'your-firebase-project-id';
const DEMAND_SIGNAL_COLLECTION = 'demand_signals';
const LEDGER_COLLECTION = 'ledger';
const OFFERINGS_COLLECTION = 'offerings';
const RESERVATIONS_COLLECTION = 'reservations';
const TRANSACTIONS_COLLECTION = 'transactions';
const USERS_COLLECTION = 'users';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const isConfirmed = args.has('--confirm');

if (!isConfirmed) {
  console.error('Refusing to purge business data without --confirm. Re-run with --confirm or --dry-run.');
  process.exit(1);
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    const sanitized = value
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t');
    return JSON.parse(sanitized);
  }
}

function validateServiceAccount(parsed) {
  return Boolean(parsed && parsed.project_id && parsed.private_key && parsed.client_email);
}

function getCredentialConfig() {
  const localPath = path.join(process.cwd(), 'service-account-file.json');
  if (fs.existsSync(localPath)) {
    const parsed = safeJsonParse(fs.readFileSync(localPath, 'utf8'));
    return {
      credential: admin.credential.cert(parsed),
      projectId: parsed.project_id,
    };
  }

  const inline = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (inline && inline.trim().startsWith('{')) {
    const parsed = safeJsonParse(inline);
    if (validateServiceAccount(parsed)) {
      return {
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id,
      };
    }
  }

  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (base64) {
    const decoded = Buffer.from(base64, 'base64').toString('utf8');
    const parsed = safeJsonParse(decoded);
    if (validateServiceAccount(parsed)) {
      return {
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id,
      };
    }
  }

  const adcValue = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (adcValue && !adcValue.trim().startsWith('{')) {
    const resolved = path.isAbsolute(adcValue) ? adcValue : path.join(process.cwd(), adcValue);
    if (fs.existsSync(resolved)) {
      const parsed = safeJsonParse(fs.readFileSync(resolved, 'utf8'));
      return {
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id,
      };
    }
  }

  return {
    credential: admin.credential.applicationDefault(),
    projectId:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      DEFAULT_FIREBASE_PROJECT_ID,
  };
}

const { credential, projectId } = getCredentialConfig();

if (projectId) {
  process.env.GOOGLE_CLOUD_PROJECT = projectId;
  process.env.GCLOUD_PROJECT = projectId;
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential,
    projectId,
  });
}

const db = admin.firestore();
const stats = [];

function recordStat(label, count) {
  stats.push({ label, count });
}

function normalizeManagedBusinessIds(value) {
  if (!Array.isArray(value)) return [];
  const entries = value
    .filter((entry) => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return Array.from(new Set(entries));
}

async function deleteDocsByPredicate(collectionName, label, predicate, recursive = false) {
  const snapshot = await db.collection(collectionName).get();
  let deleted = 0;

  for (const docSnap of snapshot.docs) {
    if (!predicate(docSnap.data(), docSnap.id)) {
      continue;
    }

    if (!isDryRun) {
      if (recursive) {
        await db.recursiveDelete(docSnap.ref);
      } else {
        await docSnap.ref.delete();
      }
    }

    deleted += 1;
  }

  recordStat(label, deleted);
}

async function run() {
  const businessSnapshot = await db.collection(BUSINESS_COLLECTION).get();
  const businessIds = new Set(businessSnapshot.docs.map((docSnap) => docSnap.id));

  if (businessIds.size === 0) {
    console.log('No business documents found.');
    return;
  }

  const ownerIds = new Set(
    businessSnapshot.docs
      .map((docSnap) => docSnap.data()?.ownerId)
      .filter((ownerId) => typeof ownerId === 'string' && ownerId.trim().length > 0)
  );

  for (const docSnap of businessSnapshot.docs) {
    if (!isDryRun) {
      await db.recursiveDelete(docSnap.ref);
    }
  }
  recordStat('business documents', businessSnapshot.size);

  await deleteDocsByPredicate(
    DEMAND_SIGNAL_COLLECTION,
    'demand signals',
    (_data, docId) => businessIds.has(docId)
  );

  await deleteDocsByPredicate(
    OFFERINGS_COLLECTION,
    'offerings',
    (data) => data?.sellerType === 'business' && businessIds.has(data?.sellerId),
    true
  );

  await deleteDocsByPredicate(
    RESERVATIONS_COLLECTION,
    'reservations',
    (data) => businessIds.has(data?.businessId)
  );

  await deleteDocsByPredicate(
    TRANSACTIONS_COLLECTION,
    'transactions',
    (data) => {
      const metadataBusinessId =
        data?.metadata && typeof data.metadata === 'object' ? data.metadata.businessId : undefined;
      return (
        businessIds.has(data?.referenceId) ||
        businessIds.has(data?.businessId) ||
        (typeof metadataBusinessId === 'string' && businessIds.has(metadataBusinessId))
      );
    }
  );

  await deleteDocsByPredicate(
    LEDGER_COLLECTION,
    'ledger entries',
    (data) => data?.targetType === 'BUSINESS' && businessIds.has(data?.targetId)
  );

  const usersSnapshot = await db.collection(USERS_COLLECTION).get();
  let cleanedUsers = 0;

  for (const userDoc of usersSnapshot.docs) {
    const currentIds = normalizeManagedBusinessIds(userDoc.data()?.managedBusinessIds);
    const nextIds = currentIds.filter((businessId) => !businessIds.has(businessId));

    if (nextIds.length === currentIds.length) {
      continue;
    }

    if (!isDryRun) {
      await userDoc.ref.set(
        {
          managedBusinessIds: nextIds,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    cleanedUsers += 1;
  }

  recordStat('user link cleanups', cleanedUsers);

  console.log(`Purged ${businessIds.size} business records owned by ${ownerIds.size} user(s).`);
  console.table(stats);
  if (isDryRun) {
    console.log('Dry run only. No documents were deleted.');
  }
}

run().catch((error) => {
  console.error('Business purge failed:', error);
  process.exit(1);
});