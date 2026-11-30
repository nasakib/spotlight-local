#!/usr/bin/env node
/**
 * Emulator smoke test: proves Auth + Firestore work with no Google project and no credentials.
 * Run through: firebase emulators:exec --only auth,firestore,storage "node scripts/emulator-smoke.cjs"
 */
const admin = require('firebase-admin');

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'your-firebase-project-id' });

(async () => {
  const db = admin.firestore();
  await db.collection('_smoke').doc('probe').set({ ok: true, at: Date.now() });
  const snap = await db.collection('_smoke').doc('probe').get();
  if (!snap.exists) throw new Error('firestore write/read failed');
  console.log('firestore emulator: ok');

  const user = await admin.auth().createUser({
    uid: 'smoke-user',
    email: 'smoke@example.com',
    password: 'test-password-123',
  });
  console.log('auth emulator: created', user.uid);

  await admin.auth().deleteUser(user.uid);
  await db.collection('_smoke').doc('probe').delete();
  console.log('cleanup: ok');
  process.exit(0);
})().catch((error) => {
  console.error('emulator smoke failed:', error.message);
  process.exit(1);
});
