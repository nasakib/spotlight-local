
import type { Post } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { MapPin, MessageSquare, ArrowBigUp, ArrowBigDown, Share2, Repeat2, UserPlus, MoreHorizontal, Edit2, Trash2, ExternalLink, Loader2, CheckCircle2, Zap, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { cn } from '@/shared/utils';
import { useEffect, useMemo, useState } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useUser } from '@/shared/providers/firebase/provider';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { deletePostAction, updatePostAction, voteOnPollAction } from '@/app/pulse/actions/posts';
import { sponsorItemAction } from '@/app/actions/sponsor';
import { COLLECTIONS } from '@/lib/collections';
import { useToast } from '@/shared/hooks/use-toast';
import { getExpandedMediaUrl, getPreviewMediaUrl, getResponsiveMediaSrcSet } from '@/shared/utils/media-upload';
import { Textarea } from '@/components/ui/textarea';
import { CommentSection } from './comment-section';
import { RichTextParser } from '@/components/rich-text-parser';
import { SecureAudioPlayer } from '@/components/secure-audio-player';
import { MediaViewer } from '@/components/media-viewer';
import { Progress } from '@/components/ui/progress';
import { getDayPeriod, getThemePalette, normalizeProfileTheme, type ProfileThemeSettings } from '@/shared/theme/profile-theme';

interface PostCardProps {
    post: Post;
    onVote: (type: 'up' | 'down') => void;
    onRepost: () => void;
    onFollow: () => void;
    theme?: Partial<ProfileThemeSettings>;
}

