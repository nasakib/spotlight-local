'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Search,
  Globe2,
  CalendarRange,
  Sparkles,
  Compass,
  X,
} from 'lucide-react';
import { cn } from '@/shared/utils';
import { useUser } from '@/shared/providers/firebase/provider';
import { useIsMobile } from '@/shared/hooks/use-mobile';

/**
 * Mobile-only navigation launcher.
 *  - Idle: a discreet circular FAB anchored bottom-right (safe-area aware).
 *  - Tap to expand into a floating glass pill of primary destinations.
 *  - Auto-collapses on route change, outside tap, Escape, or item selection.
 *  - Hidden on >= md breakpoints, on auth/landing routes, and for guests.
 */
type NavItem = {
  href: string;
  label: string;
  icon: typeof Flame;
  primary?: boolean;
};

const NAV_ITEMS: readonly NavItem[] = [
  { href: '/pulse', label: 'Pulse', icon: Flame },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/ai-concierge', label: 'Concierge', icon: Sparkles, primary: true },
  { href: '/tribes', label: 'Tribes', icon: Globe2 },
  { href: '/calendar', label: 'Plans', icon: CalendarRange },
];

const HIDDEN_PREFIXES = ['/signin', '/signup', '/onboarding'];

export function MobileBottomNav() {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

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

  if (!isMobile) return null;
  if (!user || user.isAnonymous) return null;
  if (pathname === '/' || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'md:hidden fixed right-4 z-50 flex flex-col items-end gap-3',
        'bottom-[calc(env(safe-area-inset-bottom,0px)+1rem)]'
      )}
    >
      {open && (
        <nav
          aria-label="Primary"
          className={cn(
            'flex items-end gap-1 rounded-full border border-border/50',
            'bg-background/90 backdrop-blur-xl shadow-[0_18px_40px_-12px_rgba(0,0,0,0.45)]',
            'px-2 py-2 animate-in fade-in slide-in-from-bottom-2 duration-200'
          )}
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(item.href + '/');
            const Icon = item.icon;

            if (item.primary) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    'group flex h-12 w-12 shrink-0 items-center justify-center rounded-full',
                    'bg-gradient-to-br from-primary to-primary/70 text-primary-foreground',
                    'shadow-[0_10px_24px_-8px_hsl(var(--primary)/0.7)]',
                    'transition-transform active:scale-95'
                  )}
                >
                  <Icon className="h-5 w-5" />
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  'group relative flex flex-col items-center justify-center gap-1 rounded-full px-2.5 py-1.5 transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full transition-all',
                    isActive ? 'bg-primary/15 shadow-inner shadow-primary/20' : 'bg-transparent'
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[9.5px] font-semibold leading-none tracking-wide">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      )}

      <button
        type="button"
        aria-label={open ? 'Close navigation' : 'Open navigation'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-full border border-border/50',
          'bg-background/90 backdrop-blur-xl text-foreground',
          'shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)] transition-transform active:scale-95',
          open && 'bg-primary text-primary-foreground border-transparent'
        )}
      >
        {open ? <X className="h-5 w-5" /> : <Compass className="h-5 w-5" />}
      </button>
    </div>
  );
}

