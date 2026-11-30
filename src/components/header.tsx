'use client';

import { useUser } from '@/shared/providers/firebase/provider';
import { NotificationBell } from './notification-bell';
import { ThemeToggle } from './theme-toggle';
import { GlobalSearchBar } from './global-search-bar';
import { MessageCircleMore } from 'lucide-react';
import Link from 'next/link';
import { useWeather } from '@/shared/providers/weather';
import { useTheme } from 'next-themes';
import { cn } from '@/shared/utils';
import { SidebarToggle } from '@/components/ui/sidebar';
import { useEffect, useState } from 'react';

export default function Header() {
  const { user, loading } = useUser();
  const { timeOfDay } = useWeather();
  const { resolvedTheme } = useTheme();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const isDarkMode = resolvedTheme === 'dark';
  const isNight = timeOfDay === 'night';
  const isDarkHeader = hasMounted && (isDarkMode || isNight);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b backdrop-blur-xl transition-colors duration-700',
        isDarkHeader
          ? 'border-border/20 bg-background/80 shadow-sm supports-[backdrop-filter]:bg-background/80'
          : 'border-purple-200/70 bg-white/95 shadow-[0_10px_30px_rgba(168,85,247,0.12)] supports-[backdrop-filter]:bg-white/88'
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between px-3 sm:px-6">
        {/* Left Spacer */}
        <div className="flex flex-1 items-center justify-start">
          <SidebarToggle />
        </div>

        {/* Centered Search Bar */}
        <div className="flex shrink-0 items-center justify-center w-full max-w-[200px] sm:max-w-md mx-2">
          {user && <GlobalSearchBar />}
        </div>

        {/* Right Actions */}
        <div className="flex flex-1 shrink-0 items-center justify-end gap-1">
          {!loading && user && (
            <>
              <Link
                href="/messages"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                title="Messages"
              >
                <MessageCircleMore className="h-5 w-5" />
              </Link>
              <ThemeToggle />
              <NotificationBell />
            </>
          )}
        </div>
      </div>
    </header>
  );
}

