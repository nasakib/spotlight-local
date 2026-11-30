
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import type {
  TribeData,
  TribeControlBoardData,
  TribeDirectiveKey,
  UserSearchResult,
} from '@/services/server/social';
import { getTribePostsAction } from '@/app/pulse/actions/posts';
import { Post } from '@/lib/types';
import { PostCard } from '@/features/pulse/components/post-card';
import { CreatePost } from '@/features/pulse/components/create-post';
import Chat from '@/components/chat';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Users, Shield, Tag, FileText, Loader2, Zap, GalleryVerticalEnd, MessageCircleMore, Vote, UserPlus2, Crown, Sparkles, EyeOff, Bot, Ban } from 'lucide-react';
import { RichTextParser } from '@/components/rich-text-parser';
import { getTribeThreadAction } from '@/app/messages/actions';
import { Button } from '@/components/ui/button';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { sponsorItemAction } from '@/app/actions/sponsor';
import { COLLECTIONS } from '@/lib/collections';
import { useToast } from '@/shared/hooks/use-toast';
import { cn } from '@/shared/utils';
import { Input } from '@/components/ui/input';
import {
  getTribeControlBoardAction,
  addTribeCoCreatorAction,
  voteOnTribeDirectiveAction,
  vetoTribeDirectiveAction,
} from '@/app/tribes/actions';
import { searchUsersAction } from '@/app/pulse/actions/search';

function getDirectiveIcon(directive: TribeDirectiveKey) {
  return directive === 'isHidden' ? EyeOff : Bot;
}

function getDirectiveActionLabel(directive: TribeDirectiveKey, nextValue: boolean): string {
  if (directive === 'isHidden') {
    return nextValue ? 'Propose Hide Tribe' : 'Propose Public Tribe';
  }
  return nextValue ? 'Propose AI On' : 'Propose AI Off';
}

