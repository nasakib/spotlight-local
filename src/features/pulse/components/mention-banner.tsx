'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { getUserTribesAction } from '@/app/tribes/actions';
import { getFollowersAction, getFollowingAction } from '@/app/pulse/actions/connections';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Sparkles, Users, Globe2, X } from 'lucide-react';
import type { TribeData } from '@/services/server/social';
import type { UserProfileData } from '@/services/server/social/users';
import { Skeleton } from '@/components/ui/skeleton';

interface ConnectionWithProfile {
  id: string;
  followerId: string;
  followerType: string;
  followingId: string;
  followingType: string;
  createdAt: string;
  profile: UserProfileData;
}

interface MentionBannerProps {
  onSelect: (value: string) => void;
  onClose?: () => void;
}

export function MentionBanner({ onSelect, onClose }: MentionBannerProps) {
  const { user } = useUser();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    tribes: TribeData[];
    followers: ConnectionWithProfile[];
    following: ConnectionWithProfile[];
  }>({
    tribes: [],
    followers: [],
    following: [],
  });

  useEffect(() => {
    async function fetchData() {
      if (!user) return;
      setLoading(true);
      try {
        const [commRes, followersRes, followingRes] = await Promise.all([
          getUserTribesAction(user.uid),
          getFollowersAction(user.uid, 'USER'),
          getFollowingAction(user.uid, 'USER'),
        ]);

        setData({
          tribes: commRes.tribes || [],
          followers: (followersRes.followers || []) as ConnectionWithProfile[],
          following: (followingRes.following || []) as ConnectionWithProfile[],
        });
      } catch (e) {
        console.error('Failed to fetch mention data', e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [user]);

  if (loading) {
    return (
      <div className="bg-card border border-primary/20 rounded-2xl shadow-xl w-72 overflow-hidden">
        <div className="p-3 border-b border-border/40 bg-primary/5">
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="p-3 space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-2 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const allConnections = [...data.followers, ...data.following];
  const uniqueConnections = Array.from(new Map(allConnections.map(c => {
    const targetId = c.followerId === user?.uid ? c.followingId : c.followerId;
    return [targetId, c];
  })).values());

  return (
    <div className="bg-card border border-primary/20 rounded-2xl shadow-xl w-72 overflow-hidden animate-in fade-in zoom-in duration-200">
      <div className="p-3 border-b border-border/40 bg-primary/5 flex items-center justify-between">
        <h3 className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" /> Shortcuts
        </h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="rounded-full p-1 text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      
      <div className="max-h-64 overflow-y-auto custom-scrollbar">
        {/* AI Assistant Option */}
        <button 
          className="w-full flex items-center gap-3 p-3 hover:bg-primary/10 transition-colors text-left border-b border-border/30"
          onClick={() => onSelect('AI Assistant')}
        >
          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-sm">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold leading-none">Ask AI</p>
            <p className="text-[10px] text-muted-foreground mt-1">Get local tips & insights</p>
          </div>
        </button>

        {/* Tribes */}
        {data.tribes.length > 0 && (
          <div className="p-2 bg-muted">
            <p className="text-[10px] font-bold text-muted-foreground uppercase px-1 pb-1 flex items-center gap-1">
                <Globe2 className="h-2.5 w-2.5" /> Your Tribes
            </p>
            {data.tribes.map((comm) => (
              <button
                key={comm.id}
                className="w-full flex items-center gap-2.5 p-2 hover:bg-background rounded-xl transition-colors text-left"
                onClick={() => onSelect(comm.name || 'Tribe')}
              >
                <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Globe2 className="h-3.5 w-3.5 text-primary" />
                </div>
                <p className="text-xs font-bold truncate">{comm.name}</p>
              </button>
            ))}
          </div>
        )}

        {/* Following/Followers */}
        {uniqueConnections.length > 0 && (
          <div className="p-2 border-t border-border/30">
            <p className="text-[10px] font-bold text-muted-foreground uppercase px-1 pb-1 flex items-center gap-1">
                <Users className="h-2.5 w-2.5" /> People
            </p>
            {uniqueConnections.map((conn) => {
              const profile = conn.profile;
              return (
                <button
                  key={conn.id}
                  className="w-full flex items-center gap-2.5 p-2 hover:bg-primary/5 rounded-xl transition-colors text-left"
                  onClick={() => onSelect(profile.username || profile.name || 'User')}
                >
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={profile.photoURL} />
                    <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                      {profile.name?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{profile.name}</p>
                    {profile.username && (
                      <p className="text-[10px] text-muted-foreground truncate">@{profile.username}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {data.tribes.length === 0 && uniqueConnections.length === 0 && (
          <div className="p-6 text-center">
            <p className="text-xs text-muted-foreground">No shortcuts available yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}

