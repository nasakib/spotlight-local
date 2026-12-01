'use client';

import React, { useState } from 'react';
import { getAuth } from 'firebase/auth';
import { claimGigAction, completeGigAction } from './actions';
import { Gig } from './GigListings';

interface GigDetailsProps {
  gig: Gig;
  currentUserId: string;
  onClose: () => void;
}

export function GigDetails({ gig, currentUserId, onClose }: GigDetailsProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCreator = gig.creatorId === currentUserId;
  const isClaimedByMe = gig.claimedById === currentUserId;

  const getIdToken = async () => {
    const user = getAuth().currentUser;
    if (!user) throw new Error('Sign in to manage gigs.');
    return user.getIdToken();
  };

  const handleClaim = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await claimGigAction(await getIdToken(), gig.id);
      if (result && typeof result === 'object' && 'error' in result) {
        throw new Error(String(result.error));
      }
      // Let snapshot update the state
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to claim gig');
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await completeGigAction(await getIdToken(), gig.id);
      if (result && typeof result === 'object' && 'error' in result) {
        throw new Error(String(result.error));
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete gig');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-[#1e293b] rounded-2xl max-w-md w-full border border-white/10 p-6 shadow-2xl">
        <div className="flex justify-between items-start mb-4">
          <h2 className="text-2xl font-bold text-white">{gig.title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="text-gray-300 mb-6 text-sm leading-relaxed">
          {gig.description}
        </div>

        <div className="bg-[#0f172a] p-4 rounded-xl border border-white/5 mb-6 flex justify-between items-center">
          <span className="text-gray-400 font-medium">Payout</span>
          <span className="text-2xl font-bold text-[#00ff88]">${gig.payoutUsd.toFixed(2)}</span>
        </div>

        {error && <div className="text-red-400 text-sm mb-4 bg-red-400/10 p-2 rounded">{error}</div>}

        <div className="flex flex-col gap-3">
          {gig.status === 'open' && !isCreator && (
            <button 
              onClick={handleClaim}
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition-colors"
            >
              {loading ? 'Claiming...' : 'Claim & Escrow Funds'}
            </button>
          )}

          {gig.status === 'open' && isCreator && (
            <div className="text-center text-gray-400 text-sm italic">
              Waiting for someone to claim this gig...
            </div>
          )}

          {gig.status === 'in-progress' && (isClaimedByMe || isCreator) && (
            <button 
              onClick={handleComplete}
              disabled={loading}
              className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition-colors"
            >
              {loading ? 'Processing...' : 'Mark Completed & Release Funds'}
            </button>
          )}

          {gig.status === 'completed' && (
            <div className="text-center text-green-400 font-bold bg-green-400/10 py-3 rounded-xl">
              Gig Completed! Funds Released.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

