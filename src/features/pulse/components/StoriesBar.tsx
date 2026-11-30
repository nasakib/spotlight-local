'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useMotionValue, animate } from 'framer-motion';
import { X } from 'lucide-react';
import type { Story } from '@/lib/types';
import Image from 'next/image';
import dynamic from 'next/dynamic';

const AddStoryButton = dynamic(
  () => import('./AddStoryButton').then((mod) => mod.AddStoryButton),
  { ssr: false }
);
import { StoryPin } from './story-pin';
import { StoryMapBackground } from './story-map-background';
import { RadarPulse } from './radar-pulse';
import { viewStoryAction } from '@/app/pulse/actions/stories-create';

interface StoriesBarProps {
  stories: Story[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pulseItems?: any[];
  onStoryCreated?: () => void;
  highlightedMapItemId?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMapItemSelect?: (item: any) => void;
}


export function StoriesBar({ stories, pulseItems = [], onStoryCreated, highlightedMapItemId, onMapItemSelect }: StoriesBarProps) {
  const [selectedAuthorId, setSelectedAuthorId] = useState<string | null>(null);

  // Group stories by author
  const groupedStories = useMemo(() => {
    const groups: Record<string, Story[]> = {};
    stories.forEach((story) => {
      if (!groups[story.authorId]) {
        groups[story.authorId] = [];
      }
      groups[story.authorId].push(story);
    });
    // Sort each group so oldest is first (to view chronologically)
    Object.values(groups).forEach((group) => {
      group.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    });
    return groups;
  }, [stories]);

  const authors = Object.keys(groupedStories).map(authorId => {
    const group = groupedStories[authorId];
    const firstStory = group[0];
    return {
      authorId,
      authorName: firstStory.authorName,
      authorImage: firstStory.authorImage,
      hasUnseen: true, // simplified for now, would typically check local storage or DB
    };
  });
  const rotation = useMotionValue(0);

  if (authors.length === 0) {
    return (
      // `isolate` keeps the map's `mix-blend-*` layer in its own stacking
      // context so the stories component can never overlap the sticky
      // tribe-pulse tabs while the page is scrolled.
      <div className="isolate relative w-full h-[240px] mt-2 mb-0 rounded-[3rem] flex items-center justify-center shadow-md">
        {/* Map wrapper for rounded corners */}
        <div className="absolute inset-0 rounded-[3rem] overflow-hidden bg-gradient-to-tr from-primary/10 via-background to-secondary/10">
          {/* Map fills the rounded container exactly so it reads as one surface
              with the hub, instead of bleeding past it. */}
          <StoryMapBackground />
        </div>
        {/* Radar pulse emanates from the base (bottom center) of the story
            component so the rings always read as broadcasting from the hub. */}
        <RadarPulse className="absolute left-1/2 bottom-0 -translate-x-1/2 z-30" variant="semicircle" />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-40 h-24 rounded-t-full bg-background/60 flex items-center justify-center pb-2 z-20 backdrop-blur-md">
          <div className="transform -translate-y-2 flex items-center justify-center">
             <AddStoryButton onCreated={onStoryCreated} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Top Semi-Circle Layout (U-Shape / Dial) – sized so pins fit fully.
          The map background and the dial share the same container with no
          horizontal bleed so the tribe map reads as one surface flush
          with the story component. `isolate` confines the map's
          `mix-blend-*` stacking context so it can't escape and overlap the
          sticky tribe-pulse tabs when the page is scrolled. */}
      <div className="isolate relative w-full h-[320px] mt-0 mb-0 bg-transparent flex justify-center rounded-3xl">
        <div className="absolute inset-0 rounded-3xl overflow-hidden">
          <StoryMapBackground
            items={pulseItems}
            highlightedItemId={highlightedMapItemId}
            onItemSelect={onMapItemSelect}
          />
        </div>
        {/* Radar pulse emanates from the base (bottom center) of the story
            component so the rings always read as broadcasting from the hub. */}
        <RadarPulse className="absolute left-1/2 bottom-0 -translate-x-1/2 z-30" variant="semicircle" />
        {/* Hub / Inner Semi-Circle */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-40 h-24 rounded-t-full bg-background/60 backdrop-blur-md flex items-center justify-center z-20 pb-2">
          <div className="transform -translate-y-2 flex items-center justify-center">
             <AddStoryButton onCreated={onStoryCreated} />
          </div>
        </div>

        {/* Rotatable Outer Dial (Stories) – horizontally centered so the half-circle
            of pins fans out symmetrically around the hub at the top of the component.
            The dial's geometric center lands at `bottom: 96px` (the top of the
            hub dome, where the RadarPulse also sits), and each pin sits at
            translateY(-140px) from that center. */}
        <motion.div
          className="absolute bottom-[96px] mb-[-200px] left-1/2 -ml-[200px] w-[400px] h-[400px] rounded-full z-10 cursor-grab active:cursor-grabbing"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0}
          onDrag={(e, info) => {
            const maxRot = Math.max(0, (authors.length - 4) * 15);
            let nextRot = rotation.get() + info.delta.x * 0.3;
            // Add slight elasticity bounds
            if (nextRot > maxRot + 20) nextRot = maxRot + 20;
            if (nextRot < -maxRot - 20) nextRot = -maxRot - 20;
            rotation.set(nextRot);
          }}
          onDragEnd={() => {
            const maxRot = Math.max(0, (authors.length - 4) * 15);
            if (rotation.get() > maxRot) animate(rotation, maxRot, { type: 'spring', damping: 20 });
            if (rotation.get() < -maxRot) animate(rotation, -maxRot, { type: 'spring', damping: 20 });
          }}
          style={{ rotate: rotation }}
        >
          {authors.map((author, i) => {
            const total = authors.length;
            // Spread items along an arc from -60 to +60 degrees
            const spread = Math.min(180, total * 30);
            const startAngle = -spread / 2;
            const angleStep = total > 1 ? spread / (total - 1) : 0;
            const baseAngle = total === 1 ? 0 : startAngle + i * angleStep;
            
            return (
              <StoryPin 
                key={author.authorId}
                author={author}
                baseAngle={baseAngle}
                rotation={rotation}
                onSelect={setSelectedAuthorId}
              />
            );
          })}
        </motion.div>
      </div>

      {/* Full Screen Viewer */}
      <AnimatePresence>
        {selectedAuthorId && (
          <StoryViewer
            stories={groupedStories[selectedAuthorId]}
            onClose={() => setSelectedAuthorId(null)}
            onNextAuthor={() => {
              const currentIndex = authors.findIndex(a => a.authorId === selectedAuthorId);
              if (currentIndex < authors.length - 1) {
                setSelectedAuthorId(authors[currentIndex + 1].authorId);
              } else {
                setSelectedAuthorId(null);
              }
            }}
            onPrevAuthor={() => {
              const currentIndex = authors.findIndex(a => a.authorId === selectedAuthorId);
              if (currentIndex > 0) {
                setSelectedAuthorId(authors[currentIndex - 1].authorId);
              } else {
                setSelectedAuthorId(null);
              }
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

interface StoryViewerProps {
  stories: Story[];
  onClose: () => void;
  onNextAuthor: () => void;
  onPrevAuthor: () => void;
}

function StoryViewer({ stories, onClose, onNextAuthor, onPrevAuthor }: StoryViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const currentStory = stories[currentIndex];

  // Increment view count once per story shown
  useEffect(() => {
    if (!currentStory) return;
    void viewStoryAction(currentStory.id);
  }, [currentStory]);

  const handleNext = useCallback(() => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setProgress(0);
    } else {
      onNextAuthor();
    }
  }, [currentIndex, stories.length, onNextAuthor]);

  useEffect(() => {
    // 5 second duration per story
    const DURATION = 5000;
    const interval = 50;
    
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (interval / DURATION) * 100;
        if (next >= 100) {
          handleNext();
          return 0;
        }
        return next;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [handleNext]);

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
      setProgress(0);
    } else {
      onPrevAuthor();
    }
  };

  if (!currentStory) return null;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
    >
      <div className="relative w-full max-w-md h-full sm:h-[90vh] sm:rounded-[2rem] overflow-hidden bg-zinc-900">
        
        {/* Progress Bars */}
        <div className="absolute top-0 left-0 w-full z-20 flex space-x-1 p-4 pt-6">
          {stories.map((story, i) => (
            <div key={story.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
              <div 
                className="h-full bg-white transition-all duration-75 linear"
                style={{ 
                  width: i === currentIndex ? `${progress}%` : i < currentIndex ? '100%' : '0%' 
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-10 left-0 w-full z-20 flex justify-between items-center px-4">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-zinc-700 overflow-hidden relative">
              {currentStory.authorImage && (
                <Image src={currentStory.authorImage} alt={currentStory.authorName} fill className="object-cover" />
              )}
            </div>
            <span className="text-white font-semibold shadow-sm">{currentStory.authorName}</span>
          </div>
          <button onClick={onClose} className="p-2 text-white/80 hover:text-white transition">
            <X size={24} />
          </button>
        </div>

        {/* Media */}
        <div className="absolute inset-0 w-full h-full">
          {currentStory.mediaType === 'image' ? (
            <Image src={currentStory.mediaUrl} alt="Story" fill className="object-cover" priority />
          ) : (
            <video src={currentStory.mediaUrl} autoPlay muted playsInline className="w-full h-full object-cover" />
          )}
          
          {/* Subtle gradient overlay to make text readable */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60 pointer-events-none" />
        </div>

        {/* Caption */}
        {currentStory.caption && (
          <div className="absolute bottom-12 left-0 w-full p-6 z-20">
            <p className="text-white text-lg font-medium drop-shadow-md text-center">{currentStory.caption}</p>
          </div>
        )}

        {/* Tap Zones */}
        <div className="absolute inset-0 w-full h-full flex z-10">
          <div className="w-1/3 h-full cursor-pointer" onClick={handlePrev} />
          <div className="w-2/3 h-full cursor-pointer" onClick={handleNext} />
        </div>
      </div>
    </motion.div>
  );
}

