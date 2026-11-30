'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { useSearchParams } from 'next/navigation';
import { useLocation } from '@/shared/hooks/use-location';
import { Globe2, Sparkles, Search, SlidersHorizontal } from 'lucide-react';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

import {
  getSponsoredTribesAction,
  getUserTribesAction,
  createTribeAction,
  joinTribeAction,
  leaveTribeAction,
  getTribesAction,
  deleteTribeAction,
  requestToJoinTribeAction,
  generateTribeInviteAction,
} from '@/app/tribes/actions';
import { createTribeSponsorshipCheckoutAction } from '@/app/tribes/actions';
import { getTribeThreadAction } from '@/app/messages/actions';
import type { TribeData } from '@/services/server/social';

import { TribeCard } from './tribe-card';
import { CreateTribeDialog } from './create-tribe-dialog';

export function TribesPageClient() {
  const { user } = useUser();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const { location: sharedLocation } = useLocation();
  
  const [sponsoredTribes, setSponsoredTribes] = useState<TribeData[]>([]);
  const [userTribes, setUserTribes] = useState<TribeData[]>([]);
  const [allTribes, setAllTribes] = useState<TribeData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [joiningIds, setJoiningIds] = useState<Set<string>>(new Set());
  const [leavingIds, setLeavingIds] = useState<Set<string>>(new Set());
  const [chatThreadIds, setChatThreadIds] = useState<Map<string, string>>(new Map());
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [membershipFilter, setMembershipFilter] = useState<'all' | 'joined' | 'featured' | 'anonymous' | 'open'>('all');
  const [sortMode, setSortMode] = useState<'activity' | 'members' | 'name'>('activity');

  useEffect(() => {
    if (searchParams.get('success')) {
      toast({ title: 'Success!', description: 'Thank you for sponsoring your tribe!' });
      window.history.replaceState(null, '', '/tribes');
    }
    if (searchParams.get('canceled')) {
      toast({ title: 'Canceled', description: 'Your payment was canceled.', variant: 'destructive' });
      window.history.replaceState(null, '', '/tribes');
    }
  }, [searchParams, toast]);

  // Sequential loading: sponsored first, then user tribes
  const loadTribes = useCallback(async () => {
    setIsLoading(true);
    try {
      const [sponsoredRes, allRes] = await Promise.all([
        getSponsoredTribesAction(),
        getTribesAction(),
      ]);
      
      if (sponsoredRes.tribes) setSponsoredTribes(sponsoredRes.tribes);
      if (allRes.tribes) setAllTribes(allRes.tribes);
      
      if (user) {
        const userRes = await getUserTribesAction(user.uid);
        if (userRes.tribes) setUserTribes(userRes.tribes);
      }
    } catch {
      // silently fail
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTribes();
  }, [loadTribes]);

  const isTribeJoined = useCallback((tribeId: string) => {
    return userTribes.some((tribe) => tribe.id === tribeId);
  }, [userTribes]);

  const applyControls = useCallback((input: TribeData[]) => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = input.filter((tribe) => {
      const searchable = [
        tribe.name,
        tribe.description || '',
        ...(tribe.tags || []),
      ].join(' ').toLowerCase();

      const matchesQuery = !query || searchable.includes(query);
      if (!matchesQuery) return false;

      if (membershipFilter === 'joined') return isTribeJoined(tribe.id);
      if (membershipFilter === 'featured') return !!tribe.isSponsored;
      if (membershipFilter === 'anonymous') return !!tribe.isAnonymous;
      if (membershipFilter === 'open') return !tribe.isAnonymous;
      return true;
    });

    const sorted = [...filtered];

    if (sortMode === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      return sorted;
    }

    if (sortMode === 'members') {
      sorted.sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
      return sorted;
    }

    sorted.sort((a, b) => {
      const sponsoredDelta = Number(!!b.isSponsored) - Number(!!a.isSponsored);
      if (sponsoredDelta !== 0) return sponsoredDelta;
      return (b.memberCount || 0) - (a.memberCount || 0);
    });
    return sorted;
  }, [searchQuery, membershipFilter, sortMode, isTribeJoined]);

  const visibleSponsoredTribes = useMemo(() => applyControls(sponsoredTribes), [sponsoredTribes, applyControls]);
  const visibleUserTribes = useMemo(() => applyControls(userTribes), [userTribes, applyControls]);
  const visibleAllTribes = useMemo(() => applyControls(allTribes), [allTribes, applyControls]);

  const handleCreateTribe = async (name: string, description: string, tags: string[], rules: string, isAnonymous: boolean, allowedRadius?: number, location?: { lat: number; lng: number }): Promise<boolean> => {
    if (!user) return false;
    try {
      const idToken = await user.getIdToken();
      const result = await createTribeAction(idToken, name.trim(), description.trim(), user.uid, true, false, tags, rules, isAnonymous, allowedRadius, location);
      if (result.error) throw new Error(result.error);
      if (result.tribe) {
        await loadTribes();
        toast({ title: 'Tribe created!', description: `"${result.tribe.name}" is ready.` });
      }
      return true;
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to create tribe', variant: 'destructive' });
      return false;
    }
  };

  const handleJoinTribe = async (tribeId: string, isAnonymous: boolean) => {
    if (!user) {
      toast({ title: 'Please sign in to join.', variant: 'destructive' });
      return;
    }
    setJoiningIds((prev) => new Set(prev).add(tribeId));
    try {
      let userLocation: { lat: number; lng: number } | undefined = sharedLocation
        ? { lat: sharedLocation.latitude, lng: sharedLocation.longitude }
        : undefined;

      if (!userLocation) {
        try {
          if ('geolocation' in navigator) {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
            });
            userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          }
        } catch {
          // Location access denied or timed out.
        }
      }

      const idToken = await user.getIdToken();
      const result = await joinTribeAction(idToken, tribeId, user.uid, isAnonymous, userLocation);
      if (result.error) throw new Error(result.error);

      await loadTribes();
      toast({ title: 'Joined!', description: 'You are now a member.' });
    } catch (e: unknown) {
      toast({ title: 'Note', description: e instanceof Error ? e.message : 'Could not join', variant: 'destructive' });
    } finally {
      setJoiningIds((prev) => {
        const next = new Set(prev);
        next.delete(tribeId);
        return next;
      });
    }
  };
  const handleRequestJoin = async (tribeId: string, code: string) => {
    if (!user) {
      toast({ title: 'Please sign in to request to join.', variant: 'destructive' });
      return;
    }
    setJoiningIds((prev) => new Set(prev).add(tribeId));
    try {
      let userLocation: { lat: number; lng: number } | undefined = sharedLocation
        ? { lat: sharedLocation.latitude, lng: sharedLocation.longitude }
        : undefined;
      
      if (!userLocation) {
        try {
          if ('geolocation' in navigator) {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
            });
            userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          }
        } catch {
          // Location access denied or timed out
        }
      }

      const idToken = await user.getIdToken();
      const result = await requestToJoinTribeAction(idToken, tribeId, user.uid, code, userLocation);
      if (result.error) throw new Error(result.error);

      toast({ title: 'Request Sent', description: 'Wait for an admin to approve your request.' });
    } catch (e: unknown) {
      toast({ title: 'Note', description: e instanceof Error ? e.message : 'Could not send request', variant: 'destructive' });
    } finally {
      setJoiningIds((prev) => {
        const next = new Set(prev);
        next.delete(tribeId);
        return next;
      });
    }
  };

  const handleOpenChat = async (tribe: TribeData) => {
    if (chatThreadIds.has(tribe.id)) return;
    try {
      const result = await getTribeThreadAction(tribe.id, tribe.name);
      if (result.thread) {
        setChatThreadIds((prev) => new Map(prev).set(tribe.id, result.thread!.id));
      }
    } catch {
      setChatThreadIds((prev) => new Map(prev).set(tribe.id, `tribe_${tribe.id}`));
    }
  };

  const handleSponsorTribe = async (tribeId: string, amount: number) => {
    if (!user) return;
    setCheckoutId(tribeId);
    try {
      const idToken = await user.getIdToken();
      const result = await createTribeSponsorshipCheckoutAction(idToken, tribeId, user.uid, amount);
      if (result.error) throw new Error(result.error);
      
      if (result.url) {
        window.location.href = result.url;
      }
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Checkout failed.', variant: 'destructive' });
      setCheckoutId(null);
    }
  };

  const handleLeaveTribe = async (tribeId: string) => {
    if (!user) return;

    setLeavingIds((prev) => new Set(prev).add(tribeId));
    try {
      const idToken = await user.getIdToken();
      const result = await leaveTribeAction(idToken, tribeId, user.uid);
      if (result.error) throw new Error(result.error);

      toast({ title: 'Left tribe', description: 'You were removed from this tribe.' });
      await loadTribes();
    } catch (e: unknown) {
      toast({ title: 'Could not leave', description: e instanceof Error ? e.message : 'Leave failed.', variant: 'destructive' });
    } finally {
      setLeavingIds((prev) => {
        const next = new Set(prev);
        next.delete(tribeId);
        return next;
      });
    }
  };

  const handleGenerateInvite = async (tribeId: string, maxUses?: number): Promise<string | null> => {
    if (!user) return null;

    try {
      const idToken = await user.getIdToken();
      const result = await generateTribeInviteAction(idToken, tribeId, user.uid, maxUses);
      if (result.error || !result.invite) {
        throw new Error(result.error || 'Invite generation failed.');
      }

      toast({ title: 'Invite generated', description: `Code ${result.invite.code} is ready to share.` });
      return result.invite.code;
    } catch (e: unknown) {
      toast({ title: 'Invite failed', description: e instanceof Error ? e.message : 'Could not generate invite.', variant: 'destructive' });
      return null;
    }
  };

  const handleDeleteTribe = async (tribeId: string) => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const result = await deleteTribeAction(idToken, tribeId, user.uid);
      if (result.error) throw new Error(result.error);
      
      toast({ title: 'Tribe deleted', description: 'The tribe and its history have been removed.' });
      await loadTribes();
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Could not delete tribe.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-10">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-primary flex items-center gap-2">
            <Globe2 className="h-8 w-8" /> Tribes
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-lg">Discover featured local groups or create your own. Crowdfund your tribe to get it featured on the main board!</p>
        </div>
        <CreateTribeDialog isDisabled={!user} onCreate={handleCreateTribe} />
      </div>

      <div className="rounded-2xl border border-border/40 bg-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by name, tag, or description"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border/40 px-3 py-2 bg-background">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <select
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as 'activity' | 'members' | 'name')}
              className="bg-transparent text-sm outline-none"
            >
              <option value="activity">Sort: Activity</option>
              <option value="members">Sort: Members</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            { value: 'all', label: 'All' },
            { value: 'joined', label: 'Joined' },
            { value: 'featured', label: 'Featured' },
            { value: 'anonymous', label: 'Anonymous' },
            { value: 'open', label: 'Open' },
          ] as const).map((filterOption) => (
            <Button
              key={filterOption.value}
              type="button"
              size="sm"
              variant={membershipFilter === filterOption.value ? 'default' : 'outline'}
              className="h-8 text-xs font-bold"
              onClick={() => setMembershipFilter(filterOption.value)}
            >
              {filterOption.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <div className="h-5 w-32 bg-muted rounded" />
                <div className="h-4 w-full bg-muted rounded mt-2" />
              </CardHeader>
              <CardContent>
                <div className="h-8 bg-muted rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-12">
          {/* FEATURED TRIBES */}
          <section>
            <div className="flex items-center gap-2 mb-4">
                <Sparkles className="h-5 w-5 text-primary" />
                <h3 className="text-xl font-bold tracking-tight">Featured Tribes</h3>
            </div>
            {visibleSponsoredTribes.length === 0 ? (
              <div className="text-center py-12 bg-muted rounded-xl border border-dashed border-border/50">
                <Globe2 className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                <h3 className="font-semibold text-muted-foreground">No Featured Tribes Match Filters</h3>
                <p className="text-xs text-muted-foreground/60 mt-1">Adjust your filters or sponsor your tribe to get featured.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleSponsoredTribes.map((tribe) => (
                  <TribeCard 
                    key={`sponsored-${tribe.id}`} 
                    tribe={tribe} 
                    isUserJoined={isTribeJoined(tribe.id)} 
                    onJoin={handleJoinTribe}
                    onRequestJoin={handleRequestJoin}
                    onLeave={handleLeaveTribe}
                    onGenerateInvite={handleGenerateInvite}
                    onSponsor={handleSponsorTribe}
                    onOpenChat={handleOpenChat}
                    onDelete={handleDeleteTribe}
                    joiningIds={joiningIds}
                    leavingIds={leavingIds}
                    checkoutId={checkoutId}
                    chatThreadIds={chatThreadIds}
                  />
                ))}
              </div>
            )}
          </section>

          {/* YOUR TRIBES */}
          {user && (
            <section>
                <div className="flex items-center gap-2 mb-4 pt-4 border-t border-border/40">
                    <Globe2 className="h-5 w-5 text-muted-foreground" />
                    <h3 className="text-xl font-bold tracking-tight">Your Tribes</h3>
                </div>
                {visibleUserTribes.length === 0 ? (
                <div className="text-center py-12 bg-muted rounded-xl border border-dashed border-border/50">
                  <p className="text-sm text-muted-foreground">No joined tribes match your current filters.</p>
                </div>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleUserTribes.map((tribe) => (
                    <TribeCard
                        key={`user-${tribe.id}`}
                        tribe={tribe}
                        isUserJoined={true}
                        onJoin={handleJoinTribe}
                        onRequestJoin={handleRequestJoin}
                    onLeave={handleLeaveTribe}
                    onGenerateInvite={handleGenerateInvite}
                        onSponsor={handleSponsorTribe}
                        onOpenChat={handleOpenChat}
                        onDelete={handleDeleteTribe}
                        joiningIds={joiningIds}
                    leavingIds={leavingIds}
                        checkoutId={checkoutId}
                        chatThreadIds={chatThreadIds}
                    />
                    ))}
                  </div>
                )}
            </section>
          )}

          {/* EXPLORE TRIBES */}
          <section>
            <div className="flex items-center gap-2 mb-4 pt-4 border-t border-border/40">
                <Globe2 className="h-5 w-5 text-muted-foreground" />
                <h3 className="text-xl font-bold tracking-tight">Explore Tribes</h3>
            </div>
            {visibleAllTribes.length === 0 ? (
              <div className="text-center py-12 bg-muted rounded-xl border border-dashed border-border/50">
                <p className="text-sm text-muted-foreground">No tribes match your current filters.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleAllTribes.map((tribe) => (
                  <TribeCard
                    key={`all-${tribe.id}`}
                    tribe={tribe}
                    isUserJoined={isTribeJoined(tribe.id)}
                    onJoin={handleJoinTribe}
                    onRequestJoin={handleRequestJoin}
                    onLeave={handleLeaveTribe}
                    onGenerateInvite={handleGenerateInvite}
                    onSponsor={handleSponsorTribe}
                    onOpenChat={handleOpenChat}
                    onDelete={handleDeleteTribe}
                    joiningIds={joiningIds}
                    leavingIds={leavingIds}
                    checkoutId={checkoutId}
                    chatThreadIds={chatThreadIds}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}


