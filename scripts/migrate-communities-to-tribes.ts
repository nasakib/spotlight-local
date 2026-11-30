import * as admin from 'firebase-admin';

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

async function migrateCollection(db: admin.firestore.Firestore) {
  console.log('Starting migration from communities to tribes...');
  const communitiesSnap = await db.collection('communities').get();
  
  if (communitiesSnap.empty) {
    console.log('No communities found to migrate.');
    return;
  }

  console.log(`Found ${communitiesSnap.size} communities. Copying to tribes...`);
  let count = 0;

  for (const doc of communitiesSnap.docs) {
    const data = doc.data();
    const newDocRef = db.collection('tribes').doc(doc.id);
    
    // Copy main doc
    await newDocRef.set(data);
    
    // Copy subcollections: members, reports, moderation_decisions
    const subcollections = ['members', 'reports', 'moderation_decisions'];
    for (const sub of subcollections) {
      const subSnap = await doc.ref.collection(sub).get();
      if (!subSnap.empty) {
        const batch = db.batch();
        subSnap.docs.forEach(subDoc => {
          batch.set(newDocRef.collection(sub).doc(subDoc.id), subDoc.data());
        });
        await batch.commit();
        console.log(`Copied ${subSnap.size} ${sub} for tribe ${doc.id}`);
      }
    }
    
    // Optional: Update document ID references if they exist inside data
    // Assuming schema is relaxed or handles generic IDs.
    // E.g., communityId -> tribeId. But we'll leave data mostly intact unless necessary.

    count++;
    if (count % 10 === 0) console.log(`Migrated ${count} communities...`);
  }

  console.log('Migration complete. Please manually verify data in Firebase Console before deleting the communities collection.');
}

async function run() {
  try {
    const db = await getAdminFirestore();
    await migrateCollection(db);
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

run();
