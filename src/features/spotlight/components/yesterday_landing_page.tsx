
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '../../../components/ui/button';
import { LogOut, Sparkles, UserPlus } from 'lucide-react';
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

  const handleSignOut = async () => {
    if (!auth || isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut(auth);
      toast({
        title: 'Signed Out',
        description: 'You have been successfully signed out.',
      });
      // After sign-out, the provider will now simply reflect a null user
      // until a new sign-in action is taken.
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
      return; // Do nothing if auth isn't ready
    }

    setIsStartingSession(true);
    try {
      // If there's already a user (anonymous or real), just navigate.
      if (!user) {
        // If there's no user, sign in anonymously and wait for it to complete.
        await signInAnonymously(auth);
        toast({
          title: 'Welcome!',
          description: "You're now in a guest session.",
        });
      }
      // After sign-in (or if already signed in), navigate to the search page.
      router.push('/search');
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
    <div className="flex flex-col h-screen justify-center">
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4">
        <div className="space-y-4">
          <div className="inline-block rounded-lg bg-secondary text-secondary-foreground px-3 py-1 text-sm shadow-sm">
            AI-Powered Recommendations
          </div>
          <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl text-primary">
            Spotlight Local
          </h1>
          <div
            className="bg-secondary text-secondary-foreground p-4 rounded-lg shadow-md cursor-pointer"
            onClick={() => router.push('/search')}
          >
            <p className="mx-auto max-w-[700px] md:text-xl">
              Stop endlessly searching. Our AI finds the perfect local spots, from
              hidden gem coffee shops to lively restaurants, just for you.
            </p>
          </div>
        </div>
        <div className="mt-8 flex flex-col sm:flex-row gap-4">
           <Button onClick={handleGetStarted} size="lg" disabled={loading || isStartingSession}>
              {isStartingSession ? (
                <Icons.spinner className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-5 w-5" />
              )}
              {isStartingSession
                ? 'Preparing...'
                : user && !user.isAnonymous
                  ? 'Go to Search'
                  : 'Get Started'}
            </Button>
          {loading || !auth ? (
             <Button variant="outline" size="lg" disabled>
                <Icons.spinner />
             </Button>
          ) : user && !user.isAnonymous ? (
            <Button onClick={handleSignOut} variant="outline" size="lg" disabled={isSigningOut}>
              {isSigningOut ? (
                <Icons.spinner className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <LogOut className="mr-2 h-5 w-5" />
              )}
              Sign Out
            </Button>
          ) : (
            <>
              <Button onClick={() => router.push('/signup')} variant="secondary" size="lg">
                <UserPlus className="mr-2 h-5 w-5" />
                Sign Up
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/signin">Sign In</Link>
              </Button>
            </>
          )}
        </div>
      </main>
      <footer className="flex flex-col sm:flex-row items-center justify-between py-6 w-full shrink-0 px-4 md:px-6 border-t bg-background">
        <p className="text-sm text-muted-foreground">Made with ❤️  by Naji and AI</p>
        <nav className="flex items-center gap-4 sm:gap-6 mt-4 sm:mt-0">
          <Link
            href="/privacy"
            className="text-sm text-muted-foreground hover:underline underline-offset-4"
          >
            Privacy Policy
          </Link>
          <Link
            href="/for-businesses"
            className="text-sm text-muted-foreground hover:underline underline-offset-4"
          >
            For Businesses
          </Link>
          <a
              href="https://cash.app/$nsakis"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Tip Creator
            </a>
        </nav>
      </footer>
    </div>
  );
}

