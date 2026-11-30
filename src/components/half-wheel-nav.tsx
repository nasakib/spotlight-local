'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Flame,
  Globe2,
  CalendarRange,
  Sparkles,
  X,
  ChevronRight,
  Ticket,
  User,
  UserCircle2,
} from 'lucide-react';
import { cn } from '@/shared/utils';
import { useUser } from '@/shared/providers/firebase/provider';
import { useWeather } from '@/shared/providers/weather';
import { NotificationBell } from './notification-bell';
import dynamic from 'next/dynamic';

const AccountDropdown = dynamic(() => import('./account-dropdown'), { ssr: false });
const PlansDropdown = dynamic(() => import('./plans-dropdown'), { ssr: false });
import { AnimatedNavBackground } from './animated-nav-background';

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
};

// Main nav items arranged on a generous outer arc, easy to reach with a thumb.
const MAIN_ITEMS: readonly NavItem[] = [
  { href: '/pulse', label: 'Pulse', icon: Flame },
  { href: '/locality', label: 'Locality', icon: Ticket },
  { href: '/tribes', label: 'Tribes', icon: Globe2 },
  { href: '/calendar', label: 'Plans', icon: CalendarRange },
  { href: '/ai-concierge', label: 'Concierge', icon: Sparkles },
];

// Account items live on the inner arc, also easy to reach.
const ACCOUNT_ITEMS: readonly NavItem[] = [
  { href: '/profile', label: 'My Profile', icon: UserCircle2 },
  { href: '/account', label: 'Account', icon: User },
];

const HIDDEN_PREFIXES = ['/signin', '/signup', '/onboarding'];

// When the elastic stretch passes this many pixels we "pop the bubble" and open the wheel.
const POP_THRESHOLD = 60;
// Hard ceiling — once exceeded, the bubble visually pops/bursts.
const ELASTIC_MAX = 110;
// X coordinate (in viewport pixels) used as the hub origin for the radar layer
// and as the default for the animated background's intercept calculations.
const HUB_X_PX = 24;

// Hub coords (in viewport pixels); kept in sync with the visual hub for the radar layer.
function getHubCoords() {
  if (typeof window === 'undefined') return { x: HUB_X_PX, y: 0 };
  return { x: HUB_X_PX, y: window.innerHeight / 2 };
}

