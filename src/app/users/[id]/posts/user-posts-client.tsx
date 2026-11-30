'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { getActorPostsAction, votePostAction, repostPostAction } from '@/app/pulse/actions/posts';
import { followAction } from '@/app/pulse/actions/connections';
import { PostCard, PulseCardSkeleton } from '@/features/pulse/components/pulse-items';
import { ArrowLeft, Flame, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Post } from '@/lib/types';
import Link from 'next/link';

export function UserPostsClient({ userId, userName }: { userId: string; userName: string }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useUser();
  const { toast } = useToast();

  const fetchPosts = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getActorPostsAction(userId, 'USER', 50);
      if (res.posts) setPosts(res.posts);
    } catch {
      toast({ title: 'Error loading posts', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [userId, toast]);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  const handleVote = async (postId: number, voteType: 'up' | 'down') => {
    if (!user) return toast({ title: 'Please sign in to vote.', variant: 'destructive' });
    const post = posts.find(p => p.id === postId);
    const firestoreId = post?.firestoreId ?? String(postId);
    try {
      const idToken = await user.getIdToken();
      await votePostAction(idToken, firestoreId, user.uid, voteType);
      setPosts(prev => prev.map(p => {
        if (p.id !== postId) return p;
        const curr = p.userVote;
        let up = p.upvoteCount || 0;
        let down = p.downvoteCount || 0;
        if (curr === voteType) {
          if (voteType === 'up') up--; else down--;
          return { ...p, upvoteCount: up, downvoteCount: down, userVote: 'none' };
        }
        if (curr === 'up') up--;
        if (curr === 'down') down--;
        if (voteType === 'up') up++; else down++;
        return { ...p, upvoteCount: up, downvoteCount: down, userVote: voteType };
      }));
    } catch { /* silent */ }
  };

  const handleRepost = async (postId: number) => {
    if (!user) return;
    const post = posts.find(p => p.id === postId);
    const firestoreId = post?.firestoreId ?? String(postId);
    try {
      const idToken = await user.getIdToken();
      await repostPostAction(idToken, firestoreId, user.uid, 'USER');
      toast({ title: 'Reposted!' });
    } catch { /* silent */ }
  };

  const handleFollow = async (authorId: string, authorType: 'USER' | 'BUSINESS') => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      await followAction(idToken, user.uid, 'USER', authorId, authorType);
      toast({ title: 'Followed!' });
    } catch { /* silent */ }
  };

  return (
    <div className="w-full max-w-5xl mx-auto min-h-screen my-2 sm:my-4 border border-border/20 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm">
      {/* Header — purple background / white text */}
      <header className="sticky top-0 z-20 rounded-t-2xl sm:rounded-t-3xl"
        style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 50%, #5b21b6 100%)' }}>
        <div className="px-5 sm:px-8 py-5 flex items-center gap-4">
          <Link href={`/users/${userId}`}>
            <Button variant="ghost" size="icon" className="text-white/70 hover:text-white hover:bg-white/10 rounded-full">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight">
              {userName}&apos;s Posts
            </h1>
            <p className="text-[12px] text-white/60 font-medium mt-0.5">
              {isLoading ? '...' : `${posts.length} post${posts.length !== 1 ? 's' : ''}`}
            </p>
          </div>
        </div>
      </header>

      {/* Content — black background / purple text accents */}
      <div className="p-4 md:p-6 min-h-[60vh]"
        style={{ background: 'linear-gradient(180deg, #0a0a0f 0%, #18181b 100%)' }}>
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PulseCardSkeleton />
            <PulseCardSkeleton />
            <PulseCardSkeleton />
          </div>
        ) : posts.length === 0 ? (
          /* Empty state — white background / purple text */
          <div className="text-center py-24 px-6 rounded-2xl border border-border/10"
            style={{ background: '#fafafa' }}>
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: '#f3f0ff', border: '2px dashed #c4b5fd' }}>
              <Flame className="h-8 w-8" style={{ color: '#7c3aed' }} />
            </div>
            <h2 className="text-xl font-bold tracking-tight" style={{ color: '#1a1a2e' }}>No posts yet</h2>
            <p className="mt-2 text-sm max-w-xs mx-auto" style={{ color: '#6b7280' }}>
              {userName} hasn&apos;t shared anything yet. Check back later!
            </p>
            <Link href={`/users/${userId}`}>
              <Button variant="outline" size="sm" className="mt-6 rounded-full font-bold px-6"
                style={{ borderColor: '#c4b5fd', color: '#7c3aed' }}>
                Back to Profile
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {posts.map((post) => (
              <PostCard
                key={`post-${post.id}`}
                post={post}
                onVote={(type: 'up' | 'down') => handleVote(post.id, type)}
                onRepost={() => handleRepost(post.id)}
                onFollow={() => handleFollow(post.authorId, post.authorType as 'USER' | 'BUSINESS')}
              />
            ))}
          </div>
        )}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" style={{ color: '#a78bfa' }} />
          </div>
        )}
      </div>
    </div>
  );
}
