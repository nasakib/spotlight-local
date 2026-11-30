'use client';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useState, useRef, TouchEvent, MouseEvent } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/shared/utils';

export function MediaViewer({
  open,
  onOpenChange,
  media,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  media: { url: string; type: 'image' | 'video' | 'audio'; fallbackUrls?: string[] } | null;
}) {
  const [offsetY, setOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const dragStartY = useRef(0);
  const lastTap = useRef(0);

  const handleTouchStart = (e: TouchEvent | React.TouchEvent) => {
    if (isZoomed) return;
    dragStartY.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: TouchEvent | React.TouchEvent) => {
    if (!isDragging || isZoomed) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - dragStartY.current;
    setOffsetY(diff);
  };

  const handleTouchEnd = () => {
    if (!isDragging || isZoomed) return;
    setIsDragging(false);
    if (Math.abs(offsetY) > 120) {
      handleClose();
    } else {
      setOffsetY(0);
    }
  };

  const handleClose = () => {
    setOffsetY(0);
    setIsZoomed(false);
    onOpenChange(false);
  };

  const toggleZoom = (e?: MouseEvent | TouchEvent | React.MouseEvent | React.TouchEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsZoomed(!isZoomed);
    setOffsetY(0);
  };

  const handleDoubleTap = (e: MouseEvent | TouchEvent | React.MouseEvent | React.TouchEvent) => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    if (now - lastTap.current < DOUBLE_TAP_DELAY) {
      toggleZoom(e);
    }
    lastTap.current = now;
  };

  if (!media) return null;

  // Calculate dynamic opacity and scale based on swipe drag distance
  const dragProgress = Math.min(1, Math.abs(offsetY) / 300);
  const opacity = isDragging ? Math.max(0.4, 1 - dragProgress) : 1;
  const scale = isDragging && !isZoomed ? Math.max(0.85, 1 - dragProgress * 0.15) : (isZoomed ? 2 : 1);

  return (
    <Dialog open={open} onOpenChange={(val) => { if (!val) handleClose(); }}>
      <DialogContent 
        className={cn(
          "max-w-none w-screen h-[100dvh] m-0 p-0 border-none rounded-none flex items-center justify-center overflow-hidden transition-colors duration-200",
          // Hide default dialog close button
          "[&>button]:hidden",
          // Apply blur and background dynamically
          isDragging ? "bg-black/60 backdrop-blur-md" : "bg-black/95 backdrop-blur-3xl"
        )}
        style={{
          backgroundColor: `rgba(0,0,0,${Math.max(0, opacity * 0.95)})`,
        }}
      >
        <DialogTitle className="sr-only">Media Viewer</DialogTitle>
        
        {/* Floating Top Bar */}
        <div 
          className="absolute top-0 left-0 w-full p-4 flex justify-end items-center z-50 transition-opacity duration-300"
          style={{ opacity: isDragging ? 0 : 1 }}
        >
          {media.type === 'image' && (
             <button 
                onClick={toggleZoom}
                className="p-3 mr-2 rounded-full bg-black/40 text-white/90 hover:bg-black/60 hover:text-white transition-all backdrop-blur-md"
              >
                {isZoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
             </button>
          )}
          <button 
            onClick={handleClose}
            className="p-3 rounded-full bg-black/40 text-white/90 hover:bg-black/60 hover:text-white transition-all backdrop-blur-md"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Media Container with Swipe Tracking */}
        <div 
          className="w-full h-full flex items-center justify-center relative touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={handleDoubleTap}
        >
          <div 
            className={cn(
              "relative transition-transform origin-center will-change-transform",
              isDragging ? "duration-0" : "duration-300 ease-out",
              isZoomed && "cursor-zoom-out"
            )}
            style={{
              transform: `translateY(${offsetY}px) scale(${scale})`,
            }}
          >
            {media.type === 'image' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img 
                src={media.url} 
                alt="Expanded media" 
                className="w-[100vw] h-[100dvh] object-contain select-none" 
                style={{ touchAction: isZoomed ? 'pan-x pan-y' : 'pinch-zoom' }}
                draggable={false}
                onError={(event) => {
                  const img = event.currentTarget;
                  const tried = (img.dataset.triedFallbacks || '').split('|').filter(Boolean);
                  const next = (media.fallbackUrls || []).find((candidate) => candidate && candidate !== img.src && !tried.includes(candidate));
                  if (next) {
                    tried.push(img.src);
                    img.dataset.triedFallbacks = tried.join('|');
                    img.src = next;
                  }
                }}
              />
            ) : media.type === 'video' ? (
              <video
                src={media.url}
                controls
                autoPlay
                playsInline
                className="w-[100vw] h-auto max-h-[100dvh] bg-transparent"
                onClick={(e) => e.stopPropagation()} // Let video controls work without triggering double tap
              />
            ) : (
              <div className="py-10 px-6 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl w-[85vw] max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-white/10 flex items-center justify-center animate-pulse">
                   <div className="w-8 h-8 rounded-full bg-white/20" />
                </div>
                <p className="text-sm text-white/80 mb-6 font-bold text-center tracking-widest uppercase">Audio Playback</p>
                <audio
                  src={media.url}
                  controls
                  autoPlay
                  preload="metadata"
                  className="w-full h-10"
                />
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
