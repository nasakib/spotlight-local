import { getPostAction } from '@/app/pulse/actions/posts';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { PostPageClient } from './post-page-client';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const { id } = await params;
    const { post } = await getPostAction(id);
    return {
        title: post ? `${post.authorName} on Spotlight Local` : 'Post not found',
        description: post?.content || 'View this pulse on Spotlight Local',
    };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const { post, error } = await getPostAction(id);

    if (error || !post) {
        notFound();
    }

    return (
        <div className="max-w-2xl mx-auto px-4 py-8">
            <PostPageClient initialPost={post} />
        </div>
    );
}
