'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { COLLECTIONS } from '@/lib/collections';
import { useFirebase, useUser } from '@/shared/providers/firebase';
import { normalizeLocationSharingMode, resolveIdentityLabel, type LocationSharingMode } from '../model';

interface LocationSharingSettings {
  locationMode: LocationSharingMode;
  identityLabel: string | null;
  photoURL: string | null;
  isLoading: boolean;
}

const DEFAULT_LOCATION_MODE: LocationSharingMode = 'approximate';

export function useLocationSharingSettings(): LocationSharingSettings {
  const { db } = useFirebase();
  const { user, loading } = useUser();
  const [settings, setSettings] = useState<LocationSharingSettings>({
    locationMode: DEFAULT_LOCATION_MODE,
    identityLabel: null,
    photoURL: null,
    isLoading: true,
  });

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!db || !user || user.isAnonymous) {
      setSettings({
        locationMode: DEFAULT_LOCATION_MODE,
        identityLabel: resolveIdentityLabel({ displayName: user?.displayName }),
        photoURL: user?.photoURL || null,
        isLoading: false,
      });
      return;
    }

    const userRef = doc(db, COLLECTIONS.USERS, user.uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        const data = snapshot.data();
        setSettings({
          locationMode: normalizeLocationSharingMode(data?.locationMode),
          identityLabel: resolveIdentityLabel({
            name: data?.name,
            username: data?.username,
            displayName: data?.displayName ?? user.displayName,
          }),
          photoURL: typeof data?.photoURL === 'string' && data.photoURL.trim().length > 0
            ? data.photoURL
            : user.photoURL || null,
          isLoading: false,
        });
      },
      () => {
        setSettings({
          locationMode: DEFAULT_LOCATION_MODE,
          identityLabel: resolveIdentityLabel({ displayName: user.displayName }),
          photoURL: user.photoURL || null,
          isLoading: false,
        });
      }
    );

    return () => unsubscribe();
  }, [db, loading, user]);

  return settings;
}

