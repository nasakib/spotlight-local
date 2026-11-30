'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import type { UserProfile } from '@/lib/types';
import { User as UserIcon, Activity, Target, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { generateUserProfile } from './actions';
import { useToast } from '@/shared/hooks/use-toast';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import { Badge, type TierLevel } from '@/features/subscriptions/Badge';
import { SubscriptionPlans } from '@/features/subscriptions/SubscriptionPlans';

async function fetchProfile(userId: string): Promise<UserProfile | null> {
  const { profile, error } = await generateUserProfile(userId);
  if (error) {
    throw new Error(error);
  }
  return profile || null;
}

/**
 * Renders the user's AI-generated profile page.
 * This component fetches and displays a user profile generated based on their saved spots.
 * It handles user authentication, data fetching, loading, and error states.
 *
 * Extracted into a separate file for lazy loading via next/dynamic in page.tsx.
 */
export default function ProfilePageContent() {
  const { user, loading: isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/profile');
    }
  }, [user, isUserLoading, router]);

  const { run: runFetchProfile, isLoading } = useAsyncFlow(fetchProfile, {
    onError: (error) => {
      console.error('Failed to generate user profile:', error);
      toast({
        title: 'Error Loading Profile',
        description: error instanceof Error ? error.message : 'An unknown error occurred.',
        variant: 'destructive',
      });
      setProfile({
        summary: 'Could not load profile at this time due to an error.',
        interests: [],
        demographic: 'Unknown',
      });
    },
  });

  useEffect(() => {
    if (user) {
      const loadProfile = async () => {
        const result = await runFetchProfile(user.uid);
        setProfile(result);
      };
      loadProfile();
    }
  }, [user, runFetchProfile]);

  if (!user) {
    return null;
  }

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm relative pl-12 sm:pl-0">
      <div className="relative z-10 w-full max-w-[50rem] mx-auto px-4 py-8 sm:px-6 lg:px-8 sm:py-16">
        <header className="mx-auto mb-12 max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="inline-flex items-center gap-2 px-3 py-1 mb-6 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-sm font-medium"
          >
            <Sparkles className="w-4 h-4 text-purple-500" />
            AI Intelligence
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
            className="text-4xl md:text-6xl font-extrabold tracking-tight text-slate-900"
          >
            Your AI-Generated Profile
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-4 text-lg md:text-xl text-slate-600 font-medium"
          >
            Synthesized from your interactions and saved spots to personalize your local experience.
          </motion.p>
        </header>

        {isLoading ? (
          <ProfileSkeleton />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="relative overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-sm"
          >
            <div className="p-8 md:p-10 border-b border-slate-100">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center text-purple-700">
                  <UserIcon className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    Advertiser Profile
                  </h2>
                  <p className="text-sm font-medium text-slate-500">
                    {user?.displayName || 'User'}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Badge tier={((user as unknown) as { tier?: TierLevel })?.tier || 'free'} />
                  </div>
                </div>
              </div>
              {profile?.summary && (
                <p className="text-base text-slate-700 leading-relaxed select-text mt-4">
                  {profile.summary}
                </p>
              )}
            </div>

            <div className="p-8 md:p-10 space-y-10 bg-slate-50/50">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2 mb-4 text-slate-800">
                  <Activity className="h-5 w-5 text-emerald-500" />
                  Key Interests
                </h3>
                <div className="flex flex-wrap gap-2 select-text">
                  {profile?.interests && profile.interests.length > 0 ? profile.interests.map((interest, i) => {
                    const colors = [
                      'bg-pink-100 text-pink-800 border-pink-200',
                      'bg-purple-100 text-purple-800 border-purple-200',
                      'bg-blue-100 text-blue-800 border-blue-200',
                      'bg-emerald-100 text-emerald-800 border-emerald-200',
                      'bg-orange-100 text-orange-800 border-orange-200'
                    ];
                    const color = colors[i % colors.length];
                    return (
                      <span
                        key={interest}
                        className={`px-4 py-1.5 rounded-full text-sm font-bold border ${color}`}
                      >
                        {interest}
                      </span>
                    );
                  }) : <p className="text-sm text-slate-500 italic">No interests identified yet. Start saving spots!</p>}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold flex items-center gap-2 mb-4 text-slate-800">
                  <Target className="h-5 w-5 text-blue-500" />
                  Suggested Demographic
                </h3>
                <div className="inline-flex px-5 py-3 rounded-2xl bg-blue-50 border border-blue-100 shadow-sm">
                  <p className="text-base font-bold text-blue-900 select-text tracking-wide">
                    {profile?.demographic || 'Not available'}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Subscription Plans Section */}
        <div className="mt-12">
          <SubscriptionPlans currentTier={((user as unknown) as { tier?: TierLevel })?.tier || 'free'} />
        </div>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-sm">
      <div className="p-8 md:p-10 border-b border-slate-100">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-12 h-12 rounded-full animate-pulse bg-slate-200" />
          <div className="space-y-2">
            <div className="h-6 w-48 rounded-md animate-pulse bg-slate-200" />
            <div className="h-4 w-24 rounded-md animate-pulse bg-slate-100" />
          </div>
        </div>
        <div className="space-y-2 mt-6">
          <div className="h-4 w-full rounded-md animate-pulse bg-slate-100" />
          <div className="h-4 w-5/6 rounded-md animate-pulse bg-slate-100" />
          <div className="h-4 w-4/6 rounded-md animate-pulse bg-slate-100" />
        </div>
      </div>
      <div className="p-8 md:p-10 space-y-10 bg-slate-50/50">
        <div>
          <div className="h-6 w-32 rounded-md animate-pulse bg-slate-200 mb-4" />
          <div className="flex flex-wrap gap-2">
            <div className="h-8 w-24 rounded-full animate-pulse bg-slate-200" />
            <div className="h-8 w-32 rounded-full animate-pulse bg-slate-200" />
            <div className="h-8 w-20 rounded-full animate-pulse bg-slate-200" />
          </div>
        </div>
        <div>
          <div className="h-6 w-48 rounded-md animate-pulse bg-slate-200 mb-4" />
          <div className="h-12 w-64 rounded-2xl animate-pulse bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

