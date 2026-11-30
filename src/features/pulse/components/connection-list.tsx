'use client';

import { useState, useEffect, useCallback } from 'react';
import { getFollowersAction, getFollowingAction, followAction, unfollowAction, isFollowingAction } from '@/app/pulse/actions/connections';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2, Users } from 'lucide-react';
import Link from 'next/link';
import type { UserProfileData } from '@/services/server/social/users';

interface ConnectionWithProfile {
  id: string;
  followerId: string;
  followerType: string;
  followingId: string;
  followingType: string;
  createdAt: string;
  profile: UserProfileData;
}

interface ConnectionListProps {
  userId: string;
  type: 'followers' | 'following';
  className?: string;
}

export function ConnectionList({ userId, type, className }: ConnectionListProps) {
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const { user: firebaseUser } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [connections, setConnections] = useState<ConnectionWithProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set());

  const loadConnections = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = type === 'followers' 
        ? await getFollowersAction(userId, 'USER')
        : await getFollowingAction(userId, 'USER');

      if (result.error) throw new Error(result.error);
      
      const items = (type === 'followers' ? result.followers : result.following) as ConnectionWithProfile[];
      
      setConnections(items || []);
      
      if (activeActor && items && items.length > 0) {
        const map: Record<string, boolean> = {};
        await Promise.all(items.map(async (item) => {
            const targetId = type === 'followers' ? item.followerId : item.followingId;
            const res = await isFollowingAction(activeActor.id, activeActor.type as 'USER' | 'BUSINESS', targetId, 'USER');
            map[targetId] = res.isFollowing || false;
        }));
        setFollowingMap(map);
      }
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to load connections', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [userId, type, activeActor, toast]);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const handleFollowToggle = async (targetId: string) => {
    if (!activeActor) {
      router.push(`/signin?redirect=/users/${userId}`);
      return;
    }
    
    setPendingActions(prev => new Set(prev).add(targetId));
    try {
      const isCurrentlyFollowing = followingMap[targetId];
      if (isCurrentlyFollowing) {
        const idToken = await firebaseUser!.getIdToken();
        const result = await unfollowAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS', targetId, 'USER');
        if (result.error) throw new Error(result.error);
        setFollowingMap(prev => ({ ...prev, [targetId]: false }));
        router.refresh();
        toast({ title: 'Unfollowed' });
      } else {
        const idToken = await firebaseUser!.getIdToken();
        const result = await followAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS', targetId, 'USER');
        if (result.error) throw new Error(result.error);
        setFollowingMap(prev => ({ ...prev, [targetId]: true }));
        router.refresh();

        toast({
          title: 'Following!',
          description: 'Manual connections are free.',
        });
      }
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Action failed', variant: 'destructive' });
    } finally {
      setPendingActions(prev => {
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
    }
  };

  if (isLoading) {
    return (
      <div className="p-4 space-y-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (connections.length === 0) {
    return (
      <div className="p-10 text-center">
        <Users className="h-12 w-12 mx-auto text-muted-foreground/30 mb-4" />
        <p className="text-muted-foreground font-medium">No {type} yet.</p>
      </div>
    );
  }

  return (
    <div className={className || "divide-y divide-border/40 max-h-[60vh] overflow-y-auto"}>
      {connections.map((item) => {
        const targetId = type === 'followers' ? item.followerId : item.followingId;
        const profile = item.profile;
        const isOwn = activeActor?.id === targetId;

        return (
          <div key={item.id} className="p-4 flex items-center justify-between hover:bg-muted transition-colors">
            <Link href={`/users/${targetId}`} className="flex items-center gap-3 flex-1 min-w-0" onClick={() => {
              if (typeof window !== 'undefined') {
                // @ts-expect-error - window.closeConnectionDialog is set transiently by the parent profile client to close the dialog after navigation
                if (window.closeConnectionDialog) window.closeConnectionDialog();
              }
            }}>
              <Avatar className="h-10 w-10 rounded-full">
                <AvatarImage src={profile.photoURL} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                  {profile.name?.charAt(0) || 'U'}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{profile.name}</p>
                {profile.username && (
                  <p className="text-xs text-muted-foreground truncate">@{profile.username.replace(/\s+/g, '').toLowerCase()}</p>
                )}
              </div>
            </Link>
            
            {!isOwn && (
              <Button
                variant={followingMap[targetId] ? 'outline' : 'default'}
                size="sm"
                className="h-8 text-xs font-bold rounded-full px-4"
                onClick={() => handleFollowToggle(targetId)}
                disabled={pendingActions.has(targetId)}
              >
                {pendingActions.has(targetId) ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : followingMap[targetId] ? (
                  'Following'
                ) : (
                  'Follow'
                )}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}

