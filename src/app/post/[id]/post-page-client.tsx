'use client';

import { PostCard } from '@/features/pulse/components/post-card';
import type { Post } from '@/lib/types';
import { votePostAction, repostPostAction } from '@/app/pulse/actions/posts';
import { useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function PostPageClient({ initialPost }: { initialPost: Post }) {
    const { user } = useUser();
    const { toast } = useToast();
    const router = useRouter();
    const [post, setPost] = useState(initialPost);

    const handleVote = async (type: 'up' | 'down') => {
        if (!user) return router.push('/signin');
        if (!post.firestoreId) return;

        const previousVote = post.userVote;
        
        // Optimistic update
        setPost(prev => {
            const upDiff = type === 'up' ? (previousVote === 'up' ? -1 : 1) : (previousVote === 'up' ? -1 : 0);
            const downDiff = type === 'down' ? (previousVote === 'down' ? -1 : 1) : (previousVote === 'down' ? -1 : 0);
            return {
                ...prev,
                upvoteCount: (prev.upvoteCount || 0) + upDiff,
                downvoteCount: (prev.downvoteCount || 0) + downDiff,
                userVote: previousVote === type ? undefined : type
            };
        });

        const idToken = await user.getIdToken();
        const res = await votePostAction(idToken, post.firestoreId, user.uid, type);
        if (!res.success) {
            toast({ title: 'Error voting', description: res.error, variant: 'destructive' });
        }
    };

    const handleRepost = async () => {
        if (!user) return router.push('/signin');
        if (!post.firestoreId) return;

        setPost(prev => ({
            ...prev,
            repostCount: (prev.repostCount || 0) + 1,
            isReposted: true
        }));

        const idToken = await user.getIdToken();
        const res = await repostPostAction(idToken, post.firestoreId, user.uid, 'USER');
        if (!res.success) {
            toast({ title: 'Error reposting', description: res.error, variant: 'destructive' });
        } else {
            toast({ title: 'Reposted!' });
        }
    };

    const handleFollow = () => {
        if (!user) return router.push('/signin');
        toast({ title: 'Follow feature coming soon!' });
    };

    return (
        <PostCard 
            post={post}
            onVote={handleVote}
            onRepost={handleRepost}
            onFollow={handleFollow}
        />
    );
}
