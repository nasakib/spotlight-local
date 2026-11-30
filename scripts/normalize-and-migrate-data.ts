import * as admin from 'firebase-admin';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables from .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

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
      console.log('🔑 [Migration] Initializing Admin SDK using BASE64 Service Account...');
      const decoded = Buffer.from(base64, 'base64').toString('utf8');
      const parsed = safeJsonParse(decoded);
      credential = admin.credential.cert(parsed as admin.ServiceAccount);
    } else {
      console.log('🔑 [Migration] Initializing Admin SDK using Application Default Credentials...');
      credential = admin.credential.applicationDefault();
    }

    admin.initializeApp({
      credential,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    });
  }
  return admin.firestore();
}

async function runMigration() {
  console.log('🚀 Starting Data Migration and Schema Normalization Audit...');
  const db = await getAdminFirestore();
  const isDryRun = process.argv.includes('--dry-run');
  if (isDryRun) {
    console.log('⚠️ Running in DRY RUN mode. No data will be written.');
  }

  // --- 1. Migrate Communities to Tribes ---
  console.log('\n--- Checking Communities Collection ---');
  const communitiesSnap = await db.collection('communities').get();
  if (!communitiesSnap.empty) {
    console.log(`Found ${communitiesSnap.size} legacy communities. Transferring to tribes...`);
    for (const doc of communitiesSnap.docs) {
      const data = doc.data();
      const newTribeRef = db.collection('tribes').doc(doc.id);
      
      // Upgrade metadata if present
      if (data.communityName) {
        data.name = data.communityName;
        delete data.communityName;
      }

      // Replace Midwest / Council Bluffs centroids with standard fallbacks
      if (data.location && (
          (data.location.lat === 41.2619 && data.location.lng === -95.8608) ||
          (data.location.lat === 40.7128 && data.location.lng === -100.0060) ||
          (data.locationName && data.locationName.includes('Council Bluffs'))
      )) {
        console.log(`  [Location Fix] Centering Tribe "${data.name || doc.id}" to standard fallback coordinates.`);
        data.location = { lat: 40.7128, lng: -74.0060 }; // Standard default fallback
        data.locationName = 'New York City';
        data.city = 'New York City';
      }

      if (!isDryRun) {
        await newTribeRef.set(data, { merge: true });
        
        // Copy members
        const membersSnap = await doc.ref.collection('members').get();
        if (!membersSnap.empty) {
          const batch = db.batch();
          membersSnap.docs.forEach(mDoc => {
            batch.set(newTribeRef.collection('members').doc(mDoc.id), mDoc.data());
          });
          await batch.commit();
        }
      }
      console.log(`  Migrated community "${doc.id}" to tribe collection.`);
    }
  } else {
    console.log('No legacy communities found to migrate.');
  }

  // --- 2. Normalize Posts (Pulse) & Fix Fallback Coordinates ---
  console.log('\n--- Normalizing social_posts (Pulse) & Fix Locations ---');
  const postsSnap = await db.collection('social_posts').get();
  if (!postsSnap.empty) {
    let postsUpdated = 0;
    const batch = db.batch();
    
    for (const postDoc of postsSnap.docs) {
      const data = postDoc.data();
      let needsUpdate = false;
      const updates: Record<string, any> = {};

      // A: Normalize legacy userId or authorId to authorUserId
      if (!data.authorUserId && !data.authorBusinessPageId) {
        const legacyId = data.userId || data.authorId;
        if (legacyId) {
          updates.authorUserId = legacyId;
          needsUpdate = true;
        }
      }

      // B: Normalize legacy communityId to tribeId
      if (data.communityId && !data.tribeId) {
        updates.tribeId = data.communityId;
        needsUpdate = true;
      }

      // C: Replace Midwest / Council Bluffs default coordinates
      if (
        (data.latitude === 41.2619 && data.longitude === -95.8608) ||
        (data.latitude === 40.7128 && data.longitude === -100.0060) ||
        (data.locationName && data.locationName.includes('Council Bluffs'))
      ) {
        console.log(`  [Location Fix] Redirecting post "${postDoc.id}" coordinates to standard fallback.`);
        updates.latitude = 40.7128;
        updates.longitude = -74.0060;
        updates.locationName = 'New York City';
        updates.city = 'New York City';
        needsUpdate = true;
      }

      if (needsUpdate) {
        postsUpdated++;
        if (!isDryRun) {
          batch.update(postDoc.ref, updates);
        } else {
          console.log(`  [DRY RUN] Would update post "${postDoc.id}":`, updates);
        }
      }
    }
    
    if (!isDryRun && postsUpdated > 0) {
      await batch.commit();
    }
    console.log(`Successfully normalized ${postsUpdated} posts.`);
  }

  // --- 3. Replace default location inside tribes ---
  console.log('\n--- Auditing & Fixing Tribes Locations ---');
  const tribesSnap = await db.collection('tribes').get();
  if (!tribesSnap.empty) {
    let tribesUpdated = 0;
    for (const tribeDoc of tribesSnap.docs) {
      const data = tribeDoc.data();
      if (data.location && (
          (data.location.lat === 41.2619 && data.location.lng === -95.8608) ||
          (data.location.lat === 40.7128 && data.location.lng === -100.0060) ||
          (data.locationName && data.locationName.includes('Council Bluffs'))
      )) {
        tribesUpdated++;
        const updatePayload = {
          location: { lat: 40.7128, lng: -74.0060 },
          locationName: 'New York City',
          city: 'New York City'
        };

        if (!isDryRun) {
          await tribeDoc.ref.update(updatePayload);
        } else {
          console.log(`  [DRY RUN] Would update tribe "${data.name || tribeDoc.id}" location:`, updatePayload);
        }
      }
    }
    console.log(`Audited tribes. Updated location defaults on ${tribesUpdated} tribes.`);
  }

  console.log('\n✅ Database migration and layout normalization complete!');
}

runMigration()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
