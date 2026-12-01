'use client';

import React, { useEffect, useState } from 'react';
import { GigListings } from '@/features/gigs/GigListings';
import { useUser } from '@/shared/providers/firebase/provider';
import ngeohash from 'ngeohash';

export function GigsClient() {
  const { user } = useUser();
  const [geohash, setGeohash] = useState<string>('');

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const hash = ngeohash.encode(pos.coords.latitude, pos.coords.longitude, 5); // Match resolution
        setGeohash(hash);
      }, () => {
        // Fallback to NYC
        setGeohash(ngeohash.encode(40.7128, -74.0060, 5));
      });
    } else {
      setGeohash(ngeohash.encode(40.7128, -74.0060, 5));
    }
  }, []);

  if (!geohash) return <div className="text-center py-12 text-gray-400 animate-pulse">Locating you...</div>;

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-white mb-2">Micro-Gigs Near You</h2>
        <p className="text-gray-400">Earn money helping your neighbors, or post a gig to get things done.</p>
      </div>
      <GigListings currentGeohash={geohash} currentUserId={user?.uid ?? ''} />
    </div>
  );
}

