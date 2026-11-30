'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { getOrCreateDmThreadAction } from '@/app/messages/actions';
import { searchUsersAction } from '@/app/pulse/actions/search';
import { followAction, unfollowAction, isFollowingAction } from '@/app/pulse/actions/connections';
import type { UserSearchResult } from '@/services/server/social';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, Users, UserPlus, UserMinus, MessageSquare, Loader2 } from 'lucide-react';
import { useDebouncedCallback } from 'use-debounce';
import Link from 'next/link';

export default function UsersPage() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set());

  const performSearch = useDebouncedCallback(async (searchQuery: string) => {
    if (searchQuery.trim().length < 2) {
      setResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const result = await searchUsersAction(searchQuery.trim());
      if (result.users) {
        const filtered = result.users.filter((u) => u.id !== user?.uid);
        setResults(filtered);
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to search users.', variant: 'destructive' });
    } finally {
      setIsSearching(false);
    }
  }, 400);

  useEffect(() => {
    performSearch(query);
  }, [query, performSearch]);

  // Check follow status for visible results.
  const checkFollowStatus = useCallback(async (users: UserSearchResult[]) => {
    if (!user) return;
    const map: Record<string, boolean> = {};
    await Promise.all(
      users.map(async (u) => {
        try {
          const result = await isFollowingAction(user.uid, 'USER', u.id, 'USER');
          map[u.id] = result.isFollowing ?? false;
        } catch {
          map[u.id] = false;
        }
      })
    );
    setFollowingMap(map);
  }, [user]);

  useEffect(() => {
    if (results.length > 0 && user) {
      checkFollowStatus(results);
    }
  }, [results, user, checkFollowStatus]);

  const handleFollow = async (targetId: string) => {
    if (!user) {
      router.push('/signin?redirect=/users');
      return;
    }
    setPendingActions((prev) => new Set(prev).add(targetId));
    try {
      const isCurrentlyFollowing = followingMap[targetId];
      if (isCurrentlyFollowing) {
        const idToken = await user.getIdToken();
        const result = await unfollowAction(idToken, user.uid, 'USER', targetId, 'USER');
        if (result.error) throw new Error(result.error);
        setFollowingMap((prev) => ({ ...prev, [targetId]: false }));
        router.refresh();
        toast({ title: 'Unfollowed' });
      } else {
        const idToken = await user.getIdToken();
        const result = await followAction(idToken, user.uid, 'USER', targetId, 'USER');
        if (result.error) throw new Error(result.error);
        setFollowingMap(prev => ({ ...prev, [targetId]: true }));
        router.refresh();

        toast({
          title: 'Following!',
          description: 'Manual connections are free.',
        });
      }
    } catch (e: unknown) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Action failed.',
        variant: 'destructive',
      });
    } finally {
      setPendingActions((prev) => {
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
    }
  };

  const handleMessage = async (targetUser: UserSearchResult) => {
    if (!user) {
      router.push('/signin?redirect=/users');
      return;
    }
    try {
      const idToken = await user.getIdToken();
      const result = await getOrCreateDmThreadAction(idToken, user.uid, targetUser.id);
      if (result.error) throw new Error(result.error);
      router.push('/messages');
    } catch (e: unknown) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Failed to start conversation.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto min-h-screen bg-background">
      <header className="sticky top-0 z-10 bg-background border-b px-4 py-3">
        <h1 className="text-xl font-bold tracking-tight text-primary flex items-center gap-2 mb-3">
          <Users className="h-5 w-5" /> Find People
        </h1>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or username..."
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
      </header>

      <div className="p-4 space-y-3">
        {isSearching ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : results.length > 0 ? (
          results.map((u) => (
            <Card key={u.id} className="overflow-hidden">
              <CardContent className="p-4 flex items-center gap-3">
                <Link href={`/users/${u.id}`} className="shrink-0">
                  <Avatar className="h-12 w-12 hover:opacity-80 transition-opacity">
                    <AvatarImage src={u.photoURL} />
                    <AvatarFallback className="bg-primary/10 text-primary font-bold">
                      {u.name.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                </Link>
                <div className="flex-1 min-w-0">
                  <Link href={`/users/${u.id}`} className="hover:underline">
                    <p className="font-semibold text-sm truncate">{u.name}</p>
                  </Link>
                  {u.username && (
                    <p className="text-xs text-muted-foreground truncate">@{u.username.replace(/\s+/g, '').toLowerCase()}</p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => handleMessage(u)}
                    title="Send message"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={followingMap[u.id] ? 'outline' : 'default'}
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => handleFollow(u.id)}
                    disabled={pendingActions.has(u.id)}
                  >
                    {pendingActions.has(u.id) ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : followingMap[u.id] ? (
                      <>
                        <UserMinus className="h-3 w-3 mr-1" /> Unfollow
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3 mr-1" /> Follow
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : query.length >= 2 ? (
          <div className="text-center py-16">
            <Users className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h2 className="text-lg font-semibold">No Users Found</h2>
            <p className="text-sm text-muted-foreground mt-2">
              Try a different name or username.
            </p>
          </div>
        ) : (
          <div className="text-center py-16">
            <Search className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h2 className="text-lg font-semibold">Search for People</h2>
            <p className="text-sm text-muted-foreground mt-2">
              Find other users by name or username. Follow them and start conversations.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

