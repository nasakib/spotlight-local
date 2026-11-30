
'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { collection, limit as limitTo, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { getAllPublicPlans } from '@/services/server/firestore/public-plans';
import { getAllRecommendations } from '@/services/server/firestore/recommendations';
import type { PublicPlan, Recommendation, Post } from '@/lib/types';
import { useFirestore, useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import { getPulseAction, votePostAction, repostPostAction, getLocalPulseAction, getTrendingPostsAction, searchPostsAction } from '@/app/pulse/actions/posts';
import { withClientCache } from '@/lib/client-cache';
import { followAction } from '@/app/pulse/actions/connections';
import { Flame, MapPin, Map, List, Loader2, Search, SearchX, X, LayoutGrid, ShieldCheck, Globe2, CalendarRange } from 'lucide-react';
import { useLocation } from '@/shared/hooks/use-location';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { CreatePost } from './create-post';
import { PostCard, RecommendationCard, PublicPlanCard, PulseCardSkeleton } from './pulse-items';
import { AdCampaignCard } from './ad-campaign-card';
import { ConnectionCarousel } from './connection-carousel';
import { getActiveAdCampaignsAction } from '@/app/actions/commerce';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { Button } from '@/components/ui/button';
import type { AdCampaign } from '@/services/server/commerce/ads';
import { InteractiveLocalMap } from '@/components/interactive-local-map';
import { useGuestActionGuard } from '@/shared/hooks/use-guest-action-guard';
import { getActiveStoriesAction } from '@/app/pulse/actions/stories';
import { StoriesBar } from './StoriesBar';
import type { Story } from '@/lib/types';
import { PulseFilters, type PulseFilterState } from './pulse-filters';
import { motion, AnimatePresence } from 'framer-motion';
import { preconnect } from 'react-dom';

type PulseItem = 
    | (PublicPlan & { type: 'plan' }) 
    | (Recommendation & { type: 'recommendation' })
    | (Post & { type: 'post' })
    | { type: 'ad_campaign', campaign: AdCampaign };

export function PulsePageContent() {
  preconnect('https://firebasestorage.googleapis.com');

  const { user, loading } = useUser();
  const [pulseItems, setPulseItems] = useState<PulseItem[]>([]);
  // Handle isolated standalone experience for guests
  const isAnonymousInstance = !user || user.isAnonymous;
  const [activeTab, setActiveTab] = useState<'spotlight' | 'following' | 'local' | 'trending' | 'search'>('spotlight');
  const [hasInitializedTab, setHasInitializedTab] = useState(false);

  useEffect(() => {
    if (!loading && !hasInitializedTab) {
      setActiveTab(isAnonymousInstance ? 'local' : 'spotlight');
      setHasInitializedTab(true);
    }
  }, [loading, isAnonymousInstance, hasInitializedTab]);

  useEffect(() => {
    if (!loading && isAnonymousInstance && activeTab !== 'local' && activeTab !== 'search') {
      setActiveTab('local');
    }
  }, [loading, isAnonymousInstance, activeTab]);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [radius, setRadius] = useState<number>(5);
  const { location: sharedLocation, requestPermission } = useLocation();
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);

  useEffect(() => {
    if (sharedLocation) {
      setUserLocation({
        lat: sharedLocation.latitude,
        lng: sharedLocation.longitude,
      });
    }
  }, [sharedLocation]);

  const [showMapUI, setShowMapUI] = useState(true);
  const [stories, setStories] = useState<Story[]>([]);
  const [highlightedMapItemId, setHighlightedMapItemId] = useState<string | null>(null);
  const [filters, setFilters] = useState<PulseFilterState>({
    type: 'all',
    mediaOnly: false,
    timeframe: 'all',
    author: ''
  });

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Post[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const firestore = useFirestore();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const { toast } = useToast();
  const { isGuest, requireMember, guestDialog } = useGuestActionGuard();

  // Pagination & infinite scroll
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pulseRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSeenRealtimeSnapshotRef = useRef(false);
  const hasSeenConnectionSnapshotRef = useRef(false);

  const fetchPulse = useCallback(async (cursor?: string): Promise<PulseItem[]> => {
    let socialPromise: Promise<{ posts?: Post[], nextCursor?: string | null, error?: string }> = Promise.resolve({ posts: [] });

    if (activeTab === 'following') {
      socialPromise = withClientCache(`pulse_following_${user?.uid}_${cursor || '0'}`, () => getPulseAction(20, user?.uid, cursor));
    } else if (activeTab === 'trending') {
      socialPromise = withClientCache('trending_posts', () => getTrendingPostsAction(20)).then(res => ({ posts: res.posts, nextCursor: null }));
    } else if (activeTab === 'local' && userLocation) {
      socialPromise = withClientCache(`local_pulse_${userLocation.lat}_${userLocation.lng}_${radius}`, () => getLocalPulseAction(userLocation.lat, userLocation.lng, radius, 30)).then(res => ({ posts: res.posts, nextCursor: null }));
    } else if (activeTab === 'spotlight') {
      socialPromise = withClientCache(`pulse_spotlight_${cursor || '0'}`, () => getPulseAction(20, undefined, cursor));
    }

    let supplementaryPromise = Promise.resolve<[PublicPlan[], Recommendation[], { success: boolean, campaigns: AdCampaign[] }]>([[], [], { success: false, campaigns: [] }]);
    
    if (!cursor) {
      supplementaryPromise = Promise.all([
        withClientCache('public_plans', () => getAllPublicPlans()),
        withClientCache('recommendations', () => getAllRecommendations()),
        (activeTab === 'spotlight' || activeTab === 'local') 
          ? withClientCache(`ads_${userLocation?.lat}_${userLocation?.lng}`, () => getActiveAdCampaignsAction(userLocation?.lat, userLocation?.lng)) 
          : Promise.resolve({ success: false, campaigns: [] })
      ]);
    }

    const [socialResult, [plans, recommendations, adRes]] = await Promise.all([socialPromise, supplementaryPromise]);

    // Store cursor for pagination
    setNextCursor(socialResult.nextCursor ?? null);
    if (!socialResult.nextCursor) setHasReachedEnd(true);
    else setHasReachedEnd(false);

    let planItems: PulseItem[] = [];
    let recItems: PulseItem[] = [];
    let adItems: PulseItem[] = [];

    if (!cursor) {
      planItems = activeTab === 'spotlight' ? plans.map(p => ({ ...p, type: 'plan' as const })) : [];
      recItems = activeTab === 'spotlight' ? recommendations.map(r => ({ ...r, type: 'recommendation' as const })) : [];
    
      if ((activeTab === 'spotlight' || activeTab === 'local') && adRes.success) {
        adItems = adRes.campaigns.map((c: AdCampaign) => ({ type: 'ad_campaign', campaign: c }));
      }
    }

    const postItems = (socialResult.posts || []).map(p => ({ ...p, type: 'post' as const }));
    const combinedPulse = [...planItems, ...recItems, ...postItems, ...adItems];
    
    // Guests/anonymous instances can browse all public posts in the feed.
    // Personalized/isolated settings are guarded at the tab level.

    combinedPulse.sort((a, b) => {
        const dateA = 'createdAt' in a && a.createdAt ? new Date(a.createdAt) : new Date(0);
        const dateB = 'createdAt' in b && b.createdAt ? new Date(b.createdAt) : new Date(0);
        return dateB.getTime() - dateA.getTime();
    });
    
    return combinedPulse;
  }, [activeTab, user, userLocation, radius]);

  const { run: runFetchPulse, isLoading } = useAsyncFlow(fetchPulse, {
    onError: (error) => {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to fetch the tribe pulse.',
        variant: 'destructive',
      });
    },
  });

  const refreshPulseHead = useCallback(async () => {
    try {
        const result = await fetchPulse();
        setPulseItems(prev => {
          const newItems = [...result];
          const existingIds = new Set(newItems.map(item => 'id' in item ? item.id : 'campaign' in item ? item.campaign.id : null));
          for (const oldItem of prev) {
            const oldId = 'id' in oldItem ? oldItem.id : 'campaign' in oldItem ? oldItem.campaign.id : null;
            if (oldId && !existingIds.has(oldId)) {
              newItems.push(oldItem);
            }
          }
          newItems.sort((a, b) => {
            const dateA = 'createdAt' in a && a.createdAt ? new Date(a.createdAt as string | number | Date) : new Date(0);
            const dateB = 'createdAt' in b && b.createdAt ? new Date(b.createdAt as string | number | Date) : new Date(0);
            return dateB.getTime() - dateA.getTime();
          });
          return newItems;
        });
    } catch {
        // silently fail realtime refresh
    }
  }, [fetchPulse]);

  const schedulePulseRefreshRef = useRef<() => void>(() => {});

  const schedulePulseRefresh = useCallback(() => {
    if (pulseRefreshTimerRef.current) {
      clearTimeout(pulseRefreshTimerRef.current);
    }

    pulseRefreshTimerRef.current = setTimeout(() => {
      void refreshPulseHead();
    }, 250);
  }, [refreshPulseHead]);

  useEffect(() => {
    schedulePulseRefreshRef.current = schedulePulseRefresh;
  }, [schedulePulseRefresh]);

  /** Load more posts for infinite scroll */
  const loadMore = useCallback(async () => {
    if (isLoadingMore || !nextCursor || hasReachedEnd) return;
    setIsLoadingMore(true);
    try {
      const moreItems = await fetchPulse(nextCursor);
      setPulseItems(prev => [...prev, ...moreItems]);
    } catch {
      // silently fail
    } finally {
      setIsLoadingMore(false);
    }
  }, [fetchPulse, nextCursor, isLoadingMore, hasReachedEnd]);

  // Load initial pulse
  useEffect(() => {
    let isMounted = true;

    const loadPulse = async () => {
      const result = await runFetchPulse();
      if (result && isMounted) {
        setPulseItems(result);
      }
    };
    loadPulse();
    
    // Also load stories
    withClientCache('active_stories', () => getActiveStoriesAction()).then(res => {
      if (res.success && isMounted) {
        setStories(res.stories);
      }
    });

    return () => {
        isMounted = false;
    };
  }, [runFetchPulse]);

  const reloadStories = useCallback(async () => {
    const res = await withClientCache('active_stories', () => getActiveStoriesAction());
    if (res.success) setStories(res.stories);
  }, []);

  // Reset pagination when tab changes
  useEffect(() => {
    setNextCursor(null);
    setHasReachedEnd(false);
    hasSeenRealtimeSnapshotRef.current = false;
    hasSeenConnectionSnapshotRef.current = false;
  }, [activeTab]);

  useEffect(() => {
    // Wait for auth to settle: subscribing before the user resolves tears down and
    // re-creates every listener a second later, which has been observed to trip a
    // Firestore watch-stream assertion (ca9/b815).
    if (loading || !firestore || activeTab === 'search') {
      return;
    }

    const hasSeenMap: Record<string, boolean> = {};

    const listen = (name: string, q: ReturnType<typeof query>) => {
      return onSnapshot(
        q,
        (snapshot) => {
          if (!hasSeenMap[name]) {
            hasSeenMap[name] = true;
            return;
          }
          if (snapshot.docChanges().length > 0) {
            schedulePulseRefreshRef.current();
          }
        },
        (error) => {
          // Surface listener failures (permission denied, network) instead of
          // silently leaving the pulse stale. We deliberately do not toast here
          // to avoid spamming the user on transient drops.
          console.warn(`[pulse] onSnapshot "${name}" failed:`, error?.message ?? error);
        }
      );
    };

    const unsubs: (() => void)[] = [];

    // Social posts
    unsubs.push(
      listen('posts', query(collection(firestore, 'social_posts'), orderBy('createdAt', 'desc'), limitTo(20)))
    );

    // Public plans (shown in Spotlight pulse & map)
    unsubs.push(
      listen('plans', query(collection(firestore, 'publicPlans'), orderBy('createdAt', 'desc'), limitTo(20)))
    );

    // Recommendations (shown in Spotlight pulse & map)
    unsubs.push(
      listen('recs', query(collection(firestore, 'recommendations'), orderBy('createdAt', 'desc'), limitTo(20)))
    );

    // Tribe events (used by Pulse Radar & map)
    unsubs.push(
      listen('events', query(collection(firestore, 'events'), orderBy('date', 'asc'), limitTo(30)))
    );

    // Connections (following tab only)
    if (activeTab === 'following' && user && !user.isAnonymous) {
      unsubs.push(
        listen('connections', query(collection(firestore, 'connections'), where('followerId', '==', user.uid)))
      );
    }

    return () => {
      unsubs.forEach(fn => fn());
      if (pulseRefreshTimerRef.current) {
        clearTimeout(pulseRefreshTimerRef.current);
        pulseRefreshTimerRef.current = null;
      }
    };
  }, [activeTab, firestore, loading, user]);

  // Intersection Observer for infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        loadMore();
      }
    }, { threshold: 0.1 });

    const sentinel = sentinelRef.current;
    if (sentinel) {
      observer.observe(sentinel);
    }

    return () => {
      if (sentinel) observer.unobserve(sentinel);
      observer.disconnect();
    };
  }, [loadMore]);

  // Debounce search query (400ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Execute vector search when debounced query changes
  useEffect(() => {
    if (activeTab !== 'search') return;
    if (debouncedQuery.trim().length < 2) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }

    let cancelled = false;
    const runSearch = async () => {
      setIsSearching(true);
      try {
        const result = await searchPostsAction(
          debouncedQuery,
          20,
          userLocation
            ? {
                latitude: userLocation.lat,
                longitude: userLocation.lng,
                radiusMiles: radius,
              }
            : undefined,
        );
        if (!cancelled && result.posts) {
          setSearchResults(result.posts);
          setHasSearched(true);
        }
      } catch (err) {
        // Don't crash the UI on search failure, but stop swallowing the error.
        if (!cancelled) {
          console.warn('[pulse] vector search failed:', err instanceof Error ? err.message : err);
          setHasSearched(true);
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    };
    runSearch();
    return () => { cancelled = true; };
  }, [debouncedQuery, activeTab, radius, userLocation]);

  /** Resolves the Firestore document ID for a pulse from its numeric pulse ID. */
  const getFirestoreIdForPost = useCallback((postId: number): string => {
    const pulseItem = pulseItems.find(i => i.type === 'post' && i.id === postId);
    return pulseItem && 'firestoreId' in pulseItem ? pulseItem.firestoreId ?? String(postId) : String(postId);
  }, [pulseItems]);

  const handleVotePost = async (postId: number, voteType: 'up' | 'down') => {
      if (!requireMember({
        title: 'Create an account to vote',
        description: 'Guests can browse the tribe pulse, but upvotes and downvotes are tied to member profiles.',
      })) {
        return;
      }

      if (!user || user.isAnonymous) return;

      const firestoreId = getFirestoreIdForPost(postId);

      try {
          // Optimistic UI
          setPulseItems(prev => prev.map(item => {
              if (item.type === 'post' && item.id === postId) {
                  const currentVote = item.userVote;
                  let newUpvotes = item.upvoteCount || 0;
                  let newDownvotes = item.downvoteCount || 0;
                  
                  if (currentVote === voteType) {
                      // Toggle off
                      if (voteType === 'up') newUpvotes--;
                      else newDownvotes--;
                      return { ...item, upvoteCount: newUpvotes, downvoteCount: newDownvotes, userVote: 'none' };
                  } else {
                      // Switch or new
                      if (currentVote === 'up') newUpvotes--;
                      if (currentVote === 'down') newDownvotes--;
                      
                      if (voteType === 'up') newUpvotes++;
                      else newDownvotes++;
                      
                      return { ...item, upvoteCount: newUpvotes, downvoteCount: newDownvotes, userVote: voteType };
                  }
              }
              return item;
          }));

          const idToken = await user.getIdToken();
          const result = await votePostAction(idToken, firestoreId, user.uid, voteType);
          if (result.error) throw new Error(result.error);
      } catch {
          toast({ title: 'Error', description: 'Failed to vote on post', variant: 'destructive' });
      }
  };

  const handleRepostPost = async (postId: number) => {
      if (!requireMember({
        title: 'Create an account to repost',
        description: 'Guests can explore the pulse, but reposting local updates requires a full account.',
      })) {
        return;
      }

      if (!user || user.isAnonymous) return;

      const firestoreId = getFirestoreIdForPost(postId);

      try {
          const idToken = await user.getIdToken();
          const result = await repostPostAction(idToken, firestoreId, user.uid, 'USER');
          if (result.error) throw new Error(result.error);
          
          setPulseItems(prev => prev.map(item => {
              if (item.type === 'post' && item.id === postId) {
                  return { ...item, repostCount: item.repostCount + 1, isReposted: true };
              }
              return item;
          }));
          toast({ title: 'Reposted!' });
      } catch {
          toast({ title: 'Error', description: 'Failed to repost', variant: 'destructive' });
      }
  };

  const handleFollowUser = async (followingId: string, followingType: 'USER' | 'BUSINESS') => {
      if (!requireMember({
        title: 'Create an account to follow',
        description: 'Guests can read public posts, but following people and businesses is a member feature.',
      })) {
        return;
      }

      if (!activeActor || !user || user.isAnonymous) return;
      
      try {
          const idToken = await user!.getIdToken();
          const result = await followAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS', followingId, followingType);
          if (result.error) throw new Error(result.error);

          toast({
            title: 'Following!',
            description: 'Manual connections are free.',
          });
      } catch {
          toast({ title: 'Error', description: 'Failed to follow', variant: 'destructive' });
      }
  };

  // --- Filtering Pipeline ---
  const filteredPulseItems = useMemo(() => {
    return pulseItems.filter(item => {
      // 1. Filter by Post Type
      if (filters.type !== 'all' && item.type !== filters.type) return false;

      // 2. Filter by Media
      if (filters.mediaOnly) {
        if (item.type === 'post') {
          if (!item.mediaUrls || item.mediaUrls.length === 0) return false;
        } else if (item.type === 'plan') {
          return false; // Plans don't have media directly in this schema
        } else if (item.type === 'recommendation') {
          if ((!item.photos || item.photos.length === 0) && (!item.videos || item.videos.length === 0)) return false;
        } else {
          return false;
        }
      }

      // 3. Filter by Timeframe
      if (filters.timeframe !== 'all') {
        const itemDate = 'createdAt' in item && item.createdAt 
          ? new Date(item.createdAt as string | number | Date) 
          : null;
        
        if (itemDate) {
          const now = Date.now();
          const msInDay = 24 * 60 * 60 * 1000;
          if (filters.timeframe === 'today' && now - itemDate.getTime() > msInDay) return false;
          if (filters.timeframe === 'week' && now - itemDate.getTime() > msInDay * 7) return false;
        }
      }

      // 4. Filter by Author
      if (filters.author.trim() !== '') {
        const query = filters.author.toLowerCase().replace('@', '');
        let authorStr = '';
        if (item.type === 'post') authorStr = (item.authorName || '').toLowerCase();
        else if (item.type === 'plan') authorStr = (item.proposer?.userName || '').toLowerCase();
        else if (item.type === 'recommendation') authorStr = (item.userName || '').toLowerCase();
        
        if (!authorStr.includes(query)) return false;
      }

      return true;
    });
  }, [pulseItems, filters]);

  if (loading) {
    return (
      <div className="flex w-full items-center justify-center min-h-[400px] py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full max-w-5xl lg:max-w-7xl mx-auto min-h-screen sm:min-h-[calc(100vh-2rem)] my-2 sm:my-4 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-x-hidden shadow-sm">
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur-md border-b border-border/40 rounded-t-2xl sm:rounded-t-3xl">
        <div className="flex px-4 sm:px-5 py-4 items-center justify-between">
            <h1 className="text-xl font-black tracking-tight text-primary flex items-center gap-2.5">
            <Flame className="h-6 w-6 stroke-[2.5]" /> 
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">Pulse</span>
            </h1>
            <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">Live Pulse</span>
            </div>
        </div>
        <div className="flex w-full px-2 pb-1 gap-1">
            {!isAnonymousInstance && (
                <button 
                    className={`flex-1 py-2.5 text-[13px] font-bold text-center transition-all relative rounded-xl ${activeTab === 'spotlight' ? 'text-primary bg-primary/10' : 'text-muted-foreground/60 hover:text-foreground hover:bg-muted'}`}
                    onClick={() => setActiveTab('spotlight')}
                >
                    Spotlight
                </button>
            )}
            <button 
                className={`flex-1 py-2.5 text-[13px] font-bold text-center transition-all relative rounded-xl ${activeTab === 'local' ? 'text-primary bg-primary/10' : 'text-muted-foreground/60 hover:text-foreground hover:bg-muted'}`}
                onClick={() => {
                    setActiveTab('local');
                }}
            >
                Local
            </button>
            {!isAnonymousInstance && (
                <>
                    <button 
                        className={`flex-1 py-2.5 text-[13px] font-bold text-center transition-all relative rounded-xl ${activeTab === 'following' ? 'text-primary bg-primary/10' : 'text-muted-foreground/60 hover:text-foreground hover:bg-muted'}`}
                        onClick={() => setActiveTab('following')}
                    >
                        Following
                    </button>
                    <button 
                        className={`flex-1 py-2.5 text-[13px] font-bold text-center transition-all relative rounded-xl ${activeTab === 'trending' ? 'text-primary bg-primary/10' : 'text-muted-foreground/60 hover:text-foreground hover:bg-muted'}`}
                        onClick={() => setActiveTab('trending')}
                    >
                        Trending
                    </button>
                </>
            )}
            <button 
                className={`flex-1 py-2.5 text-[13px] font-bold text-center transition-all relative rounded-xl flex items-center justify-center gap-1 ${activeTab === 'search' ? 'text-primary bg-primary/10' : 'text-muted-foreground/60 hover:text-foreground hover:bg-muted'}`}
                onClick={() => setActiveTab('search')}
            >
                <Search className="h-3.5 w-3.5" />
                Search
            </button>
        </div>
        
        {activeTab === 'local' && userLocation && (
            <div className="px-5 py-3 bg-muted border-b border-border/40 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Radius: {radius} miles</span>
                    <input 
                        type="range" 
                        min="1" max="50" 
                        value={radius} 
                        onChange={e => setRadius(parseInt(e.target.value))} 
                        className="w-1/2"
                    />
                </div>
                <div className="flex w-full bg-background/50 rounded-xl p-1 border border-border/40 mt-1">
                    <button
                        className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${viewMode === 'list' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
                        onClick={() => setViewMode('list')}
                    >
                        <List className="w-4 h-4" /> List View
                    </button>
                    <button
                        className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${viewMode === 'map' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
                        onClick={() => {
                            setViewMode('map');
                            setShowMapUI(false);
                        }}
                    >
                        <Map className="w-4 h-4" /> Map View
                    </button>
                </div>
            </div>
        )}
        {activeTab === 'local' && !userLocation && (
            <div className="px-5 py-4 bg-muted border-b border-border/40 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4 animate-pulse text-primary" />
                    <span className="font-medium">Enable location to see nearby posts</span>
                </div>
                <p className="text-xs text-muted-foreground/60">Posts with location tags from people near you will appear here.</p>
                <Button
                    variant="outline"
                    size="sm"
                    className="text-xs font-bold border-primary/20 text-primary hover:bg-primary/5"
                    onClick={() => {
                        requestPermission();
                    }}
                >
                    <MapPin className="h-3 w-3 mr-1" />
                    Allow Location
                </Button>
            </div>
        )}
        {/* Vector Search Bar */}
        {activeTab === 'search' && (
            <div className="px-4 py-3 bg-muted border-b border-border/40">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        id="pulse-search-input"
                        placeholder="Search posts semantically..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-9 h-11 rounded-xl bg-background border-border/40 text-sm font-medium"
                        autoFocus
                    />
                    {searchQuery && (
                        <button
                            onClick={() => { setSearchQuery(''); setSearchResults([]); setHasSearched(false); }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                <p className="text-[11px] text-muted-foreground/60 mt-1.5 px-1">
                    Powered by semantic AI — try natural language like &quot;things to do tonight&quot;
                </p>
            </div>
        )}
      </header>

      <div className="flex flex-col gap-4 p-4 md:p-6 bg-muted items-center justify-center w-full">
        {activeTab === 'spotlight' && (
          <div className="w-full">
            <StoriesBar
              stories={stories}
              pulseItems={pulseItems}
              highlightedMapItemId={highlightedMapItemId}
              onStoryCreated={reloadStories}
              onMapItemSelect={(item) => {
                if ('id' in item && item.id) {
                  setHighlightedMapItemId(item.id);
                }
              }}
            />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Link href="/directory" className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background px-3.5 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                <LayoutGrid className="h-3.5 w-3.5" /> Directory
              </Link>
              <Link href="/verification" className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background px-3.5 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                <ShieldCheck className="h-3.5 w-3.5" /> Verification
              </Link>
              <Link href="/tribes" className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background px-3.5 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                <Globe2 className="h-3.5 w-3.5" /> Tribes
              </Link>
              <Link href="/calendar" className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background px-3.5 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                <CalendarRange className="h-3.5 w-3.5" /> Calendar
              </Link>
            </div>
          </div>
        )}

        {activeTab !== 'search' && (viewMode !== 'map' || showMapUI) && (
            <div className="w-full bg-card rounded-3xl border border-border/40 p-4 shadow-sm animate-in fade-in slide-in-from-top-4">
                <CreatePost onPostCreated={() => { void refreshPulseHead(); }} />
            </div>
        )}

        {/* Global Filters */}
        {activeTab !== 'search' && (viewMode !== 'map' || showMapUI) && (
            <div className="w-full -my-2 z-10 animate-in fade-in slide-in-from-top-2">
              <PulseFilters filters={filters} onChange={setFilters} />
            </div>
        )}

        {activeTab === 'spotlight' && !isGuest && activeActor?.type === 'USER' && (
          <ConnectionCarousel className="w-full" />
        )}

        {/* Search results rendering */}
        {activeTab === 'search' && (
          <>
            {isSearching && (
              <div className="w-full columns-1 md:columns-2 lg:columns-3 gap-6">
                <div className="break-inside-avoid mb-6"><PulseCardSkeleton /></div>
                <div className="break-inside-avoid mb-6"><PulseCardSkeleton /></div>
                <div className="break-inside-avoid mb-6"><PulseCardSkeleton /></div>
              </div>
            )}

            {!isSearching && hasSearched && searchResults.length === 0 && (
              <div className="w-full text-center py-20 px-6 bg-card rounded-3xl shadow-sm border border-border/40">
                <div className="bg-primary/5 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <SearchX className="h-8 w-8 text-primary/40" />
                </div>
                <h2 className="text-lg font-bold tracking-tight">No results for &quot;{debouncedQuery}&quot;</h2>
                <p className="mt-2 text-muted-foreground text-sm max-w-xs mx-auto">
                  Try different keywords or check your spelling.
                </p>
              </div>
            )}

            {!isSearching && !hasSearched && (
              <div className="w-full text-center py-20 px-6 bg-card rounded-3xl shadow-sm border border-border/40">
                <div className="bg-primary/5 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Search className="h-8 w-8 text-primary/40" />
                </div>
                <h2 className="text-lg font-bold tracking-tight">Semantic Search</h2>
                <p className="mt-2 text-muted-foreground text-sm max-w-xs mx-auto">
                  Type at least 2 characters to search posts by meaning, not just keywords.
                </p>
              </div>
            )}

            {!isSearching && searchResults.length > 0 && (
              <>
                <div className="w-full flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="w-full columns-1 md:columns-2 lg:columns-3 gap-6">
                  {searchResults.map((post) => (
                    <div key={`search-${post.id}`} className="break-inside-avoid mb-6 inline-block w-full">
                      <PostCard
                        post={post}
                        onVote={(type: 'up' | 'down') => handleVotePost(post.id, type)}
                        onRepost={() => handleRepostPost(post.id)}
                        onFollow={() => handleFollowUser(post.authorId, post.authorType as 'USER' | 'BUSINESS')}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {isLoading ? (
          <div className="w-full columns-1 md:columns-2 lg:columns-3 gap-6">
            <div className="break-inside-avoid mb-6 inline-block w-full"><PulseCardSkeleton /></div>
            <div className="break-inside-avoid mb-6 inline-block w-full"><PulseCardSkeleton /></div>
            <div className="break-inside-avoid mb-6 inline-block w-full"><PulseCardSkeleton /></div>
            <div className="break-inside-avoid mb-6 inline-block w-full"><PulseCardSkeleton /></div>
          </div>
        ) : pulseItems.length === 0 ? (
          <div className="w-full text-center py-24 px-6 bg-card rounded-3xl shadow-sm border border-border/40">
            <div className="bg-muted w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border border-dashed border-border/60">
                <Flame className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <h2 className="text-xl font-bold tracking-tight">The Pulse is Quiet...</h2>
            <p className="mt-2 text-muted-foreground text-sm max-w-xs mx-auto">
              Be the first to share a recommendation or propose a plan to wake up the neighborhood!
            </p>
            <Button variant="outline" size="sm" className="mt-6 rounded-full font-bold px-6 border-primary/20 text-primary hover:bg-primary/5" onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}>
                Create Your First Post
            </Button>
          </div>
        ) : activeTab === 'local' && viewMode === 'map' && userLocation ? (
            <div className="w-full relative">
                <div className="absolute top-4 right-4 z-20">
                    <Button 
                        variant="secondary" 
                        size="sm" 
                        className="rounded-full shadow-md bg-background/80 backdrop-blur-md border border-border/50"
                        onClick={() => setShowMapUI(!showMapUI)}
                    >
                        {showMapUI ? 'Hide UI' : 'Show UI'}
                    </Button>
                </div>
                <InteractiveLocalMap items={pulseItems} userLocation={userLocation} highlightedItemId={highlightedMapItemId} />
            </div>
        ) : (
          <motion.div layout className="w-full columns-1 md:columns-2 lg:columns-3 gap-6">
            <AnimatePresence mode="popLayout">
              {filteredPulseItems.map((item: PulseItem, index: number) => {
                  const itemId = 'id' in item ? item.id : 'campaign' in item ? item.campaign.id : `item-${index}`;
                  let content;
                  if (item.type === 'plan') {
                      content = <PublicPlanCard key={`plan-${item.id}`} plan={item} />;
                  } else if (item.type === 'recommendation') {
                      content = <RecommendationCard key={`rec-${item.id}`} recommendation={item} />;
                  } else if (item.type === 'ad_campaign') {
                      content = <AdCampaignCard key={`ad-${item.campaign.id}`} campaign={item.campaign} />;
                  } else {
                      content = (
                          <PostCard
                              key={`post-${item.id}`}
                              post={item}
                              onVote={(type: 'up' | 'down') => handleVotePost(item.id, type)}
                              onRepost={() => handleRepostPost(item.id)}
                              onFollow={() => handleFollowUser(item.authorId, item.authorType as 'USER' | 'BUSINESS')}
                          />
                      );
                  }
                  
                  return (
                    <motion.div
                        key={itemId}
                        layout
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="break-inside-avoid mb-6 inline-block w-full"
                    >
                        {content}
                    </motion.div>
                  );
              })}
            </AnimatePresence>
          </motion.div>
        )}

        {/* Infinite scroll sentinel */}
        {!isLoading && pulseItems.length > 0 && (
          <div ref={sentinelRef} className="w-full flex justify-center py-6">
            {isLoadingMore ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading more...
              </div>
            ) : hasReachedEnd ? (
              <p className="text-xs text-muted-foreground/50">You&apos;ve reached the end</p>
            ) : null}
          </div>
        )}
      </div>
      {guestDialog}
    </div>
  );
}


