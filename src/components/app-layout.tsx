
'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Header from '@/components/header';

const WeatherBackground = dynamic(() => import('@/components/weather-background'), {
  ssr: false,
  loading: () => null,
});
import { useWeather } from '@/shared/providers/weather';
import { useTheme } from 'next-themes';
import { cn } from '@/shared/utils';
import { usePathname } from 'next/navigation';
import { useUser } from '@/shared/providers/firebase/provider';
import { prefetchWithClientCache, hydrateCacheFromStorage } from '@/lib/client-cache';
import { getPulseAction, getTrendingPostsAction } from '@/app/pulse/actions/posts';
import { getAllPublicPlans } from '@/services/server/firestore/public-plans';
import { getAllRecommendations } from '@/services/server/firestore/recommendations';
import { getActiveStoriesAction } from '@/app/pulse/actions/stories';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { GlobalMentionShortcut } from '@/components/global-mention-shortcut';
import AppSidebar from '@/components/sidebar';
import { useSidebar } from './ui/sidebar';
import SpotlightAIFab from '@/components/spotlight-ai-fab';

export default function AppLayout({ children }: { children: React.ReactNode }) {
    const { timeOfDay } = useWeather();
    const { theme, resolvedTheme } = useTheme();
    const pathname = usePathname();
    const { open, isMobile, setOpenMobile } = useSidebar();
    const { user } = useUser();
    const [hasMounted, setHasMounted] = useState(false);

    useEffect(() => {
        setHasMounted(true);
    }, []);


    useEffect(() => {
        if (hasMounted && user && !user.isAnonymous) {
            // Hydrate cache
            hydrateCacheFromStorage(['pulse_spotlight_0', 'trending_posts', 'public_plans', 'recommendations', 'active_stories']);
            
            // Background prefetch common data — fire-and-forget with error suppression
            Promise.allSettled([
              prefetchWithClientCache('pulse_spotlight_0', () => getPulseAction(20, undefined, undefined)),
              prefetchWithClientCache('trending_posts', () => getTrendingPostsAction(20)),
              prefetchWithClientCache('public_plans', () => getAllPublicPlans()),
              prefetchWithClientCache('recommendations', () => getAllRecommendations()),
              prefetchWithClientCache('active_stories', () => getActiveStoriesAction()),
            ]);
        }
    }, [hasMounted, user]);




    
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const shouldOpenSidebar = new URLSearchParams(window.location.search).get('openSidebar') === '1' || pathname === '/get-started';
        if (!shouldOpenSidebar) return;

        if (isMobile) {
            setOpenMobile(true);
        }
    }, [pathname, isMobile, setOpenMobile]);

    const isAuthPage = pathname === '/signin' || pathname === '/signup';
    const isLandingPage = pathname === '/';
    const isWideSurface = pathname.startsWith('/pulse') || pathname.startsWith('/users') || pathname.startsWith('/messages');
    const showGuestNotice = !isAuthPage && !isLandingPage && (!user || user.isAnonymous);

    let themeClass = 'theme-day';
    if (hasMounted) {
      if (theme === 'dark' || (theme === 'system' && resolvedTheme === 'dark')) {
        themeClass = 'dark';
      } else if (theme === 'light' || (theme === 'system' && resolvedTheme === 'light')) {
        themeClass = 'theme-day';
      } else {
        // Fallback
        themeClass = (timeOfDay === 'night' || timeOfDay === 'sunset') ? 'dark' : 'theme-day';
      }
    }

    
    const desktopMarginClass = hasMounted && !isMobile ? (open ? 'ml-64' : 'ml-0') : 'ml-0';

    const isMinimalLayout = isLandingPage || isAuthPage;

    return (
        <div className={cn(themeClass, 'text-foreground transition-colors duration-1000 relative')}>
            {/* Base background layer */}
            <div className="fixed inset-0 z-[-3] bg-background" />
            {/* Elegant Spotlight Local-styled background grid outline */}
            <div className="fixed inset-0 z-[-2] pointer-events-none bg-[radial-gradient(circle_at_center,var(--primary)_1px,transparent_1px)] [background-size:24px_24px] opacity-[0.03] dark:opacity-[0.05]" />
            <WeatherBackground />
            <GlobalMentionShortcut />
            <div className="relative z-10 min-h-screen w-full flex">
                {!isMinimalLayout && <AppSidebar />}
                <div className={cn(
                    "flex flex-col flex-1 h-screen min-w-0",
                    !isMinimalLayout && desktopMarginClass,
                    "transition-[margin-left] duration-200 ease-linear"
                )}>
                    {!isMinimalLayout && <Header />}
                    <main className={cn(
                        "flex flex-col flex-1 min-h-0 items-center overflow-y-auto overflow-x-hidden scroll-smooth",
                        !isMinimalLayout && isWideSurface ? "pb-20 md:pb-8 sm:px-6 sm:py-6 md:px-8" : "py-4 sm:py-6 pb-20 md:pb-8 px-0 sm:px-4"
                    )}>
                        <div className={cn(
                            "w-full flex-1 flex flex-col",
                            isMinimalLayout || !isWideSurface ? "content-shell space-y-4" : "min-h-full max-w-[96rem] mx-auto"
                        )}>
                            {showGuestNotice && !isMinimalLayout && (
                                <Alert className="border-primary/40 bg-primary/5 animate-fade-in-up">
                                    <div className="flex items-start gap-3">
                                        <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                                        <div className="space-y-1">
                                            <AlertTitle>Some features are for members only</AlertTitle>
                                            <AlertDescription className="text-sm">
                                                Save spots, share recommendations, and coordinate group plans by{' '}
                                                <Link href="/signin" className="font-semibold underline underline-offset-4">
                                                    creating a free account
                                                </Link>.
                                            </AlertDescription>
                                        </div>
                                    </div>
                                </Alert>
                            )}
                            {children}
                        </div>
                    </main>
                </div>
                <SpotlightAIFab />
            </div>
        </div>
    );
}

