
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { getCommentsAction, updateCommentAction, deleteCommentAction } from '@/app/pulse/actions/posts';
import type { PostComment } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MoreHorizontal, Trash2, Edit2, Loader2, ExternalLink, Reply, MapPin, CheckCircle2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/shared/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useOptionalActor } from '@/shared/providers/actor-context';
import Link from 'next/link';
import { cn } from '@/shared/utils';
import { CreatePost } from './create-post';
import { collection, query, orderBy } from 'firebase/firestore';
import { useCollection } from '@/shared/providers/firebase/firestore/use-collection';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { SecureAudioPlayer } from '@/components/secure-audio-player';
import { RichTextParser } from '@/components/rich-text-parser';
import { MediaViewer } from '@/components/media-viewer';
import { Skeleton } from '@/components/ui/skeleton';
import { getExpandedMediaUrl, getPreviewMediaUrl, getResponsiveMediaSrcSet } from '@/shared/utils/media-upload';

function toCommentDomId(commentId: string): string {
    return `comment-node-${commentId}`;
}

export function CommentSection({ postId }: { postId: string }) {
    const { user } = useUser();
    const { firestore } = useFirebase();
    const [comments, setComments] = useState<PostComment[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const commentsQuery = useMemo(() => {
        if (!firestore || !postId) return null;
        return query(
            collection(firestore, COLLECTIONS.SOCIAL_POSTS, postId, SUBCOLLECTIONS.COMMENTS),
            orderBy('createdAt', 'asc')
        );
    }, [firestore, postId]);

    const { data: rawComments } = useCollection<unknown>(commentsQuery, { suppressGlobalError: true });

    const loadComments = useCallback(async () => {
        try {
            const res = await getCommentsAction(postId);
            if (res.comments) {
                setComments(res.comments);
            } else if (res.error) {
                console.error('[CommentSection] Error loading comments:', res.error);
            }
        } catch (e) {
            console.error('[CommentSection] Unexpected error loading comments:', e);
        } finally {
            setIsLoading(false);
        }
    }, [postId]);

    // Load comments on mount + whenever real-time listener detects changes
    useEffect(() => {
        loadComments();
    }, [rawComments, loadComments]);

    const rootComments = useMemo(() => comments.filter(c => !c.parentId), [comments]);
    const repliesByParentId = useMemo(() => {
        const map: Record<string, PostComment[]> = {};
        comments.forEach(c => {
            if (c.parentId) {
                if (!map[c.parentId]) map[c.parentId] = [];
                map[c.parentId].push(c);
            }
        });
        return map;
    }, [comments]);

    return (
        <div className="mt-4 border-t border-border/40 pt-4">
            {user && (
                <div className="-mx-3 sm:mx-0">
                    <CreatePost replyToPostId={postId} onPostCreated={loadComments} />
                </div>
            )}

            {isLoading ? (
                <div className="space-y-4 py-4">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="flex gap-3 animate-in fade-in duration-300">
                            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                            <div className="space-y-2 flex-1">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-12 w-full rounded-2xl" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : comments.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground/50 text-[13px] italic bg-muted rounded-xl border border-dashed border-border/40">
                    No comments yet. Be the first to join the conversation!
                </div>
            ) : (
                <div className="rounded-2xl border border-primary/20 bg-gradient-to-b from-primary/[0.08] via-background to-background p-2.5 sm:p-4">
                    <div className="space-y-4 sm:space-y-5">
                    {rootComments.map((comment) => (
                        <CommentItem 
                            key={comment.id} 
                            comment={comment} 
                            replies={repliesByParentId[comment.id] || []}
                            repliesByParentId={repliesByParentId}
                            onUpdate={loadComments}
                            postId={postId}
                        />
                    ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function CommentItem({ 
    comment, 
    replies, 
    repliesByParentId,
    onUpdate, 
    postId,
    depth = 0,
}: { 
    comment: PostComment, 
    replies: PostComment[], 
    repliesByParentId: Record<string, PostComment[]>,
    onUpdate: () => void,
    postId: string,
    depth?: number,
}) {
    const { user } = useUser();
    const actorContext = useOptionalActor();
    const activeActor = actorContext?.activeActor;
    const isAdmin = actorContext?.isAdmin ?? false;
    const { toast } = useToast();
    const router = useRouter();
    const [isEditing, setIsEditing] = useState(false);
    const [isReplying, setIsReplying] = useState(false);
    const [editContent, setEditContent] = useState(comment.content);
    const [isSaving, setIsSaving] = useState(false);
    const [viewerOpen, setViewerOpen] = useState(false);
    const [viewerMedia, setViewerMedia] = useState<{ url: string; type: 'image' | 'video' | 'audio'; fallbackUrls?: string[] } | null>(null);
    const commentPreviewMediaUrl = useMemo(
        () => (comment.mediaUrls?.[0] && comment.mediaType === 'image' ? getPreviewMediaUrl(comment.mediaUrls[0]) : comment.mediaUrls?.[0]),
        [comment.mediaType, comment.mediaUrls]
    );
    const commentMediaSrcSet = useMemo(
        () => (comment.mediaUrls?.[0] && comment.mediaType === 'image' ? getResponsiveMediaSrcSet(comment.mediaUrls[0]) : undefined),
        [comment.mediaType, comment.mediaUrls]
    );

    const openMediaViewer = (url: string, type?: string, fallbackUrls?: string[]) => {
        const safeType: 'image' | 'video' | 'audio' = type === 'video' || type === 'audio' ? type : 'image';
        setViewerMedia({ url, type: safeType, fallbackUrls });
        setViewerOpen(true);
    };

    const isOwner = isAdmin || user?.uid === comment.authorId || activeActor?.id === comment.authorId;

    const handleUpdate = async () => {
        if (!editContent.trim()) return;
        const idToken = await user?.getIdToken();
        if (!idToken) return toast({ title: 'Error', description: 'Not authenticated', variant: 'destructive' });

        setIsSaving(true);
        const res = await updateCommentAction(idToken, activeActor?.id || user?.uid as string, postId, comment.id, editContent);
        if (res.success) {
            setIsEditing(false);
            onUpdate();
            router.refresh();
        } else {
            toast({ title: 'Error', description: res.error, variant: 'destructive' });
        }
        setIsSaving(false);
    };

    const handleDelete = async () => {
        if (!confirm('Are you sure you want to delete this comment?')) return;
        const idToken = await user?.getIdToken();
        if (!idToken) return toast({ title: 'Error', description: 'Not authenticated', variant: 'destructive' });

        const res = await deleteCommentAction(idToken, postId, comment.id, activeActor?.id || user?.uid as string);
        if (res.success) {
            onUpdate();
            router.refresh();
        } else {
            toast({ title: 'Error', description: res.error, variant: 'destructive' });
        }
    };

    return (
        <div className={cn(
            'relative space-y-2.5 sm:space-y-3 group/comment-tree',
            depth === 1 && 'pl-4 sm:pl-5 md:pl-0 md:ml-7',
            depth === 2 && 'pl-6 sm:pl-7 md:pl-0 md:ml-12',
            depth >= 3 && 'pl-6 sm:pl-7 md:pl-0 md:ml-16'
        )}>
            <MediaViewer open={viewerOpen} onOpenChange={setViewerOpen} media={viewerMedia} />
            {/* Timeline decorations — hidden on mobile to prevent overlap with comment text */}
            <div className="absolute left-2.5 top-0 bottom-0 hidden w-[2px] rounded-full bg-gradient-to-b from-violet-400/90 via-fuchsia-400/70 to-cyan-300/55 sm:block sm:left-3" />
            <div className="pointer-events-none absolute left-2.5 top-0 bottom-0 hidden w-[6px] -translate-x-[2px] rounded-full bg-gradient-to-b from-violet-300/45 via-fuchsia-300/30 to-transparent blur-[2px] sm:block sm:left-3" />
            <div className="absolute left-2.5 top-8 hidden h-3 w-3 -translate-x-1/2 rounded-full border border-violet-200/90 bg-violet-500/75 shadow-[0_0_0_2px_rgba(147,51,234,0.24),0_0_16px_rgba(216,180,254,0.62)] sm:block sm:left-3" />
            <div className="absolute bottom-3 left-2.5 hidden h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-fuchsia-300/70 bg-fuchsia-500/45 shadow-[0_0_12px_rgba(217,70,239,0.42)] sm:block sm:left-3" />
            {depth > 0 && (
                <div className="absolute -left-[2.15rem] top-[1.9rem] hidden h-7 w-10 md:block">
                    <div className="h-full w-full rounded-tl-[999px] border-l-2 border-t-2 border-violet-400/60" />
                    <div className="pointer-events-none absolute inset-0 h-full w-full rounded-tl-[999px] border-l-2 border-t-2 border-fuchsia-300/35 blur-[1.5px]" />
                </div>
            )}
            <div id={toCommentDomId(comment.id)} tabIndex={-1} className="outline-none rounded-2xl focus-visible:ring-2 focus-visible:ring-primary/40">
            <div className="relative z-10 ml-0.5 flex gap-2 animate-in fade-in slide-in-from-left-2 duration-300 group/comment sm:ml-6 sm:gap-3">
                <Avatar className="h-7 w-7 shrink-0 ring-1 ring-border/30 bg-background z-10 sm:h-8 sm:w-8">
                    <AvatarImage src={comment.authorImage} />
                    <AvatarFallback className="bg-muted text-muted-foreground text-[10px] font-bold">{comment.authorName.charAt(0)}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                    <div className="bg-muted group-hover/comment:bg-muted transition-colors rounded-2xl px-2.5 py-2.5 border border-primary/10 group-hover/comment:border-primary/30 shadow-[0_6px_24px_rgba(2,6,23,0.07)] sm:px-3.5 sm:py-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 mb-1.5">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-bold text-[13.5px] text-foreground/90 flex items-center gap-1.5 truncate break-all">
                                    <span className="truncate break-all">{comment.authorName}</span>
                                    {comment.authorAuthTier === 1 && (
                                        <span title="Basic Verified" className="shrink-0">
                                            <CheckCircle2 className="h-3.5 w-3.5 text-blue-500 fill-blue-500/5" />
                                        </span>
                                    )}
                                    {comment.authorAuthTier === 2 && (
                                        <span title="Verified" className="shrink-0">
                                            <CheckCircle2 className="h-3.5 w-3.5 text-green-500 fill-green-500/5" />
                                        </span>
                                    )}
                                    {comment.authorAuthTier === 3 && (
                                        <span title="Fully Verified" className="inline-flex shrink-0 items-center justify-center bg-primary text-primary-foreground text-[8px] font-black rounded-sm px-1 py-0.5 leading-none shadow-sm shadow-primary/20">
                                            Spotlight Local
                                        </span>
                                    )}
                                </span>
                                <span className="text-[10px] font-semibold text-muted-foreground/40 uppercase tracking-wider shrink-0">
                                    {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                                </span>
                            </div>
                            {isOwner && !isEditing && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6 md:opacity-0 group-hover/comment:opacity-100 transition-all hover:bg-background">
                                            <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground/60" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-36 rounded-xl shadow-xl border-border/50">
                                        <DropdownMenuItem onClick={() => setIsEditing(true)} className="text-xs font-semibold flex items-center gap-2">
                                            <Edit2 className="h-3.5 w-3.5" /> Edit
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={handleDelete} className="text-xs font-bold text-destructive focus:text-destructive focus:bg-destructive/5 flex items-center gap-2">
                                            <Trash2 className="h-3.5 w-3.5" /> Delete
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                        {isEditing ? (
                            <div className="mt-2 space-y-2">
                                <Textarea 
                                    value={editContent}
                                    onChange={(e) => setEditContent(e.target.value)}
                                    className="min-h-[60px] text-[13px] bg-background border-border/40 focus-visible:ring-primary/10 rounded-xl"
                                />
                                <div className="flex justify-end gap-2">
                                    <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)} className="h-7 text-xs px-2 font-bold">Cancel</Button>
                                    <Button size="sm" onClick={handleUpdate} disabled={isSaving || !editContent.trim()} className="h-7 text-xs px-4 font-black shadow-sm shadow-primary/20">
                                        {isSaving ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                                        Save
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <p className="text-[14.5px] leading-relaxed text-foreground/80 whitespace-pre-wrap break-words break-all font-medium">
                                    <RichTextParser text={comment.content} />
                                </p>
                                
                                {comment.locationName && (
                                    <div className="inline-flex max-w-full items-center gap-1.5 bg-primary/5 text-primary/80 text-[10px] font-black px-2.5 py-1 rounded-full border border-primary/10">
                                        <MapPin className="h-3 w-3" />
                                        <span className="truncate">{comment.locationName}</span>
                                    </div>
                                )}
                                
                                {comment.mediaUrls && comment.mediaUrls.length > 0 && (
                                    <div className="relative w-full max-w-sm mt-2 transition-transform hover:scale-[1.02] duration-300">
                                        {comment.mediaType === 'audio' ? (
                                            <SecureAudioPlayer url={comment.mediaUrls[0]} className="w-full max-w-full overflow-hidden" />
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); openMediaViewer(comment.mediaType === 'image' ? getExpandedMediaUrl(comment.mediaUrls![0]) : comment.mediaUrls![0], comment.mediaType, comment.mediaType === 'image' ? [getPreviewMediaUrl(comment.mediaUrls![0]), comment.mediaUrls![0]] : undefined); }}
                                                className="block w-full text-left rounded-2xl overflow-hidden border border-border/40 cursor-pointer shadow-md hover:shadow-xl transition-all focus:outline-none focus:ring-2 focus:ring-primary/50"
                                            >
                                                {comment.mediaType === 'video' ? (
                                                    <video src={comment.mediaUrls[0]} muted playsInline className="w-full h-auto object-cover max-h-[300px] pointer-events-none" />
                                                ) : (
                                                    /* eslint-disable-next-line @next/next/no-img-element */
                                                    <img
                                                        src={commentPreviewMediaUrl}
                                                        srcSet={commentMediaSrcSet}
                                                        sizes="(max-width: 640px) 200px, 360px"
                                                        alt="Comment attachment"
                                                        className="w-full h-auto object-cover max-h-[300px]"
                                                        loading="lazy"
                                                        decoding="async"
                                                        onError={(event) => {
                                                            const img = event.currentTarget;
                                                            const fallback = comment.mediaUrls?.[0];
                                                            if (fallback && img.src !== fallback) {
                                                                img.srcset = '';
                                                                img.src = fallback;
                                                            }
                                                        }}
                                                    />
                                                )}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-center sm:justify-center">
                        {user && !isEditing && (
                            <button 
                                onClick={() => setIsReplying(!isReplying)}
                                className="text-[11px] font-black text-muted-foreground/60 hover:text-primary flex items-center gap-1.5 transition-all uppercase tracking-[0.08em] group/reply"
                            >
                                <Reply className="h-3 w-3 group-hover/reply:-translate-y-0.5 transition-transform" />
                                Reply
                            </button>
                        )}
                        {comment.planId && (
                             <Link 
                                href={`/plan/${comment.planId}`}
                                className="inline-flex items-center gap-1.5 text-[10px] font-black text-primary/60 hover:text-primary hover:underline transition-all uppercase tracking-widest"
                            >
                                <ExternalLink className="h-3 w-3" />
                                Linked Plan
                            </Link>
                        )}
                    </div>

                    {isReplying && (
                        <div className="-mx-3 mt-4 animate-in fade-in slide-in-from-top-2 duration-300 sm:mx-0">
                            <CreatePost 
                                replyToPostId={postId} 
                                replyToCommentId={comment.id} 
                                onPostCreated={() => { setIsReplying(false); onUpdate(); }} 
                            />
                        </div>
                    )}
                </div>
            </div>
            </div>

            {/* Render Replies */}
            {replies.length > 0 && (
                <div className="space-y-4 pt-1.5 sm:space-y-5 sm:pt-2">
                    {replies.map((reply) => (
                        <CommentItem 
                            key={reply.id} 
                            comment={reply} 
                            replies={repliesByParentId[reply.id] || []}
                            repliesByParentId={repliesByParentId}
                            onUpdate={onUpdate}
                            postId={postId}
                            depth={depth + 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

