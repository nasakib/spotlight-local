'use client';

import React from 'react';
import { motion, useTransform, type MotionValue } from 'framer-motion';
import Image from 'next/image';

export interface StoryPinProps {
  author: {
    authorId: string;
    authorName: string;
    authorImage?: string;
  };
  baseAngle: number;
  rotation: MotionValue<number>;
  onSelect: (id: string) => void;
}

export function StoryPin({ author, baseAngle, rotation, onSelect }: StoryPinProps) {
  // Counter-rotate so the pin shape (and avatar inside) stays upright as the dial spins.
  const counterRotation = useTransform(rotation, (r: number) => -r - baseAngle);

  return (
    <motion.div
      className="absolute top-1/2 left-1/2 -ml-[32px] -mt-[40px] w-[64px] h-[80px]"
      style={{
        // Place each pin on the dial's arc; rotation is set by `baseAngle` and the
        // counter-rotation below keeps the pin upright as the dial spins.
        transform: `rotate(${baseAngle}deg) translateY(-140px)`,
      }}
    >
      {/* Counter-rotating wrapper — keeps the SL-style pin upright as the dial spins. */}
      <motion.button
        onClick={() => onSelect(author.authorId)}
        className="w-full h-full cursor-pointer outline-none"
        style={{ rotate: counterRotation }}
        whileHover={{ y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <div className="flex flex-col items-center w-full h-full">
        {/* SL's iconic pin = rounded-square badge with avatar inside, sitting on a
            downward-pointing triangle pointer. Mirrors components/local-map/identity-map-pin.tsx. */}
        <div className="relative rounded-[1.15rem] border border-background/80 bg-background/95 p-[3px] shadow-xl backdrop-blur-sm">
          <div className="absolute -inset-1 rounded-[1.35rem] bg-gradient-to-tr from-yellow-400/40 via-pink-500/40 to-purple-500/40 blur-sm -z-10" />
          <div className="h-11 w-11 rounded-[0.95rem] overflow-hidden border-2 border-background shadow-sm bg-muted relative">
            {author.authorImage ? (
              <Image src={author.authorImage} alt={author.authorName} fill className="object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-base font-bold text-foreground">
                {author.authorName.charAt(0)}
              </div>
            )}
          </div>
        </div>
        {/* Downward-pointing pin tip */}
        <div className="w-0 h-0 border-l-[7px] border-r-[7px] border-t-[10px] border-l-transparent border-r-transparent border-t-background drop-shadow-md -mt-[1px]" />
        <span className="text-[10px] font-semibold truncate w-16 text-center text-foreground/80 drop-shadow-sm mt-0.5">
          {author.authorName}
        </span>
        </div>
      </motion.button>
    </motion.div>
  );
}