export function HalfWheelNav() {
  const pathname = usePathname();
  const { user } = useUser();
  const { timeOfDay } = useWeather();

  // High-level state machine for the morph chain:
  //   closed (pill)  →  midCircle (~55% of wheel radius)  →  open (full wheel emanates)
  //   ↑ on close, the chain reverses.  'popping' is a transient bubble-burst flash.
  const [open, setOpen] = useState(false);
  const [midCircleVisible, setMidCircleVisible] = useState(false);
  const [shellVisible, setShellVisible] = useState(false);
  const [itemsVisible, setItemsVisible] = useState(false);
  const [popping, setPopping] = useState(false);

  const [isSwiping, setIsSwiping] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const [hub, setHub] = useState(() => getHubCoords());

  // Keep hub coords up-to-date so the radar layer & background can intercept relative to it.
  useEffect(() => {
    const update = () => setHub(getHubCoords());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Drive the staged open/close timeline so the morph reads as
  //   pill  →  mid-sized circle (~55% of the wheel)  →  full wheel emanates  →  items spring in
  useEffect(() => {
    let t1: ReturnType<typeof setTimeout> | undefined;
    let t2: ReturnType<typeof setTimeout> | undefined;
    let t3: ReturnType<typeof setTimeout> | undefined;
    if (open) {
      // Stage 1: pill morphs into a medium circle. Stage 2: that circle emanates the
      // larger nav wheel. Stage 3: items spring into place along the arc.
      setMidCircleVisible(true);
      t1 = setTimeout(() => setShellVisible(true), 220);
      t2 = setTimeout(() => setItemsVisible(true), 460);
    } else {
      // Reverse: items collapse, shell shrinks back into the mid circle, then back to pill.
      setItemsVisible(false);
      t1 = setTimeout(() => setShellVisible(false), 140);
      t3 = setTimeout(() => setMidCircleVisible(false), 320);
    }
    return () => {
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
      if (t3) clearTimeout(t3);
    };
  }, [open]);

  // Auto-open the wheel when navigating from the Get Started button (which
  // routes to e.g. /search?openSidebar=1) or whenever we land on /get-started.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const wantsOpen = pathname === '/get-started' || params.get('openSidebar') === '1';
    setOpen(wantsOpen);
  }, [pathname]);

  // Close on outside tap or escape
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const triggerBubblePop = useCallback(() => {
    setPopping(true);
    setIsSwiping(false);
    setDragOffset(0);
    setTimeout(() => {
      setPopping(false);
      setOpen(true);
    }, 180);
  }, []);

  // Pointer event handlers for the elastic bubble stretch
  const handlePointerDown = (e: React.PointerEvent) => {
    touchStartX.current = e.clientX;
    touchStartY.current = e.clientY;
    setIsSwiping(true);
    setDragOffset(0);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isSwiping || popping) return;
    const deltaX = Math.max(0, e.clientX - touchStartX.current);
    // Non-linear stretching (friction) – the rubber band can stretch up to ELASTIC_MAX px.
    const stretch = Math.min(deltaX * 0.5, ELASTIC_MAX);
    setDragOffset(stretch);

    // If we exceed the elastic capability while finger is still on the screen, pop the bubble.
    if (deltaX * 0.5 >= ELASTIC_MAX && !open) {
      triggerBubblePop();
    } else if (stretch > POP_THRESHOLD * 1.4 && !open) {
      // soft open without burst when we cross the pop threshold but stay within elastic range
      setOpen(true);
      setIsSwiping(false);
      setDragOffset(0);
    }
  };

  const handlePointerUp = () => {
    setIsSwiping(false);
    setDragOffset(0);
  };

  if (!user || user.isAnonymous) return null;
  if (pathname === '/' || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  // Hub geometry (the pill button that morphs through stages).
  // The full nav wheel is a roughly-circular blob with radius WHEEL_VMIN/2 of the screen's
  // smaller dimension (so ~0.35 * screen radius). The mid-circle stage is ~58% of the wheel.
  // The closed pill is a regular-sized vertical pill flush against the left edge.
  const WHEEL_VMIN = 70; // diameter of the full wheel as vmin (radius ≈ 0.35 of screen)
  const MID_VMIN = WHEEL_VMIN * 0.58; // mid-stage circle ≈ 58% of wheel
  const PILL_W = isSwiping ? 18 + dragOffset : 18;
  const PILL_H = 96;

  return (
    <>
      {/* Scrim with dynamic animated pixel art background. The background reads the
          hub coords so its objects can glow purple when the radar pulse intercepts them. */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 backdrop-blur-[4px]"
          >
            <AnimatedNavBackground timeOfDay={timeOfDay} radarOriginX={hub.x} radarOriginY={hub.y} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invisible Edge Catcher to completely block iOS swipe-back and handle gestures */}
      {!open && !popping && (
        <div
          className="fixed left-0 top-0 bottom-0 w-12 z-50 touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />
      )}

      {/* Bubble-pop burst — a brief flash where the pill was, simulating a bubble bursting before opening. */}
      <AnimatePresence>
        {popping && (
          <div className="fixed left-0 top-1/2 -translate-y-1/2 z-50 pointer-events-none">
            {[0, 0.06, 0.12].map((d, idx) => (
              <motion.span
                key={`burst-${idx}`}
                initial={{ scale: 0.6, opacity: 0.9 }}
                animate={{ scale: 2.4, opacity: 0 }}
                transition={{ duration: 0.45, delay: d, ease: 'easeOut' }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border-2 border-primary/60 bg-primary/20"
              />
            ))}
            <motion.span
              initial={{ scale: 1, opacity: 0.95 }}
              animate={{ scale: 0.2, opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-14 h-28 rounded-r-full bg-gradient-to-b from-primary to-primary/80"
            />
          </div>
        )}
      </AnimatePresence>

      <div ref={containerRef} className="fixed inset-y-0 left-0 z-50 h-[100dvh] w-0">
        {/* SHELL — anatomically-incorrect circle (~70vmin diameter, radius ≈ 0.35 of the
            screen's smaller dimension). Anchored so its center sits on the left edge
            (transform-origin left center) so the morph reads as the mid-circle inflating
            into the wheel. The irregular border-radius gives it the "incorrect" organic look. */}
        <AnimatePresence>
          {open && shellVisible && (
            <motion.div
              key="wheel-shell"
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.4}
              onDragEnd={(_e, { offset }) => {
                if (offset.x < -80) setOpen(false); // swipe left to close
                if (offset.x > 80) setOpen(false); // also pop closed if dragged outward
              }}
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: [0.55, 1.04, 1], opacity: 1 }}
              exit={{ scale: 0.55, opacity: 0, transition: { duration: 0.22, ease: 'easeIn' } }}
              transition={{ type: 'spring', damping: 20, stiffness: 220, mass: 0.9 }}
              style={{
                transformOrigin: 'left center',
                // "Anatomically incorrect" circle — slightly irregular radii so it reads
                // as a hand-drawn organic blob rather than a perfect oval.
                borderRadius: '52% 48% 50% 50% / 55% 45% 55% 45%',
                width: `${WHEEL_VMIN}vmin`,
                height: `${WHEEL_VMIN}vmin`,
                // Center the wheel vertically; pull it left by half its width so its
                // visual center sits exactly on the left edge of the viewport.
                top: '50%',
                marginTop: `-${WHEEL_VMIN / 2}vmin`,
                marginLeft: `-${WHEEL_VMIN / 2}vmin`,
              }}
              className={cn(
                'absolute left-0 border border-border/30',
                'bg-background/95 backdrop-blur-xl shadow-[10px_0_40px_rgba(0,0,0,0.35)]',
                'overflow-visible touch-none',
              )}
            >
              {/* Items — only render once the shell is fully expanded so they spring out from the hub. */}
              {itemsVisible && (
                <>
                  {/* MAIN items on the outer arc */}
                  {MAIN_ITEMS.map((item, i) => {
                    const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                    const Icon = item.icon;

                    const angleStep = 170 / Math.max(1, MAIN_ITEMS.length - 1);
                    const angle = -85 + i * angleStep;
                    const angleRad = (angle * Math.PI) / 180;

                    // Outer arc — sized so all items stay inside the ~70vmin wheel.
                    const r = 26; // vmin
                    const xOffset = Math.cos(angleRad) * r;
                    const yOffset = Math.sin(angleRad) * r;
                    const x = `${xOffset}vmin`;
                    const y = `${yOffset}vmin`;
                    const isLowerArc = Math.sin(angleRad) > 0;

                    if (item.href === '/calendar') {
                      return (
                        <div
                          key={item.href}
                          className="absolute top-1/2 left-1/2 -ml-6 -mt-6 w-12 h-12"
                          style={{ transform: `translate(${x}, ${y})` }}
                        >
                          <PlansDropdown
                            dropdownSide={isLowerArc ? 'top' : 'bottom'}
                            renderTrigger={() => (
                              <ItemBubble
                                Icon={Icon}
                                label={item.label}
                                isActive={isActive}
                                index={i}
                              />
                            )}
                          />
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="absolute top-1/2 left-1/2 -ml-6 -mt-6 w-12 h-12"
                        style={{ transform: `translate(${x}, ${y})` }}
                      >
                        <ItemBubble
                          Icon={Icon}
                          label={item.label}
                          isActive={isActive}
                          index={i}
                        />
                      </Link>
                    );
                  })}

                  {/* ACCOUNT items on the inner arc — including My Profile */}
                  {ACCOUNT_ITEMS.map((item, i) => {
                    const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                    const Icon = item.icon;

                    const angleStep = 110 / Math.max(1, ACCOUNT_ITEMS.length - 1);
                    const angle = -55 + i * angleStep;
                    const angleRad = (angle * Math.PI) / 180;

                    // Inner arc — vmin-based so it scales with the wheel.
                    const r = 13; // vmin
                    const sinA = Math.sin(angleRad);
                    const x = `${Math.cos(angleRad) * r}vmin`;
                    const y = `${sinA * r}vmin`;

                    if (item.href === '/notifications') {
                      return (
                        <div
                          key={item.href}
                          className="absolute top-1/2 left-1/2 -ml-6 -mt-6 w-12 h-12"
                          style={{ transform: `translate(${x}, ${y})` }}
                        >
                          <NotificationBell
                            renderTrigger={(unreadCount) => (
                              <ItemBubble
                                Icon={Icon}
                                label={item.label}
                                isActive={isActive}
                                index={MAIN_ITEMS.length + i}
                                badge={unreadCount > 0 ? (unreadCount > 99 ? '99+' : String(unreadCount)) : undefined}
                              />
                            )}
                          />
                        </div>
                      );
                    }

                    if (item.href === '/account') {
                      return (
                        <div
                          key={item.href}
                          className="absolute top-1/2 left-1/2 -ml-6 -mt-6 w-12 h-12"
                          style={{ transform: `translate(${x}, ${y})` }}
                        >
                          <AccountDropdown
                            dropdownSide={sinA > 0 ? 'top' : 'bottom'}
                            renderTrigger={() => (
                              <ItemBubble
                                Icon={Icon}
                                label={item.label}
                                isActive={isActive}
                                index={MAIN_ITEMS.length + i}
                              />
                            )}
                          />
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="absolute top-1/2 left-1/2 -ml-6 -mt-6 w-12 h-12"
                        style={{ transform: `translate(${x}, ${y})` }}
                      >
                        <ItemBubble
                          Icon={Icon}
                          label={item.label}
                          isActive={isActive}
                          index={MAIN_ITEMS.length + i}
                        />
                      </Link>
                    );
                  })}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* HUB — single shared bubble that morphs through three stages:
              1) closed pill  →  2) mid-sized circle (~58% of wheel)  →  3) hides as the
              full wheel emanates from it.
            The shell uses transform-origin:left center so it visually grows out of this hub. */}
        {!popping && (
          <motion.button
            layoutId="navHub"
            key="hub"
            onClick={() => setOpen((v) => !v)}
            initial={false}
            animate={
              shellVisible
                ? // Stage 3: fade away — the shell has emanated and now owns the visual.
                  { width: PILL_W, height: PILL_H, marginLeft: 0, opacity: 0, scale: 0.6 }
                : midCircleVisible
                  ? // Stage 2: mid-sized circle (~58% of the wheel diameter), pulled half
                    // off-screen so its visual center sits on the left edge (matching the wheel).
                    {
                      width: `${MID_VMIN}vmin`,
                      height: `${MID_VMIN}vmin`,
                      marginLeft: `-${MID_VMIN / 2}vmin`,
                      opacity: 1,
                      scale: 1,
                    }
                  : // Stage 1: closed pill flush to the left edge.
                    { width: PILL_W, height: PILL_H, marginLeft: 0, opacity: 1, scale: 1 }
            }
            transition={{ type: 'spring', damping: 22, stiffness: 260 }}
            whileTap={{ scale: 0.95 }}
            style={{
              // Pill rounds only on the right; mid-circle is a full circle anchored at
              // the left edge (so its visual center sits on the edge, mirroring the wheel).
              borderTopLeftRadius: 0,
              borderBottomLeftRadius: 0,
              borderTopRightRadius: 9999,
              borderBottomRightRadius: 9999,
            }}
            className={cn(
              'absolute top-1/2 -translate-y-1/2 left-0',
              'bg-gradient-to-b from-primary to-primary/80 text-primary-foreground',
              'flex items-center justify-center',
              'shadow-[6px_0_22px_hsl(var(--primary)/0.5)] border border-l-0 border-border/40',
              'overflow-visible z-30',
            )}
            aria-label={open ? 'Close navigation' : 'Open navigation'}
          >
            {open ? <X className="w-5 h-5" /> : <ChevronRight className="w-4 h-4 opacity-90" />}
          </motion.button>
        )}

        {/* RADAR PULSES — only emanate while the nav circle is actively animating
            (i.e. the morph chain has begun and the mid-circle / wheel is on screen).
            When the nav is fully closed the radar is silent; the rings re-appear the
            instant the user starts opening the wheel and continue while it is open. */}
        {(midCircleVisible || open) && (
        <div
          className="fixed inset-0 pointer-events-none z-[41]"
          aria-hidden
        >
          {[0, 1.0, 2.0].map((delay) => (
            <motion.span
              key={`hub-pulse-${delay}`}
              initial={{ scale: 0.05, opacity: 0.6 }}
              animate={{ scale: [0.05, 0.6, 1.2], opacity: [0.6, 0.35, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut', delay }}
              style={{
                position: 'absolute',
                left: hub.x,
                top: hub.y,
                width: '120vmax',
                height: '120vmax',
                marginLeft: '-60vmax',
                marginTop: '-60vmax',
                borderRadius: '9999px',
                borderWidth: 2,
                borderStyle: 'solid',
                borderColor: 'hsl(var(--primary) / 0.6)',
                background:
                  'radial-gradient(circle at center, hsl(var(--primary) / 0.18) 0%, hsl(var(--primary) / 0.05) 40%, transparent 65%)',
              }}
            />
          ))}
        </div>
        )}
      </div>
    </>
  );
}

// Reusable bubble button used for every nav arc item — keeps animation in one place.
function ItemBubble({
  Icon,
  label,
  isActive,
  index,
  badge,
}: {
  Icon: React.ElementType;
  label: string;
  isActive: boolean;
  index: number;
  badge?: string;
}) {
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0, rotate: -20 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ delay: index * 0.04, type: 'spring', damping: 14, stiffness: 220 }}
      className={cn(
        'w-full h-full rounded-full flex flex-col items-center justify-center gap-0.5 relative transition-all duration-300',
        isActive
          ? 'bg-primary text-primary-foreground shadow-[0_4px_20px_hsl(var(--primary)/0.4)] scale-110'
          : 'bg-surface/80 border border-border/50 text-muted-foreground hover:bg-primary/20 hover:text-foreground hover:scale-105 hover:shadow-[0_4px_12px_rgba(0,0,0,0.1)]',
      )}
    >
      <Icon className="w-5 h-5" />
      {badge && (
        <span className="absolute -top-1 -right-1 h-4.5 min-w-[18px] rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center px-1 shadow-sm shadow-red-500/30 animate-in zoom-in duration-200">
          {badge}
        </span>
      )}
      <span
        className={cn(
          'text-[9px] font-medium absolute -bottom-5 whitespace-nowrap transition-colors',
          isActive ? 'text-primary font-bold' : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
    </motion.div>
  );
}

