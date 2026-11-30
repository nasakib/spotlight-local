'use client';

import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

type TimeOfDay = 'sunrise' | 'day' | 'afternoon' | 'sunset' | 'night';

interface AnimatedNavBackgroundProps {
  timeOfDay: TimeOfDay;
  /** Hub coordinates in viewport pixels. The radar pulse originates here and any
   *  background object whose center is currently being crossed by the pulse glows purple. */
  radarOriginX?: number;
  radarOriginY?: number;
}

const RADAR_PERIOD_MS = 3000;
const RADAR_BAND_PX = 70;

export function AnimatedNavBackground({ timeOfDay, radarOriginX, radarOriginY }: AnimatedNavBackgroundProps) {
  const isNight = timeOfDay === 'night' || timeOfDay === 'sunset';
  const containerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = React.useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // requestAnimationFrame loop: any descendant with class `radar-target` glows purple
  // while the expanding radar pulse is currently passing over its center.
  // We track the previous "lit" set in a WeakSet so we only mutate inline styles
  // on transitions (off→on or on→off), keeping the per-frame work minimal.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = containerRef.current;
    if (!root) return;
    let raf = 0;
    const start = performance.now();
    const hubX = radarOriginX ?? 24;
    const hubY = radarOriginY ?? window.innerHeight / 2;
    const maxRadius = Math.hypot(window.innerWidth, window.innerHeight) * 1.2;
    const lit = new WeakSet<HTMLElement>();
    const GLOW_FILTER =
      'drop-shadow(0 0 10px rgba(168,85,247,0.95)) drop-shadow(0 0 20px rgba(168,85,247,0.6)) brightness(1.6)';

    const tick = () => {
      const elapsed = (performance.now() - start) % RADAR_PERIOD_MS;
      const phase = elapsed / RADAR_PERIOD_MS;
      const radius = phase * maxRadius;
      const targets = root.querySelectorAll<HTMLElement>('.radar-target');
      targets.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = Math.hypot(cx - hubX, cy - hubY);
        const within = Math.abs(d - radius) < RADAR_BAND_PX;
        const wasLit = lit.has(el);
        if (within && !wasLit) {
          el.style.filter = GLOW_FILTER;
          lit.add(el);
        } else if (!within && wasLit) {
          el.style.filter = '';
          lit.delete(el);
        }
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [radarOriginX, radarOriginY]);

  if (!mounted) {
      return (
        <div
          ref={containerRef}
          className="absolute inset-0 overflow-hidden transition-colors duration-1000 bg-purple-950/40"
          style={{ imageRendering: 'pixelated' }}
        />
      );
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden transition-colors duration-1000 bg-purple-950/40"
      style={{ imageRendering: 'pixelated' }}
    >
      {/* Grid overlay */}
      <div
        className="absolute inset-0 z-10"
        style={{
          backgroundImage:
            'linear-gradient(rgba(124, 58, 237, 0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(124, 58, 237, 0.15) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      {isNight ? (
        <>
          {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
              key={`star-${i}`}
              initial={{ opacity: Math.random() * 0.5 + 0.2 }}
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ duration: 2 + Math.random() * 3, repeat: Infinity, ease: 'easeInOut', delay: Math.random() * 2 }}
              className="absolute bg-white radar-target"
              style={{
                width: Math.random() > 0.8 ? '4px' : '2px',
                height: Math.random() > 0.8 ? '4px' : '2px',
                top: `${Math.random() * 100}%`,
                left: `${Math.random() * 100}%`,
              }}
            />
          ))}

          <svg className="absolute inset-0 w-full h-full opacity-40 pointer-events-none" style={{ filter: 'drop-shadow(0 0 2px rgba(255,255,255,0.8))' }}>
            <path
              d="M 50 100 L 120 150 L 100 250 L 200 300 L 250 180 L 320 120"
              fill="none"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1"
              strokeDasharray="2 4"
            />
            {[
              [50, 100], [120, 150], [100, 250], [200, 300], [250, 180], [320, 120],
            ].map(([cx, cy], i) => (
              <rect key={`node-${i}`} x={cx - 1.5} y={cy - 1.5} width="3" height="3" fill="white" />
            ))}
          </svg>

          {[
            { id: 1, initialX: -50, yPos: [100, 80, 120, 90], delay: 0, duration: 15, scale: 1 },
            { id: 2, initialX: -200, yPos: [150, 130, 170, 140], delay: 2, duration: 18, scale: 0.8 },
            { id: 3, initialX: -100, yPos: [50, 40, 70, 60], delay: 5, duration: 12, scale: 1.2 },
            { id: 4, initialX: -300, yPos: [200, 180, 220, 190], delay: 8, duration: 20, scale: 0.9 },
          ].map((bat) => (
            <motion.div
              key={`bat-${bat.id}`}
              initial={{ x: bat.initialX, y: bat.yPos[0], scale: bat.scale }}
              animate={{ x: 800, y: bat.yPos }}
              transition={{ duration: bat.duration, repeat: Infinity, ease: 'linear', delay: bat.delay }}
              className="absolute top-20 text-white opacity-60 flex gap-1 z-20 radar-target"
            >
              <svg width="24" height="12" viewBox="0 0 24 12" shapeRendering="crispEdges">
                <rect x="10" y="4" width="4" height="4" fill="currentColor" />
                <rect x="8" y="2" width="2" height="4" fill="currentColor" />
                <rect x="14" y="2" width="2" height="4" fill="currentColor" />
                <motion.g animate={{ scaleY: [1, -1, 1] }} transition={{ duration: 0.4, repeat: Infinity }} style={{ originY: '4px' }}>
                  <rect x="2" y="0" width="6" height="4" fill="currentColor" />
                  <rect x="16" y="0" width="6" height="4" fill="currentColor" />
                </motion.g>
              </svg>
            </motion.div>
          ))}
        </>
      ) : (
        <>
          {Array.from({ length: 4 }).map((_, i) => (
            <motion.div
              key={`cloud-${i}`}
              initial={{ x: -100 }}
              animate={{ x: 500 }}
              transition={{ duration: 30 + i * 10, repeat: Infinity, ease: 'linear', delay: i * -15 }}
              className="absolute opacity-60 mix-blend-overlay radar-target"
              style={{ top: `${15 + i * 20}%` }}
            >
              <svg width="48" height="24" viewBox="0 0 48 24" fill="white" shapeRendering="crispEdges">
                <rect x="8" y="16" width="32" height="8" />
                <rect x="16" y="8" width="16" height="8" />
                <rect x="24" y="0" width="8" height="8" />
              </svg>
            </motion.div>
          ))}

          <motion.div
            initial={{ x: -20, y: 150 }}
            animate={{ x: 500, y: 120 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
            className="absolute opacity-50 flex gap-4 radar-target"
          >
            {[1, 2].map((bird) => (
              <svg key={bird} width="16" height="8" viewBox="0 0 16 8" fill="currentColor" shapeRendering="crispEdges" className="text-white">
                <motion.g animate={{ scaleY: [1, 0.2, 1] }} transition={{ duration: 0.6, repeat: Infinity }} style={{ originY: '4px' }}>
                  <rect x="0" y="0" width="8" height="2" />
                  <rect x="8" y="0" width="8" height="2" />
                  <rect x="6" y="2" width="4" height="2" />
                </motion.g>
              </svg>
            ))}
          </motion.div>
        </>
      )}
    </div>
  );
}

