'use client';

import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Activity } from 'lucide-react';
import { initializeFirebase } from '@/shared/providers/firebase';

interface HarmonyState {
  harmony_score: number;
  harmonic_frequency: number;
}

export function HarmonyIndex() {
  const [harmony, setHarmony] = useState<HarmonyState | null>(null);

  useEffect(() => {
    const { firestore: db } = initializeFirebase();
    if (!db) return;
    
    const unsubscribe = onSnapshot(doc(db, 'system', 'connectome'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setHarmony({
          harmony_score: data.harmony_score || 0.5,
          harmonic_frequency: data.harmonic_frequency || 432.0
        });
      }
    });

    return () => unsubscribe();
  }, []);

  if (!harmony) return null;

  const score = harmony.harmony_score;
  const isHigh = score > 0.7;
  const isLow = score < 0.3;

  let colorClass = 'text-green-400 bg-green-400/10 border-green-400/20';
  let pulseClass = 'shadow-green-400/20';
  if (isLow) {
    colorClass = 'text-red-400 bg-red-400/10 border-red-400/20';
    pulseClass = 'animate-pulse shadow-red-400/20';
  } else if (isHigh) {
    colorClass = 'text-blue-400 bg-blue-400/10 border-blue-400/20';
    pulseClass = 'shadow-blue-400/50';
  }

  return (
    <div className={`mx-auto mb-6 max-w-sm rounded-full border px-4 py-2 flex items-center justify-between shadow-lg transition-all duration-1000 ${colorClass} ${pulseClass}`}>
      <div className="flex items-center gap-2">
        <Activity className={`h-5 w-5 ${isLow ? 'animate-bounce' : ''}`} />
        <span className="font-bold text-sm tracking-wider uppercase">Local Harmony Index</span>
      </div>
      <div className="flex flex-col items-end">
        <span className="font-black text-lg leading-none">{(score * 100).toFixed(0)}%</span>
        <span className="text-[10px] opacity-70 font-mono">{harmony.harmonic_frequency.toFixed(1)} Hz</span>
      </div>
    </div>
  );
}

