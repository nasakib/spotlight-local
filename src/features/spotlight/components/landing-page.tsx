'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '../../../components/ui/button';
import { LogOut, Sparkles, UserPlus, MapPin, Users } from 'lucide-react';
import { Icons } from '../../../components/icons';
import { useUser, useAuth } from '../../../shared/providers/firebase/provider';
import { signOut, signInAnonymously } from 'firebase/auth';
import { useToast } from '../../../shared/hooks/use-toast';
import { useRouter } from 'next/navigation';

export default function LandingPageContent() {
  const { user, loading } = useUser();
  const auth = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Prefetch essential components/routes for authenticated users performantly
  useEffect(() => {
    if (user && !loading) {
      const prefetchRoutes = () => {
        const essentialRoutes = [
          '/search',
          '/locality',
          '/planner',
          '/profile',
          '/messages',
          '/saved',
          '/settings'
        ];
        essentialRoutes.forEach(route => {
          router.prefetch(route);
        });
      };

      // Ensure this runs on idle time to not impact initial load performance
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        window.requestIdleCallback(prefetchRoutes);
      } else {
        setTimeout(prefetchRoutes, 1500);
      }
    }
  }, [user, loading, router]);

  const textColorClass = 'text-white';

  const handleSignOut = async () => {
    if (!auth || isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut(auth);
      toast({
        title: 'Signed Out',
        description: 'You have been successfully signed out.',
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to sign out. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleGetStarted = async () => {
    if (loading || !auth || isStartingSession) {
      return;
    }

    setIsStartingSession(true);
    try {
      if (!user) {
        await signInAnonymously(auth);
        toast({
          title: 'Welcome!',
          description: "You're now in a guest session.",
        });
      }
      router.push('/search?openSidebar=1');
    } catch {
      toast({
        title: 'Authentication Error',
        description: 'Could not start a guest session. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsStartingSession(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen justify-center relative overflow-hidden">
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 md:py-12 z-10 w-full max-w-5xl mx-auto">
        <div className="w-full bg-gradient-to-br from-purple-900/30 to-indigo-900/30 backdrop-blur-xl border border-purple-300/20 shadow-2xl shadow-purple-900/30 rounded-[2.5rem] p-6 sm:p-8 md:p-12 flex flex-col items-center relative overflow-hidden">
          {/* Subtle inner glow for the card */}
          <div className="absolute inset-0 bg-background/20 rounded-[2.5rem] pointer-events-none -z-10" />
          
          <div className="space-y-5 max-w-3xl animate-fade-in-down flex flex-col items-center">
          {/* Spotlight Local Icon */}
          <div className="flex items-center justify-center">
            <svg width="72" height="72" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-2xl">
              <rect width="512" height="512" rx="90" fill="hsl(270, 95%, 60%)"/>
              <path d="M256 64C167.6 64 96 135.6 96 224C96 312.1 240.7 448 256 448C271.3 448 416 312.1 416 224C416 135.6 344.4 64 256 64Z" fill="white"/>
              <circle cx="256" cy="224" r="56" fill="hsl(270, 95%, 60%)"/>
              <path d="M256 144L267.55 175.55L300 184L267.55 192.45L256 224L244.45 192.45L212 184L244.45 175.55L256 144Z" fill="white"/>
            </svg>
          </div>
          <div className="inline-block rounded-lg bg-gradient-to-r from-purple-900/40 to-indigo-900/40 backdrop-blur-md text-white px-3 py-1 text-sm shadow-sm border border-purple-300/20">
            AI-Powered Recommendations
          </div>
          <h1 className={`text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl text-foreground dark:text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]`}>
            Spotlight Local
          </h1>
          <div
            className="bg-gradient-to-br from-purple-900/40 to-indigo-900/40 backdrop-blur-md text-white p-6 rounded-xl shadow-xl shadow-purple-900/20 cursor-pointer border border-purple-300/20 hover:from-purple-800/50 hover:to-indigo-800/50 transition-all"
            onClick={() => router.push('/search')}
          >
            <p className={`mx-auto max-w-[700px] md:text-xl font-medium ${textColorClass}`}>
              Stop endlessly searching. Our AI finds the perfect local spots, from
              hidden gem coffee shops to lively restaurants, just for you.
            </p>
          </div>
        </div>
        
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto w-full px-4 animate-fade-in-up items-stretch">
          <Link href="/search" className="bg-gradient-to-br from-purple-900/40 to-indigo-900/40 backdrop-blur-md border border-purple-300/20 rounded-xl p-5 md:p-4 lg:p-6 text-left flex flex-col gap-2 hover:from-purple-800/50 hover:to-indigo-800/50 transition-all shadow-xl shadow-purple-900/20 cursor-pointer h-full justify-between">
            <div className="flex flex-col gap-2">
              <Sparkles className="h-6 w-6 text-purple-300 shrink-0" />
              <h3 className="text-purple-300 font-bold text-base md:text-sm lg:text-base leading-snug">AI Recommendations</h3>
              <p className="text-white/95 text-xs lg:text-sm leading-relaxed">Personalized suggestions tailored to your unique taste and vibe.</p>
            </div>
          </Link>
          <Link href="/locality" className="bg-gradient-to-br from-purple-900/40 to-indigo-900/40 backdrop-blur-md border border-purple-300/20 rounded-xl p-5 md:p-4 lg:p-6 text-left flex flex-col gap-2 hover:from-purple-800/50 hover:to-indigo-800/50 transition-all shadow-xl shadow-purple-900/20 cursor-pointer h-full justify-between">
            <div className="flex flex-col gap-2">
              <MapPin className="h-6 w-6 text-purple-300 shrink-0" />
              <h3 className="text-purple-300 font-bold text-base md:text-sm lg:text-base leading-snug">Local Pulse</h3>
              <p className="text-white/95 text-xs lg:text-sm leading-relaxed">Discover what&apos;s happening around you right now, from concerts to pop-ups.</p>
            </div>
          </Link>
          <Link href="/planner" className="bg-gradient-to-br from-purple-900/40 to-indigo-900/40 backdrop-blur-md border border-purple-300/20 rounded-xl p-5 md:p-4 lg:p-6 text-left flex flex-col gap-2 hover:from-purple-800/50 hover:to-indigo-800/50 transition-all shadow-xl shadow-purple-900/20 cursor-pointer h-full justify-between">
            <div className="flex flex-col gap-2">
              <Users className="h-6 w-6 text-purple-300 shrink-0" />
              <h3 className="text-purple-300 font-bold text-base md:text-sm lg:text-base leading-snug">Planners</h3>
              <p className="text-white/95 text-xs lg:text-sm leading-relaxed">Coordinate outings and build itineraries with friends effortlessly.</p>
            </div>
          </Link>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 animate-fade-in-up">
          <Button
            onClick={handleGetStarted}
            size="lg"
            className="h-14 px-10 text-sm font-black rounded-xl shadow-2xl shadow-primary/20 hover:scale-[1.03] transition-transform flex items-center justify-center gap-2 uppercase tracking-widest"
            disabled={loading || isStartingSession}
          >
            {isStartingSession ? (
              <Icons.spinner className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {isStartingSession
                ? 'Preparing...'
                : user && !user.isAnonymous
                  ? 'Go to Search'
                  : 'Get Started'}
            </span>
          </Button>
          {loading || !auth ? (
            <Button variant="outline" size="lg" className="h-14 w-14 rounded-xl" disabled>
              <Icons.spinner className="h-5 w-5" />
            </Button>
          ) : user && !user.isAnonymous ? (
            <Button
              onClick={handleSignOut}
              variant="outline"
              size="lg"
              className="h-14 px-10 rounded-xl text-sm font-black border-2 hover:bg-white/10 transition-colors flex items-center justify-center gap-2 uppercase tracking-widest"
              disabled={isSigningOut}
            >
              {isSigningOut ? (
                <Icons.spinner className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>Sign Out</span>
            </Button>
          ) : (
            <div className="flex flex-col sm:flex-row gap-6">
              <Button
                onClick={handleGetStarted}
                variant="secondary"
                size="lg"
                className="h-14 px-10 rounded-xl text-sm font-black shadow-xl flex items-center justify-center gap-2 uppercase tracking-widest"
                disabled={loading || isStartingSession}
              >
                {isStartingSession ? (
                  <Icons.spinner className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span>{isStartingSession ? 'Preparing...' : 'Sign Up'}</span>
              </Button>
              <Button
                asChild
                variant="secondary"
                size="lg"
                className="h-14 px-10 rounded-xl text-sm font-black shadow-xl flex items-center justify-center gap-2 uppercase tracking-widest"
              >
                <Link href="/signup">Sign Up / Sign In</Link>
              </Button>
            </div>
          )}
        </div>
        </div>
      </main>
      <footer className="mt-16 mb-8 mx-auto w-[80%] max-w-3xl rounded-full flex items-center justify-between py-3 px-6 md:px-8 border border-purple-300/20 bg-gradient-to-r from-purple-900/40 to-indigo-900/40 backdrop-blur-md z-10 shadow-sm shadow-purple-900/20 shrink-0">
        <p className="text-xs text-white/80 font-medium whitespace-nowrap">Made with ❤️ by Naji</p>
        <nav className="flex items-center gap-4 md:gap-6">
          <Link
            href="/privacy"
            className="text-xs text-white/70 font-medium hover:text-purple-300 transition-colors whitespace-nowrap"
          >
            Privacy
          </Link>
          <Link
            href="/for-businesses"
            className="text-xs text-white/70 font-medium hover:text-purple-300 transition-colors whitespace-nowrap"
          >
            Business
          </Link>
          <a
            href="https://cash.app/$nsakis"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-white/70 hover:text-purple-300 transition-colors whitespace-nowrap"
          >
            Tip ☕
          </a>
        </nav>
      </footer>
    </div>
  );
}

