import { COLLECTIONS } from '@/lib/collections';
import { normalizeLocationSharingMode, resolveIdentityLabel, type LocationSharingMode } from './model';

export interface UserLocationSharingSnapshot {
  locationMode: LocationSharingMode;
  identityLabel: string | null;
  photoURL: string | null;
}

export async function getUserLocationSharingSnapshot(
  db: FirebaseFirestore.Firestore,
  userId: string
): Promise<UserLocationSharingSnapshot> {
  const userSnap = await db.collection(COLLECTIONS.USERS).doc(userId).get();
  const userData = userSnap.data();

  return {
    locationMode: normalizeLocationSharingMode(userData?.locationMode),
    identityLabel: resolveIdentityLabel({
      name: userData?.name,
      username: userData?.username,
      displayName: userData?.displayName,
    }),
    photoURL: typeof userData?.photoURL === 'string' && userData.photoURL.trim().length > 0
      ? userData.photoURL
      : null,
  };
}

