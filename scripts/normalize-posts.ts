import * as dotenv from 'dotenv';
import * as path from 'path';
import { FieldValue } from 'firebase-admin/firestore';

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

// IMPORTANT: We use the shared firebase-server logic which contains robust
// credential fallback logic that the rest of the app successfully uses.
import { getAdminFirestore } from '../src/lib/firebase-server';

// Use a dry run flag: "npx tsx scripts/normalize-posts.ts --dry-run"
const isDryRun = process.argv.includes('--dry-run');

async function normalizePosts() {
    console.log(`Starting DB Normalization... (Dry Run: ${isDryRun})`);
    
    const db = await getAdminFirestore();
    
    let totalPostsUpdated = 0;
    let totalCommentsUpdated = 0;

    const postsSnapshot = await db.collection('social_posts').get();
    let batch = db.batch();
    let operationsCount = 0;

    const commitBatch = async () => {
        if (operationsCount > 0) {
            if (!isDryRun) {
                await batch.commit();
            }
            batch = db.batch(); // Start a new batch
            operationsCount = 0;
        }
    };

    for (const postDoc of postsSnapshot.docs) {
        const data = postDoc.data();
        let needsUpdate = false;
        const updates: Record<string, any> = {};

        // Normalise legacy `userId` or `authorId` to `authorUserId`
        if (!data.authorUserId && !data.authorBusinessPageId) {
            const legacyId = data.userId || data.authorId;
            if (legacyId) {
                updates.authorUserId = legacyId;
                if (data.userId) updates.userId = FieldValue.delete();
                if (data.authorId) updates.authorId = FieldValue.delete();
                needsUpdate = true;
            }
        }

        if (needsUpdate) {
            batch.update(postDoc.ref, updates);
            operationsCount++;
            totalPostsUpdated++;
            if (isDryRun) {
                console.log(`[DRY RUN] Would update post ${postDoc.id}: `, updates);
            }
        }

        // Check if batch is full
        if (operationsCount >= 400) await commitBatch();

        // Also normalize comments for this post
        const commentsSnap = await postDoc.ref.collection('comments').get();
        for (const commentDoc of commentsSnap.docs) {
            const cData = commentDoc.data();
            let cNeedsUpdate = false;
            const cUpdates: Record<string, any> = {};

            if (!cData.authorUserId && !cData.authorBusinessPageId) {
                const legacyId = cData.userId || cData.authorId;
                if (legacyId) {
                    cUpdates.authorUserId = legacyId;
                    if (cData.userId) cUpdates.userId = FieldValue.delete();
                    if (cData.authorId) cUpdates.authorId = FieldValue.delete();
                    cNeedsUpdate = true;
                }
            }

            if (cNeedsUpdate) {
                batch.update(commentDoc.ref, cUpdates);
                operationsCount++;
                totalCommentsUpdated++;
                if (isDryRun) {
                    console.log(`[DRY RUN] Would update comment ${commentDoc.id} in post ${postDoc.id}: `, cUpdates);
                }
            }

            // Check if batch is full
            if (operationsCount >= 400) await commitBatch();
        }
    }

    // Commit any remaining operations in the last batch
    await commitBatch();

    console.log(`\n--- Normalization Complete ---`);
    console.log(`Total Posts Normalized: ${totalPostsUpdated}`);
    console.log(`Total Comments Normalized: ${totalCommentsUpdated}`);
    if (isDryRun) {
        console.log(`(This was a dry run. No actual changes were written to the database.)`);
    }
}

normalizePosts()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("Error during normalization:", error);
        process.exit(1);
    });