export default function TribePageClient({ initialTribe }: { initialTribe: TribeData }) {
  const [activeTab, setActiveTab] = useState('pulse');
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [chatThreadId, setChatThreadId] = useState<string | null>(null);
  const [isSponsoringTribe, setIsSponsoringTribe] = useState(false);
  const [tribe, setTribe] = useState(initialTribe);
  const [controlBoard, setControlBoard] = useState<TribeControlBoardData | null>(null);
  const [isLoadingBoard, setIsLoadingBoard] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [directiveBusyKey, setDirectiveBusyKey] = useState<string | null>(null);
  const [coCreatorQuery, setCoCreatorQuery] = useState('');
  const [coCreatorResults, setCoCreatorResults] = useState<UserSearchResult[]>([]);
  const [isSearchingCoCreators, setIsSearchingCoCreators] = useState(false);
  const [addingCoCreatorId, setAddingCoCreatorId] = useState<string | null>(null);
  
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const activeActorId = activeActor?.id;
  const { toast } = useToast();
  const { user: firebaseUser } = useUser();

  const isUserActor = activeActor?.type === 'USER';
  const isCreator = isUserActor && activeActorId === tribe.creatorId;
  const isCoCreator = isUserActor && !!activeActorId && !!controlBoard?.coCreatorIds.includes(activeActorId);

  const mediaPosts = useMemo(
    () => posts.filter((post) => (post.mediaUrls?.length || 0) > 0),
    [posts]
  );

  const creatorCredit = useMemo(() => {
    if (controlBoard?.creator.username) return `@${controlBoard.creator.username}`;
    return controlBoard?.creator.name || 'Tribe Creator';
  }, [controlBoard]);

  const syncTribeFromBoard = (board: TribeControlBoardData) => {
    const hiddenDirective = board.directives.find((item) => item.directive === 'isHidden');
    const aiDirective = board.directives.find((item) => item.directive === 'isAiEnabled');
    setTribe((prev) => ({
      ...prev,
      isHidden: hiddenDirective?.effectiveValue ?? prev.isHidden ?? false,
      isAiEnabled: aiDirective?.effectiveValue ?? prev.isAiEnabled ?? true,
      coCreatorIds: board.coCreatorIds,
    }));
  };

  const refreshPosts = async () => {
    const postsRes = await getTribePostsAction(initialTribe.id);
    if (postsRes.posts) setPosts(postsRes.posts);
  };

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setIsLoadingPosts(true);
      setIsLoadingBoard(true);
      setBoardError(null);
      try {
        const [postsRes, threadRes, boardRes] = await Promise.all([
          getTribePostsAction(initialTribe.id),
          getTribeThreadAction(initialTribe.id, initialTribe.name),
          getTribeControlBoardAction(initialTribe.id),
        ]);

        if (isMounted) {
          if (postsRes.posts) setPosts(postsRes.posts);
          if (threadRes.thread) setChatThreadId(threadRes.thread.id);
          if (boardRes.board) {
            setControlBoard(boardRes.board);
            syncTribeFromBoard(boardRes.board);
          } else {
            setBoardError(boardRes.error || 'Unable to load creator control board.');
          }
        }
      } catch (error) {
        console.error("Failed to load tribe data", error);
      } finally {
        if (isMounted) {
          setIsLoadingPosts(false);
          setIsLoadingBoard(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [initialTribe.id, initialTribe.name]);

  useEffect(() => {
    if (!isCreator) {
      setCoCreatorResults([]);
      return;
    }

    const term = coCreatorQuery.trim();
    if (term.length < 2) {
      setCoCreatorResults([]);
      return;
    }

    let active = true;
    const timeout = window.setTimeout(async () => {
      setIsSearchingCoCreators(true);
      try {
        const res = await searchUsersAction(term);
        if (!active) return;
        const excludedIds = new Set<string>([
          tribe.creatorId,
          ...(controlBoard?.coCreatorIds || []),
        ]);
        const filtered = (res.users || []).filter((candidate) => !excludedIds.has(candidate.id));
        setCoCreatorResults(filtered.slice(0, 6));
      } finally {
        if (active) setIsSearchingCoCreators(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [coCreatorQuery, isCreator, controlBoard?.coCreatorIds, tribe.creatorId]);

  const handlePostCreated = async () => {
    await refreshPosts();
  };

  const handleSponsorTribe = async () => {
    if (!tribe.id || !activeActor) return;
    if (!window.confirm('Sponsor this tribe for 100 credits?')) return;

    setIsSponsoringTribe(true);
    const idToken = await firebaseUser!.getIdToken();
    const res = await sponsorItemAction(idToken, activeActor.id, activeActor.type, COLLECTIONS.TRIBES, tribe.id);
    if (res.success) {
        toast({ title: 'Tribe Sponsored!', description: res.message });
        setTribe(prev => ({ ...prev, isSponsored: true }));
    } else {
        toast({ title: 'Sponsorship Failed', description: res.message, variant: 'destructive' });
    }
    setIsSponsoringTribe(false);
  };

  const handleAddCoCreator = async (candidateId: string) => {
    if (!isCreator || !activeActorId) return;
    setAddingCoCreatorId(candidateId);

    const idToken = await firebaseUser!.getIdToken();
    const res = await addTribeCoCreatorAction(idToken, tribe.id, activeActorId, candidateId);
    if (res.board) {
      setControlBoard(res.board);
      syncTribeFromBoard(res.board);
      setCoCreatorQuery('');
      setCoCreatorResults([]);
      toast({ title: 'Co-creator added', description: 'Governance quorum updated successfully.' });
    } else {
      toast({ title: 'Unable to add co-creator', description: res.error, variant: 'destructive' });
    }

    setAddingCoCreatorId(null);
  };

  const handleDirectiveVote = async (directive: TribeDirectiveKey, proposedValue: boolean) => {
    if (!activeActorId || !isUserActor) return;
    setDirectiveBusyKey(`${directive}-vote`);

    const idToken = await firebaseUser!.getIdToken();
    const res = await voteOnTribeDirectiveAction(idToken, tribe.id, activeActorId, directive, proposedValue);
    if (res.board) {
      setControlBoard(res.board);
      syncTribeFromBoard(res.board);
      toast({ title: 'Directive updated', description: 'Your governance action has been recorded.' });
    } else {
      toast({ title: 'Vote failed', description: res.error, variant: 'destructive' });
    }

    setDirectiveBusyKey(null);
  };

  const handleDirectiveVeto = async (directive: TribeDirectiveKey) => {
    if (!isCreator || !activeActorId) return;
    if (!window.confirm('Apply creator veto to this proposal?')) return;

    setDirectiveBusyKey(`${directive}-veto`);
    const idToken = await firebaseUser!.getIdToken();
    const res = await vetoTribeDirectiveAction(idToken, tribe.id, activeActorId, directive);
    if (res.board) {
      setControlBoard(res.board);
      syncTribeFromBoard(res.board);
      toast({ title: 'Directive vetoed', description: 'The proposal has been vetoed by creator action.' });
    } else {
      toast({ title: 'Veto failed', description: res.error, variant: 'destructive' });
    }
    setDirectiveBusyKey(null);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      {/* HEADER */}
      <div className={cn(
        "relative overflow-hidden rounded-[2rem] border p-6 shadow-xl transition-all duration-500 md:p-8",
        tribe.isSponsored 
            ? "bg-gradient-to-br from-primary/10 via-card to-card border-primary/30 ring-1 ring-primary/20" 
            : "bg-card border-border/40"
      )}>
        {tribe.isSponsored && (
            <div className="absolute top-4 right-8 flex items-center gap-2">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] bg-primary/10 px-3 py-1 rounded-full border border-primary/20 shadow-sm">Featured</span>
                <Zap className="h-4 w-4 text-primary fill-primary animate-pulse" />
            </div>
        )}
        
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-foreground flex items-center gap-3">
              {tribe.name}
            </h1>
            <p className="mt-4 max-w-2xl text-lg font-medium leading-relaxed text-muted-foreground">
              <RichTextParser text={tribe.description || 'No description provided.'} />
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-primary">
              <Crown className="h-3.5 w-3.5" />
              Creator Credit: {creatorCredit}
            </div>
          </div>
          <div className="flex flex-col items-end gap-3 shrink-0">
            <span className="flex items-center gap-2 text-sm font-black bg-primary/5 text-primary px-4 py-1.5 rounded-full border border-primary/10">
              <Users className="h-4 w-4 text-primary" /> {tribe.memberCount} members
            </span>
            {tribe.isAnonymous && (
              <span className="bg-muted text-muted-foreground border border-border text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full shrink-0 flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" /> Anonymous
              </span>
            )}
            {activeActor && !tribe.isSponsored && (
                <Button 
                    variant="ghost" 
                    size="sm" 
                onClick={handleSponsorTribe} 
                disabled={isSponsoringTribe}
                    className="mt-2 text-primary hover:bg-primary/10 font-black uppercase tracking-wider text-[10px] h-8 rounded-full border border-primary/20"
                >
                {isSponsoringTribe ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Zap className="h-3.5 w-3.5 mr-1.5" />}
                    Sponsor
                </Button>
            )}
          </div>
        </div>

        {tribe.tags && tribe.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-6">
            {tribe.tags.map(tag => (
              <span key={tag} className="text-[11px] bg-primary/5 text-primary/70 px-3 py-1 rounded-lg flex items-center gap-1.5 font-bold border border-primary/5 hover:border-primary/20 transition-colors">
                <Tag className="h-3 w-3" /> {tag}
              </span>
            ))}
          </div>
        )}

        {tribe.rules && (
          <div className="mt-6 p-4 bg-muted rounded-2xl border border-border/20 text-sm text-muted-foreground ">
            <span className="font-black flex items-center gap-2 mb-2 text-foreground uppercase tracking-widest text-[10px]">
              <FileText className="h-4 w-4 text-primary/40" /> Rules & Ethics
            </span>
            <p className="italic font-medium leading-relaxed">{tribe.rules}</p>
          </div>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/40 bg-background px-4 py-3">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/70">Tribe Pulse</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{posts.length} posts indexed</p>
          </div>
          <div className="rounded-xl border border-border/40 bg-background px-4 py-3">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/70">Media Vault</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{mediaPosts.length} media-rich posts</p>
          </div>
          <div className="rounded-xl border border-border/40 bg-background px-4 py-3">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/70">Governance Quorum</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {controlBoard ? `${controlBoard.requiredVotes} votes to pass` : 'Loading quorum...'}
            </p>
          </div>
        </div>
      </div>

      {/* TABS */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-6 grid h-auto w-full grid-cols-2 gap-1 rounded-2xl border border-border/40 bg-muted p-1 md:h-14 md:grid-cols-4">
          <TabsTrigger value="pulse" className="rounded-xl text-xs font-black uppercase tracking-widest transition-all data-[state=active]:bg-background data-[state=active]:shadow-lg md:text-base">Pulse</TabsTrigger>
          <TabsTrigger value="media" className="rounded-xl text-xs font-black uppercase tracking-widest transition-all data-[state=active]:bg-background data-[state=active]:shadow-lg md:text-base">Media</TabsTrigger>
          <TabsTrigger value="chat" className="rounded-xl text-xs font-black uppercase tracking-widest transition-all data-[state=active]:bg-background data-[state=active]:shadow-lg md:text-base">Live Chat</TabsTrigger>
          <TabsTrigger value="control" className="rounded-xl text-xs font-black uppercase tracking-widest transition-all data-[state=active]:bg-background data-[state=active]:shadow-lg md:text-base">Control Board</TabsTrigger>
        </TabsList>

        <TabsContent value="pulse" className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 outline-none">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary/90">
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              Creator-curated tribe pulse by {creatorCredit}. Sponsor standout posts directly in each card.
            </span>
          </div>
          <CreatePost onPostCreated={handlePostCreated} tribeId={tribe.id} />
          
          <div className="space-y-6">
            {isLoadingPosts ? (
              <div className="flex justify-center p-12">
                <Loader2 className="h-10 w-10 animate-spin text-primary/20" />
              </div>
            ) : posts.length === 0 ? (
              <div className="text-center py-20 bg-muted rounded-[2.5rem] border-2 border-dashed border-border/40">
                <p className="text-muted-foreground font-bold tracking-tight">No posts in this tribe yet. Start the conversation!</p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onVote={() => {}}
                  onRepost={() => {}}
                  onFollow={() => {}}
                />
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="media" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500 outline-none">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary/90">
            <span className="inline-flex items-center gap-2">
              <GalleryVerticalEnd className="h-4 w-4" />
              Media stream for {tribe.name}. Every post remains attributed to {creatorCredit} and can still be sponsored.
            </span>
          </div>

          {isLoadingPosts ? (
            <div className="flex justify-center p-12">
              <Loader2 className="h-10 w-10 animate-spin text-primary/20" />
            </div>
          ) : mediaPosts.length === 0 ? (
            <div className="rounded-[2rem] border-2 border-dashed border-border/40 bg-muted py-16 text-center">
              <p className="font-bold tracking-tight text-muted-foreground">No media pulses yet. Upload photos, clips, or audio to populate this vault.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {mediaPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onVote={() => {}}
                  onRepost={() => {}}
                  onFollow={() => {}}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="chat" className="animate-in fade-in slide-in-from-bottom-2 duration-500 outline-none">
          <div className="mb-4 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary/90">
            <span className="inline-flex items-center gap-2">
              <MessageCircleMore className="h-4 w-4" />
              Real-time room for {tribe.name} coordinated by {creatorCredit}.
            </span>
          </div>
          <div className="h-[70vh] border rounded-[2rem] overflow-hidden shadow-2xl bg-card border-border/40">
            <Chat 
              threadId={chatThreadId || `tribe_${tribe.id}`} 
              title={`${tribe.name} Live Chat`} 
            />
          </div>
        </TabsContent>

        <TabsContent value="control" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500 outline-none">
          {isLoadingBoard ? (
            <div className="flex justify-center rounded-2xl border border-border/40 bg-card p-10">
              <Loader2 className="h-8 w-8 animate-spin text-primary/30" />
            </div>
          ) : boardError ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              {boardError}
            </div>
          ) : controlBoard ? (
            <>
              <div className="rounded-2xl border border-border/40 bg-card p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Creator Control Board</p>
                    <h2 className="text-xl font-black tracking-tight text-foreground">Governance + Co-Creators</h2>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-primary">
                    <Vote className="h-3.5 w-3.5" />
                    {controlBoard.requiredVotes} votes required
                  </span>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/80">Creator</p>
                    <p className="mt-1 text-sm font-bold text-foreground">{controlBoard.creator.name}</p>
                    <p className="text-xs text-muted-foreground">{controlBoard.creator.username ? `@${controlBoard.creator.username}` : 'No public username'}</p>
                  </div>
                  <div className="rounded-xl border border-border/40 bg-background p-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/80">Co-Creators</p>
                    {controlBoard.coCreators.length === 0 ? (
                      <p className="mt-1 text-sm text-muted-foreground">No co-creators yet.</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {controlBoard.coCreators.map((coCreator) => (
                          <span key={coCreator.id} className="rounded-full border border-border/60 bg-muted px-3 py-1 text-xs font-semibold text-foreground">
                            {coCreator.name}
                            {coCreator.username ? ` · @${coCreator.username}` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {isCreator && (
                  <div className="mt-4 rounded-xl border border-border/40 bg-background p-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/80">Add Co-Creators</p>
                    <div className="mt-2 flex flex-col gap-3">
                      <Input
                        value={coCreatorQuery}
                        onChange={(event) => setCoCreatorQuery(event.target.value)}
                        placeholder="Search by name or @username"
                        className="h-10 rounded-xl"
                      />
                      {isSearchingCoCreators ? (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Searching users...
                        </div>
                      ) : coCreatorResults.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {coCreatorResults.map((candidate) => (
                            <button
                              key={candidate.id}
                              type="button"
                              onClick={() => handleAddCoCreator(candidate.id)}
                              disabled={addingCoCreatorId === candidate.id}
                              className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary/15 disabled:opacity-60"
                            >
                              {addingCoCreatorId === candidate.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <UserPlus2 className="h-3.5 w-3.5" />
                              )}
                              {candidate.name}
                              {candidate.username ? ` · @${candidate.username}` : ''}
                            </button>
                          ))}
                        </div>
                      ) : coCreatorQuery.trim().length >= 2 ? (
                        <p className="text-xs text-muted-foreground">No eligible users found for co-creator promotion.</p>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {controlBoard.directives.map((directive) => {
                  const Icon = getDirectiveIcon(directive.directive);
                  const proposal = directive.proposal;
                  const hasVoted = !!activeActorId && !!proposal?.voterIds.includes(activeActorId);
                  const canVotePending = isCoCreator && proposal?.status === 'pending' && !hasVoted;
                  const nextValue = !directive.effectiveValue;
                  const voteProgress = proposal
                    ? Math.min((proposal.voterIds.length / Math.max(proposal.requiredVotes, 1)) * 100, 100)
                    : 0;

                  return (
                    <div
                      key={directive.directive}
                      className={cn(
                        'rounded-2xl border border-border/40 bg-card p-5 transition-opacity',
                        hasVoted && proposal?.status === 'pending' && 'opacity-70'
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-primary/80">
                            <Icon className="h-4 w-4" />
                            {directive.label}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">{directive.description}</p>
                        </div>
                        <span className={cn(
                          'inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em]',
                          directive.effectiveValue
                            ? 'border-primary/25 bg-primary/10 text-primary'
                            : 'border-border/60 bg-muted text-muted-foreground'
                        )}>
                          Current: {directive.effectiveValue ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>

                      {proposal ? (
                        <div className="mt-4 rounded-xl border border-border/40 bg-background p-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs font-semibold text-foreground">
                              Proposal: set to <span className="font-black">{proposal.proposedValue ? 'Enabled' : 'Disabled'}</span>
                            </p>
                            <span className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.16em]',
                              proposal.status === 'pending' && 'bg-amber-500/10 text-amber-400 border border-amber-500/30',
                              proposal.status === 'applied' && 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30',
                              proposal.status === 'vetoed' && 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                            )}>
                              {proposal.status}
                            </span>
                          </div>

                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                              <span>{proposal.voterIds.length}/{proposal.requiredVotes} votes</span>
                              <span>{proposal.remainingVotes} remaining</span>
                            </div>
                            <div className="h-2 rounded-full bg-muted">
                              <div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${voteProgress}%` }} />
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            {proposal.votes.length === 0 ? (
                              <span className="text-xs text-muted-foreground">No co-creator votes yet.</span>
                            ) : (
                              proposal.votes.map((vote) => (
                                <span
                                  key={`${proposal.directive}-${vote.userId}`}
                                  className="rounded-full border border-border/60 bg-muted px-3 py-1 text-[11px] font-semibold text-foreground"
                                >
                                  {vote.name}
                                </span>
                              ))
                            )}
                          </div>

                          <div className="mt-4 flex flex-wrap gap-2">
                            {canVotePending && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleDirectiveVote(directive.directive, proposal.proposedValue)}
                                disabled={directiveBusyKey === `${directive.directive}-vote`}
                                className="rounded-full text-xs font-black uppercase tracking-[0.14em]"
                              >
                                {directiveBusyKey === `${directive.directive}-vote` ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Vote className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Cast Vote
                              </Button>
                            )}
                            {hasVoted && proposal.status === 'pending' && (
                              <span className="inline-flex items-center rounded-full border border-border/60 bg-muted px-3 py-1 text-[11px] font-bold text-muted-foreground">
                                Vote submitted · awaiting quorum
                              </span>
                            )}
                            {isCreator && proposal.status === 'pending' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleDirectiveVeto(directive.directive)}
                                disabled={directiveBusyKey === `${directive.directive}-veto`}
                                className="rounded-full text-xs font-black uppercase tracking-[0.14em]"
                              >
                                {directiveBusyKey === `${directive.directive}-veto` ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Ban className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Creator Veto
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {(isCreator || isCoCreator) && (!proposal || proposal.status !== 'pending') && (
                        <div className="mt-4">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleDirectiveVote(directive.directive, nextValue)}
                            disabled={directiveBusyKey === `${directive.directive}-vote`}
                            className="rounded-full text-xs font-black uppercase tracking-[0.14em]"
                          >
                            {directiveBusyKey === `${directive.directive}-vote` ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Vote className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {getDirectiveActionLabel(directive.directive, nextValue)}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-border/40 bg-card p-4 text-sm text-muted-foreground">
              Control board unavailable.
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