export function PostCard({ post, onVote, onRepost, onFollow, theme }: PostCardProps) {
    const { user } = useUser();
    const actorContext = useOptionalActor();
    const activeActor = actorContext?.activeActor;
    const isAdmin = actorContext?.isAdmin ?? false;
    const { toast } = useToast();
    const { authorId, authorName, authorHandle, authorImage, authorType, content, createdAt, upvoteCount, downvoteCount, userVote, commentCount, repostCount, isReposted, isSponsored, locationName, googlePlaceId, firestoreId, planId, mediaUrls, mediaType, poll } = post;
    const rawHandle = authorHandle || authorName;
    const displayHandle = `@${rawHandle.replace(/\s+/g, '').toLowerCase()}`;

    const [showComments, setShowComments] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [localContent, setLocalContent] = useState(content);
    const [editContent, setEditContent] = useState(content);
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleted, setIsDeleted] = useState(false);
    const [isSponsoring, setIsSponsoring] = useState(false);
    const [viewerOpen, setViewerOpen] = useState(false);
    const [viewerMedia, setViewerMedia] = useState<{ url: string; type: 'image' | 'video' | 'audio'; fallbackUrls?: string[] } | null>(null);
    const [voteAnim, setVoteAnim] = useState<'up' | 'down' | null>(null);
    const [pollState, setPollState] = useState(post.poll);
    const [selectedPollOption, setSelectedPollOption] = useState<string | null>(null);
    const [isPollVoting, setIsPollVoting] = useState(false);

    const handleVote = (dir: 'up' | 'down') => {
        setVoteAnim(dir);
        onVote(dir);
        setTimeout(() => setVoteAnim(null), 300);
    };

    const resolvedTheme = useMemo(
        () => (theme ? normalizeProfileTheme(theme) : null),
        [theme]
    );
    const themePalette = useMemo(
        () => (resolvedTheme ? getThemePalette(resolvedTheme, getDayPeriod()) : null),
        [resolvedTheme]
    );
    const previewPrimaryMediaUrl = useMemo(
        () => (mediaUrls?.[0] && mediaType === 'image' ? getPreviewMediaUrl(mediaUrls[0]) : mediaUrls?.[0]),
        [mediaType, mediaUrls]
    );
    const primaryMediaSrcSet = useMemo(
        () => (mediaUrls?.[0] && mediaType === 'image' ? getResponsiveMediaSrcSet(mediaUrls[0]) : undefined),
        [mediaType, mediaUrls]
    );
    const totalPollVotes = useMemo(
        () => Object.values(pollState?.votes || {}).reduce((sum, count) => sum + count, 0),
        [pollState]
    );

    useEffect(() => {
        setPollState(poll);
    }, [poll]);

    const openMediaViewer = (url: string, type?: string, fallbackUrls?: string[]) => {
        const safeType: 'image' | 'video' | 'audio' = type === 'video' || type === 'audio' ? type : 'image';
        setViewerMedia({ url, type: safeType, fallbackUrls });
        setViewerOpen(true);
    };

    const handleShare = async () => {
        if (!firestoreId) return;
        const url = `${window.location.origin}/post/${firestoreId}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Spotlight Local', text: 'Check out this pulse!', url });
            } else {
                await navigator.clipboard.writeText(url);
                toast({ title: 'Link copied to clipboard!' });
            }
        } catch {
            toast({ title: 'Failed to share', variant: 'destructive' });
        }
    };

    const handlePollVote = async (optionIndex: number) => {
        if (!firestoreId || !pollState) return;
        if (!user) {
            toast({ title: 'Please sign in to vote on polls.', variant: 'destructive' });
            return;
        }

        setIsPollVoting(true);
        try {
            const idToken = await user.getIdToken();
            const result = await voteOnPollAction(idToken, firestoreId, optionIndex);
            if (result.error) {
                throw new Error(result.error);
            }

            const updatedVotes = result.votes;
            if (updatedVotes) {
                setPollState((currentPoll) => currentPoll ? { ...currentPoll, votes: updatedVotes } : currentPoll);
            }
            setSelectedPollOption(String(result.selectedOptionIndex ?? optionIndex));
        } catch (error: unknown) {
            toast({
                title: 'Poll vote failed',
                description: error instanceof Error ? error.message : 'Unable to submit your vote.',
                variant: 'destructive',
            });
        } finally {
            setIsPollVoting(false);
        }
    };

    const isOwner = isAdmin || user?.uid === authorId || activeActor?.id === authorId;
    const isUser = authorType === 'USER';
    const profileHref = isUser ? `/users/${authorId}` : '#';

    const handleDelete = async () => {
        if (!firestoreId || !window.confirm('Are you sure you want to delete this pulse?')) return;
        const idToken = await user?.getIdToken();
        if (!idToken) return toast({ title: 'Error', description: 'Not authenticated', variant: 'destructive' });
        
        const res = await deletePostAction(idToken, firestoreId, activeActor?.id || user?.uid as string);
        if (res.success) {
            setIsDeleted(true);
            toast({ title: 'Post Deleted' });
        } else {
            toast({ title: 'Error', description: res.error, variant: 'destructive' });
        }
    };

    const handleSponsor = async () => {
        if (!firestoreId || !activeActor) return;
        if (!window.confirm('Sponsor this pulse for 25 credits?')) return;
        
        setIsSponsoring(true);
        const idToken = await user!.getIdToken();
        const res = await sponsorItemAction(idToken, activeActor.id, activeActor.type, COLLECTIONS.SOCIAL_POSTS, firestoreId);
        if (res.success) {
            toast({ title: 'Post Sponsored!', description: res.message });
        } else {
            toast({ title: 'Sponsorship Failed', description: res.message, variant: 'destructive' });
        }
        setIsSponsoring(false);
    };

    const handleUpdate = async () => {
        if (!firestoreId || !editContent.trim()) return;
        const idToken = await user?.getIdToken();
        if (!idToken) return toast({ title: 'Error', description: 'Not authenticated', variant: 'destructive' });

        setIsSaving(true);
        const res = await updatePostAction(idToken, activeActor?.id || user?.uid as string, firestoreId, editContent);
        if (res.success) {
            setLocalContent(editContent);
            setIsEditing(false);
            toast({ title: 'Post Updated' });
        } else {
            toast({ title: 'Error', description: res.error, variant: 'destructive' });
        }
        setIsSaving(false);
    };

    if (isDeleted) return null;

    const avatarContent = (
        <Avatar className={cn(
            "h-10 w-10 shrink-0 transition-transform duration-300 group-hover/post:scale-110", 
            isUser && "hover:opacity-80 ring-2 ring-transparent group-hover/post:ring-primary/20"
        )}>
            <AvatarImage src={authorImage} alt={authorName} />
            <AvatarFallback className="bg-primary/10 text-primary font-bold text-lg">{authorName?.charAt(0)}</AvatarFallback>
        </Avatar>
    );

    const nameContent = (
        <span className={cn("font-bold text-[15px] text-foreground flex items-center gap-1.5 min-w-0 break-all", isUser && "hover:text-primary transition-colors")} style={themePalette ? { color: themePalette.strongText } : undefined}>
            <span className="truncate">{authorName}</span>
            {post.authorAuthTier === 1 && (
                <span title="Basic Verified" className="shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5 text-blue-500 fill-blue-500/10" />
                </span>
            )}
            {post.authorAuthTier === 2 && (
                <span title="Verified" className="shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-500 fill-green-500/10" />
                </span>
            )}
            {post.authorAuthTier === 3 && (
                <span title="Fully Verified" className="inline-flex shrink-0 items-center justify-center bg-primary text-primary-foreground text-[9px] font-black rounded-sm px-1.5 py-0.5 leading-none shadow-sm shadow-primary/20 animate-pulse">
                    Spotlight Local
                </span>
            )}
        </span>
    );

    const handleContent = (
        <span className={cn("text-[13px] text-muted-foreground/70 truncate break-all font-medium", isUser && "hover:underline")} style={themePalette ? { color: themePalette.mutedText } : undefined}>
            {displayHandle}
        </span>
    );

    return (
        <article className={cn(
            "flex min-w-0 gap-3 w-full group/post transition-all duration-300 p-4 rounded-[2rem] border relative overflow-hidden",
            isSponsored 
                ? "bg-gradient-to-br from-primary/5 via-card to-primary/5 border-primary/30 shadow-md shadow-primary/5 ring-1 ring-primary/20" 
                : "bg-card hover:bg-card border-border/40 hover:border-border/80 shadow-sm"
        )}
        style={themePalette ? {
            borderColor: themePalette.borderColor,
            backgroundImage: isSponsored ? themePalette.sponsoredCardGradient : themePalette.cardGradient,
            color: themePalette.strongText,
        } : undefined}>
            <MediaViewer open={viewerOpen} onOpenChange={setViewerOpen} media={viewerMedia} />
            
            {isSponsored && (
                <div className="absolute top-2 right-4 flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest bg-primary/10 px-2 py-0.5 rounded-full">Sponsored</span>
                    <Zap className="h-3 w-3 text-primary fill-primary animate-bounce" />
                </div>
            )}

            <div className={cn(
                "absolute top-0 left-0 w-1.5 h-full transition-all duration-500",
                isSponsored ? "bg-primary shadow-[0_0_15px_rgba(147,51,234,0.5)]" : "bg-primary/10 group-hover/post:bg-primary/40"
            )}
            style={themePalette ? {
                backgroundColor: themePalette.laneColor,
                boxShadow: isSponsored ? `0 0 15px ${themePalette.laneSoftColor}` : undefined,
            } : undefined} />

            {isUser ? (
                <Link href={profileHref} className="shrink-0 z-10 pt-1">
                    {avatarContent}
                </Link>
            ) : (
                <div className="shrink-0 pt-1">
                    {avatarContent}
                </div>
            )}

            <div className="flex-1 min-w-0">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 pr-1">
                        {isUser ? (
                            <Link href={profileHref} className="min-w-0 shrink truncate">{nameContent}</Link>
                        ) : (
                            <span className="min-w-0 shrink truncate">{nameContent}</span>
                        )}
                        {authorType === 'BUSINESS' && (
                            <span className="bg-primary/10 text-primary text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tighter shrink-0 border border-primary/20">Biz</span>
                        )}
                        {isUser ? (
                            <Link href={profileHref} className="min-w-0 shrink truncate">{handleContent}</Link>
                        ) : (
                            <span className="min-w-0 shrink truncate">{handleContent}</span>
                        )}
                        <span className="text-muted-foreground/30 text-xs shrink-0 font-light">·</span>
                        <span className="text-[13px] text-muted-foreground/60 hover:text-foreground transition-colors shrink-0 cursor-default font-medium">
                            {formatDistanceToNow(new Date(createdAt), { addSuffix: false })}
                        </span>
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                        {activeActor && !isSponsored && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground/40 hover:text-primary hover:bg-primary/10 rounded-full md:opacity-0 group-hover/post:opacity-100 transition-all hover:scale-110"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleSponsor(); }}
                                disabled={isSponsoring}
                                title="Sponsor Post"
                            >
                                {isSponsoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                            </Button>
                        )}
                        {isOwner && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground/40 rounded-full md:opacity-0 group-hover/post:opacity-100 transition-all hover:bg-muted hover:text-foreground">
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44 rounded-xl border-border/50 shadow-xl">
                                    <DropdownMenuItem onClick={() => setIsEditing(true)} className="flex items-center gap-2 font-medium">
                                        <Edit2 className="h-4 w-4 text-muted-foreground" /> Edit Post
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleDelete} className="flex items-center gap-2 font-bold text-destructive focus:text-destructive focus:bg-destructive/10">
                                        <Trash2 className="h-4 w-4" /> Delete Post
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        {!isOwner && isUser && (
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-muted-foreground/40 hover:text-primary hover:bg-primary/10 rounded-full md:opacity-0 group-hover/post:opacity-100 transition-all focus:opacity-100"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onFollow(); }}
                                title="Follow User"
                            >
                                <UserPlus className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </div>
                
                {isEditing ? (
                    <div className="mt-2 space-y-3 p-3 bg-muted rounded-xl border border-border/50">
                        <Textarea
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="min-h-[100px] mb-2 bg-background border-border/50 focus-visible:ring-primary/20"
                        />
                        <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => { setIsEditing(false); setEditContent(localContent); }}>Cancel</Button>
                            <Button size="sm" onClick={handleUpdate} disabled={isSaving}>
                                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                                Save
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Link href={`/post/${firestoreId || ''}`} className="block">
                        <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-wrap break-words hover:opacity-80 transition-opacity" style={themePalette ? { color: themePalette.strongText } : undefined}>
                          <RichTextParser text={localContent} />
                        </p>
                    </Link>
                )}

                {!isEditing && pollState && (
                    <div className="mt-4 space-y-3 rounded-2xl border border-border/20 bg-background/70 p-4">
                        <div className="inline-flex items-center gap-2 rounded-full border border-border/20 bg-primary/5 px-2.5 py-1 text-[10px] uppercase tracking-widest text-primary">
                            <BarChart3 className="h-3 w-3" />
                            Tribe Poll
                        </div>
                        <div>
                            <p className="text-sm font-black tracking-tight">{pollState.question}</p>
                            <p className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">
                                {totalPollVotes} vote{totalPollVotes === 1 ? '' : 's'}
                            </p>
                        </div>
                        <div className="space-y-2.5">
                            {pollState.options.map((option, index) => {
                                const optionKey = String(index);
                                const optionVotes = pollState.votes?.[optionKey] || 0;
                                const percentage = totalPollVotes > 0 ? Math.round((optionVotes / totalPollVotes) * 100) : 0;
                                const isSelected = selectedPollOption === optionKey;

                                return (
                                    <button
                                        key={`${optionKey}-${option}`}
                                        type="button"
                                        onClick={() => handlePollVote(index)}
                                        disabled={isPollVoting || !firestoreId}
                                        className={cn(
                                            'w-full rounded-2xl border px-3 py-3 text-left transition-colors hover:border-primary/30 hover:bg-primary/5',
                                            isSelected ? 'border-primary/30 bg-primary/5' : 'border-border/20 bg-card/70'
                                        )}
                                    >
                                        <div className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold">
                                            <span className="truncate">{option}</span>
                                            <span className="shrink-0 text-xs uppercase tracking-widest text-muted-foreground">{percentage}%</span>
                                        </div>
                                        <Progress value={percentage} className="h-2" />
                                        <div className="mt-2 text-[11px] text-muted-foreground">
                                            {optionVotes} vote{optionVotes === 1 ? '' : 's'}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
                
                {mediaUrls && mediaUrls.length > 0 && (
                    <div className="mt-3">
                        {mediaType === 'audio' ? (
                            <SecureAudioPlayer url={mediaUrls[0]} className="w-full max-w-full overflow-hidden" />
                        ) : (
                            <button
                                type="button"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); openMediaViewer(mediaType === 'image' ? getExpandedMediaUrl(mediaUrls[0]) : mediaUrls[0], mediaType, mediaType === 'image' ? [getPreviewMediaUrl(mediaUrls[0]), mediaUrls[0]] : undefined); }}
                                className="block w-full text-left rounded-2xl overflow-hidden border border-border/50 max-h-[400px] cursor-pointer hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                                {mediaType === 'video' ? (
                                    <video src={mediaUrls[0]} muted playsInline className="w-full h-full object-cover max-h-[400px] pointer-events-none" />
                                ) : (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                        src={previewPrimaryMediaUrl}
                                        srcSet={primaryMediaSrcSet}
                                        sizes="(max-width: 640px) 100vw, 800px"
                                        alt="Post media"
                                        className="w-full h-full object-cover max-h-[400px]"
                                        loading="lazy"
                                        decoding="async"
                                        onError={(event) => {
                                            const img = event.currentTarget;
                                            if (mediaUrls?.[0] && img.src !== mediaUrls[0]) {
                                                img.srcset = '';
                                                img.src = mediaUrls[0];
                                            }
                                        }}
                                    />
                                )}
                            </button>
                        )}
                    </div>
                )}
                
                <div className="flex flex-wrap items-center gap-2 mt-4">
                    {locationName && (
                        <a 
                            href={googlePlaceId ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationName)}&query_place_id=${googlePlaceId}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationName)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/5 text-primary text-[11px] font-semibold border border-primary/10 hover:bg-primary/10 transition-colors cursor-pointer w-fit"
                        >
                            <MapPin className="h-3 w-3" />
                            <span className="truncate">{locationName}</span>
                        </a>
                    )}
                    {planId && (
                        <Link 
                            href={`/plan/${planId}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[11px] font-semibold border border-border/50 hover:bg-secondary/80 transition-colors w-fit"
                        >
                            <ExternalLink className="h-3 w-3" />
                            View Linked Plan
                        </Link>
                    )}
                </div>
                
                <div className="mt-3 flex flex-col gap-2 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-start sm:gap-6">
                        <button 
                            aria-label={showComments ? 'Hide comments' : 'Show comments'}
                            onClick={() => setShowComments(!showComments)}
                            className={cn("flex items-center gap-1.5 group transition-colors hover:text-blue-500", showComments && "text-blue-500")}
                        >
                            <div className={cn("p-2 rounded-full transition-colors group-hover:bg-blue-500/10", showComments && "bg-blue-500/10")}>
                                <MessageSquare className="h-4 w-4" />
                            </div>
                            <span className="text-[13px] font-medium tracking-tight">{commentCount > 0 ? commentCount : ''}</span>
                        </button>
                        
                        <button 
                            aria-label={isReposted ? 'Undo repost' : 'Repost'}
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRepost(); }}
                            className={cn("flex items-center gap-1.5 group transition-colors hover:text-green-500", isReposted && "text-green-500")}
                        >
                            <div className={cn("p-2 rounded-full transition-colors group-hover:bg-green-500/10", isReposted && "bg-green-500/10")}>
                                <Repeat2 className="h-4 w-4" />
                            </div>
                            <span className="text-[13px] font-medium tracking-tight">{repostCount > 0 ? repostCount : ''}</span>
                        </button>
                    </div>
                    
                    <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start sm:gap-4">
                        <div className="flex items-center gap-1 bg-muted rounded-full px-1">
                            <button 
                                aria-label="Upvote"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleVote('up'); }}
                                className={cn("flex items-center group transition-colors hover:text-orange-500 active:scale-90", userVote === 'up' && "text-orange-500", voteAnim === 'up' && "animate-bounce-pop")}
                            >
                                <div className={cn("p-1.5 rounded-full transition-colors group-hover:bg-orange-500/10", userVote === 'up' && "bg-orange-500/10")}>
                                    <ArrowBigUp className={cn("h-5 w-5", userVote === 'up' && "fill-current")} />
                                </div>
                            </button>
                            <span className="text-[13px] font-bold tracking-tight min-w-[2ch] text-center">
                                {(upvoteCount || 0) - (downvoteCount || 0) || '0'}
                            </span>
                            <button 
                                aria-label="Downvote"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleVote('down'); }}
                                className={cn("flex items-center group transition-colors hover:text-indigo-500 active:scale-90", userVote === 'down' && "text-indigo-500", voteAnim === 'down' && "animate-bounce-pop")}
                            >
                                <div className={cn("p-1.5 rounded-full transition-colors group-hover:bg-indigo-500/10", userVote === 'down' && "bg-indigo-500/10")}>
                                    <ArrowBigDown className={cn("h-5 w-5", userVote === 'down' && "fill-current")} />
                                </div>
                            </button>
                        </div>

                        <button aria-label="Share post" onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleShare(); }} className="flex items-center gap-1.5 group hover:text-blue-500 transition-colors">
                            <div className="p-2 rounded-full group-hover:bg-blue-500/10 transition-colors">
                                <Share2 className="h-4 w-4" />
                            </div>
                        </button>
                    </div>
                </div>

                {showComments && firestoreId && (
                    <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                        <CommentSection postId={firestoreId} />
                    </div>
                )}
            </div>
        </article>
    );
}

