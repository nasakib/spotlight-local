import * as admin from 'firebase-admin';
import { COLLECTIONS, SUBCOLLECTIONS } from '../src/lib/collections';
import { encryptMessageContent, isEncryptedContent } from '../src/shared/utils/message-crypto';
import { createHash } from 'crypto';

function hashValue(value: string): string {
  return createHash('sha256').update(value.toLowerCase()).digest('hex');
}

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
      throw e;
    }
  }
}

async function getAdminFirestore() {
  if (!admin.apps.length) {
    let credential = null;
    const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    
    if (base64) {
      console.log('Using FIREBASE_SERVICE_ACCOUNT_BASE64');
      const decoded = Buffer.from(base64, 'base64').toString('utf8');
      const parsed = safeJsonParse(decoded);
      credential = admin.credential.cert(parsed as admin.ServiceAccount);
    } else {
      console.log('Falling back to Application Default Credentials');
      credential = admin.credential.applicationDefault();
    }

    admin.initializeApp({
      credential,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    });
  }
  return admin.firestore();
}

async function migrateUsers(db: any) {
  console.log('Migrating users...');
  const usersSnap = await db.collection(COLLECTIONS.USERS).get();
  for (const doc of usersSnap.docs) {
    const data = doc.data();
    if (data.email && typeof data.email === 'string' && !isEncryptedContent(data.email)) {
      const normalizedEmail = data.email.toLowerCase();
      const emailHash = hashValue(normalizedEmail);
      const encryptedEmail = await encryptMessageContent(normalizedEmail);
      await doc.ref.update({
        email: encryptedEmail,
        emailHash: emailHash,
      });
      console.log(`Updated user: ${doc.id}`);
    }
  }
}

async function migratePublicPlans(db: any) {
  console.log('Migrating public plans...');
  const plansSnap = await db.collection(COLLECTIONS.PUBLIC_PLANS).get();
  for (const doc of plansSnap.docs) {
    const data = doc.data();
    let updated = false;
    const updates: any = {};

    if (data.publicTitle && !isEncryptedContent(data.publicTitle)) {
      updates.publicTitle = await encryptMessageContent(data.publicTitle);
      updated = true;
    }
    if (data.summary && !isEncryptedContent(data.summary)) {
      updates.summary = await encryptMessageContent(data.summary);
      updated = true;
    }
    if (data.activities && Array.isArray(data.activities)) {
      let activitiesUpdated = false;
      const newActivities = await Promise.all(
        data.activities.map(async (act: any) => {
          let a = { ...act };
          if (a.description && !isEncryptedContent(a.description)) {
            a.description = await encryptMessageContent(a.description);
            activitiesUpdated = true;
          }
          if (a.establishment && !isEncryptedContent(a.establishment)) {
            a.establishment = await encryptMessageContent(a.establishment);
            activitiesUpdated = true;
          }
          return a;
        })
      );
      if (activitiesUpdated) {
        updates.activities = newActivities;
        updated = true;
      }
    }

    if (updated) {
      await doc.ref.update(updates);
      console.log(`Updated public plan: ${doc.id}`);
    }
  }
}

async function migrateChatMessages(db: any) {
  console.log('Migrating chat threads...');
  const threadsSnap = await db.collection(COLLECTIONS.CHAT_THREADS).get();
  for (const threadDoc of threadsSnap.docs) {
    const messagesSnap = await threadDoc.ref.collection(SUBCOLLECTIONS.MESSAGES).get();
    for (const msgDoc of messagesSnap.docs) {
      const data = msgDoc.data();
      let updated = false;
      const updates: any = {};

      if (data.content && typeof data.content === 'string' && !isEncryptedContent(data.content)) {
        updates.content = await encryptMessageContent(data.content);
        updated = true;
      }
      if (data.replyToContent && typeof data.replyToContent === 'string' && !isEncryptedContent(data.replyToContent)) {
        updates.replyToContent = await encryptMessageContent(data.replyToContent);
        updated = true;
      }

      if (updated) {
        await msgDoc.ref.update(updates);
        console.log(`Updated message in thread ${threadDoc.id}: ${msgDoc.id}`);
      }
    }
  }
}

async function migrateSavedPlans(db: any) {
  console.log('Migrating saved plans...');
  const usersSnap = await db.collection(COLLECTIONS.USERS).get();
  for (const userDoc of usersSnap.docs) {
    const plansSnap = await userDoc.ref.collection(SUBCOLLECTIONS.SAVED_PLANS).get();
    for (const planDoc of plansSnap.docs) {
      const data = planDoc.data();
      let updated = false;
      const updates: any = {};

      if (data.title && !isEncryptedContent(data.title)) {
        updates.title = await encryptMessageContent(data.title);
        updated = true;
      }
      if (data.description && !isEncryptedContent(data.description)) {
        updates.description = await encryptMessageContent(data.description);
        updated = true;
      }
      if (data.activities && Array.isArray(data.activities)) {
        let activitiesUpdated = false;
        const newActivities = await Promise.all(
          data.activities.map(async (act: any) => {
            if (typeof act === 'string' && !isEncryptedContent(act)) {
              activitiesUpdated = true;
              return await encryptMessageContent(act);
            }
            return act;
          })
        );
        if (activitiesUpdated) {
          updates.activities = newActivities;
          updated = true;
        }
      }
      if (data.suggestedDate && !isEncryptedContent(data.suggestedDate)) {
        updates.suggestedDate = await encryptMessageContent(data.suggestedDate);
        updated = true;
      }

      if (updated) {
        await planDoc.ref.update(updates);
        console.log(`Updated saved plan ${planDoc.id} for user ${userDoc.id}`);
      }
    }
  }
}

async function main() {
  try {
    const db = await getAdminFirestore();
    
    await migrateUsers(db);
    await migratePublicPlans(db);
    await migrateChatMessages(db);
    await migrateSavedPlans(db);

    console.log('Migration complete!');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

main();