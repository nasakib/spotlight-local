'use client';

import React from 'react';
import { cn } from '@/shared/utils';

interface RadarPulseProps {
  className?: string;
  variant?: 'full' | 'semicircle';
}

/**
 * Concentric circles that pulse outward — used as a visual focal point.
 * 'semicircle' variant restricts the pulse to the upper half, perfect for 
 * emanating from the flat base of a component without bleeding downwards.
 */
export function RadarPulse({ className = '', variant = 'semicircle' }: RadarPulseProps) {
  return (
    <div className={cn("pointer-events-none z-30 flex justify-center", className)}>
      {variant === 'semicircle' ? (
        // Semicircle: container sits flush with the bottom and hides overflow below.
        // w-96 (384px) accommodates the max scale of the 48 (192px) ring (ping scales 2x).
        // h-48 (192px) gives exactly half the height.
        <div className="relative w-96 h-48 overflow-hidden">
          <div className="absolute bottom-0 left-1/2">
            <Rings />
          </div>
        </div>
      ) : (
        // Full circle
        <div className="relative w-96 h-96 overflow-hidden">
          <div className="absolute top-1/2 left-1/2">
            <Rings />
          </div>
        </div>
      )}
    </div>
  );
}

function Rings() {
  return (
    <>
      {/* Absolute positioning with negative margins ensures perfect centering 
          without relying on CSS transform translates, which can conflict with animate-ping */}
      <div 
        className="absolute -left-24 -top-24 w-48 h-48 rounded-full border-2 border-primary/30 bg-primary/5 animate-ping origin-center" 
        style={{ animationDuration: '4s' }} 
      />
      <div 
        className="absolute -left-12 -top-12 w-24 h-24 rounded-full border-2 border-primary/50 bg-primary/20 animate-ping origin-center" 
        style={{ animationDuration: '2.5s', animationDelay: '0.5s' }} 
      />
      {/* Central Core */}
      <div className="absolute -left-2 -top-2 w-4 h-4 rounded-full bg-primary shadow-[0_0_20px_rgba(168,85,247,1)] border-2 border-background" />
      {/* Subtle central glow */}
      <div className="absolute -left-8 -top-8 w-16 h-16 rounded-full bg-primary/20 blur-xl mix-blend-screen" />
    </>
  );
}

