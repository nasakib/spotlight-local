'use client';

import React, { useEffect, useState } from 'react';
import { getFirestore, collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { GigDetails } from './GigDetails';

export interface Gig {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  payoutUsd: number;
  status: 'open' | 'in-progress' | 'completed';
  geohash: string;
  lat: number;
  lng: number;
  claimedById?: string;
}

export function GigListings({ currentGeohash, currentUserId }: { currentGeohash: string, currentUserId: string }) {
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [selectedGig, setSelectedGig] = useState<Gig | null>(null);

  useEffect(() => {
    if (!currentGeohash) return;

    const db = getFirestore();
    const q = query(
      collection(db, 'gigs'),
      where('geohash', '==', currentGeohash),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded: Gig[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        loaded.push({
          id: doc.id,
          creatorId: data.creatorId,
          title: data.title,
          description: data.description,
          payoutUsd: data.payoutUsd,
          status: data.status,
          geohash: data.geohash,
          lat: data.lat,
          lng: data.lng,
          claimedById: data.claimedById,
        });
      });
      setGigs(loaded);
    });

    return () => unsubscribe();
  }, [currentGeohash]);

  return (
    <div className="bg-[#1a2130] rounded-xl border border-white/5 p-4 mt-6">
      <h3 className="text-xl font-medium text-white mb-4">Nearby Local Gigs</h3>
      
      {gigs.length === 0 ? (
        <div className="text-gray-400 text-sm italic">No open gigs nearby. Post one to get help from your neighbors!</div>
      ) : (
        <div className="flex flex-col gap-3">
          {gigs.map(gig => (
            <div 
              key={gig.id} 
              className="bg-white/5 p-3 rounded-lg flex flex-col cursor-pointer hover:bg-white/10 transition-colors"
              onClick={() => setSelectedGig(gig)}
            >
              <div className="flex justify-between items-start">
                <span className="text-white font-medium">{gig.title}</span>
                <span className="text-[#00ff88] font-bold">${gig.payoutUsd.toFixed(2)}</span>
              </div>
              <div className="text-sm text-gray-400 mt-1 line-clamp-1">{gig.description}</div>
              <div className="mt-2">
                <span className={`text-xs px-2 py-1 rounded-full ${
                  gig.status === 'open' ? 'bg-blue-500/20 text-blue-300' : 
                  gig.status === 'in-progress' ? 'bg-yellow-500/20 text-yellow-300' : 
                  'bg-green-500/20 text-green-300'
                }`}>
                  {gig.status.replace('-', ' ').toUpperCase()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedGig && (
        <GigDetails 
          gig={selectedGig} 
          currentUserId={currentUserId}
          onClose={() => setSelectedGig(null)} 
        />
      )}
    </div>
  );
}

