
'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { getPlanDetails, joinPublicPlan, recordPlanViewAction, getPlanAnalyticsAction } from './actions';
import type { PublicPlan, PublicPlanParticipant, PlanView } from '@/lib/types';
import { optimizePlanRouteAction } from '@/features/planner/server/actions';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { Users, UserPlus, MapPin, MessageCircle, Info, Share2, Zap, Loader2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import PlanChat from '@/components/plan-chat';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { sponsorItemAction } from '@/app/actions/sponsor';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { COLLECTIONS } from '@/lib/collections';
import { cn } from '@/shared/utils';
import { decryptMessageContent, isEncryptedContent } from '@/shared/utils/message-crypto';
import { useGuestActionGuard } from '@/shared/hooks/use-guest-action-guard';

export default function SharedPlanPage() {
  const params = useParams();
  const planId = params?.planId as string;
  
  const [plan, setPlan] = useState<PublicPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user, loading: authLoading } = useUser();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const { toast } = useToast();
  const router = useRouter();
  const { requireMember, guestDialog } = useGuestActionGuard();
  const [isSponsoring, setIsSponsoring] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [isOptimizingRoute, setIsOptimizingRoute] = useState(false);

  useEffect(() => {
    const fetchPlan = async (id: string) => {
      if (!id) return;
      setLoading(true);
      setError(null);
      const { plan: fetchedPlan, error: fetchError } = await getPlanDetails(id);
      if (fetchError) {
        setError(fetchError || 'Could not find the requested plan.');
        toast({ title: 'Error', description: fetchError || 'Could not find the requested plan.', variant: 'destructive' });
      }
      setPlan(fetchedPlan || null);
      setLoading(false);
    };

    if (planId) {
      fetchPlan(planId);
    }
  }, [planId, toast]);

  // Record plan view on load
  useEffect(() => {
    if (!planId) return;
    const viewKey = `viewed_${planId}`;
    if (sessionStorage.getItem(viewKey)) return;

    const recordView = async () => {
      const isAnonymous = !user || user.isAnonymous;
      await recordPlanViewAction({
        planId,
        isAnonymous,
        viewerId: user ? user.uid : undefined,
        userName: user?.displayName || undefined,
        userPhotoURL: user?.photoURL || undefined,
      });
      sessionStorage.setItem(viewKey, 'true');
    };

    // Wait slightly to ensure auth has settled
    if (!authLoading) {
      recordView();
    }
  }, [planId, user, authLoading]);

  const handleJoinPlan = async () => {
    if (!requireMember({
      title: 'Create an account to join this plan',
      description: 'Guests can preview public plans, but joining, chatting, and RSVP-style attendance tracking require a full account.',
      redirectTo: `/plan/${planId}`,
    })) {
      return;
    }
    if (!user || user.isAnonymous) {
        return;
    }
    if (!plan) return;

    try {
        const participant: PublicPlanParticipant = {
            userId: user.uid,
            userName: user.displayName || 'Anonymous',
            userPhotoURL: user.photoURL,
        };
        const { error } = await joinPublicPlan(plan.id, participant);
        if (error) throw new Error(error);
        
        toast({ title: 'Success!', description: `You have joined "${plan.publicTitle}".` });
        if (planId) {
            const { plan: fetchedPlan, error: fetchError } = await getPlanDetails(planId);
             if (fetchError) {
                setError(fetchError || 'Could not find the requested plan.');
             }
            setPlan(fetchedPlan || null);
        }
    } catch (error: unknown) {
        toast({ title: 'Error', description: error instanceof Error ? error.message : 'An unknown error occurred.', variant: 'destructive' });
    }
  };

  const handleShare = () => {
      const url = window.location.href;
      navigator.clipboard.writeText(url).then(() => {
          toast({ title: "Link Copied!", description: "Plan link copied to your clipboard." });
      }, () => {
          toast({ title: "Error", description: "Failed to copy link.", variant: "destructive"});
      });
  };

  const handleSponsor = async () => {
    if (!planId || !activeActor) return;
    if (!window.confirm('Sponsor this plan for 50 credits?')) return;
    
    setIsSponsoring(true);
    const idToken = await user!.getIdToken();
    const res = await sponsorItemAction(idToken, activeActor.id, activeActor.type, COLLECTIONS.PUBLIC_PLANS, planId);
    if (res.success) {
        toast({ title: 'Plan Sponsored!', description: res.message });
        const { plan: fetchedPlan } = await getPlanDetails(planId);
        if (fetchedPlan) setPlan(fetchedPlan);
    } else {
        toast({ title: 'Sponsorship Failed', description: res.message, variant: 'destructive' });
    }
    setIsSponsoring(false);
  };

  const handleDecrypt = async () => {
      if (!plan) return;
      setIsDecrypting(true);
      try {
          const decryptedTitle = isEncryptedContent(plan.title) ? await decryptMessageContent(plan.title) : plan.title;
          const decryptedPublicTitle = isEncryptedContent(plan.publicTitle) ? await decryptMessageContent(plan.publicTitle) : plan.publicTitle;
          const decryptedSummary = isEncryptedContent(plan.summary) ? await decryptMessageContent(plan.summary) : plan.summary;
          const decryptedActivities = await Promise.all(
              plan.activities.map(async (act) => ({
                  ...act,
                  description: isEncryptedContent(act.description) ? await decryptMessageContent(act.description) : act.description,
                  establishment: act.establishment && isEncryptedContent(act.establishment) ? await decryptMessageContent(act.establishment) : act.establishment,
              }))
          );
          setPlan({
              ...plan,
              title: decryptedTitle,
              publicTitle: decryptedPublicTitle,
              summary: decryptedSummary,
              activities: decryptedActivities,
          });
          toast({ title: 'Plan decrypted successfully!' });
      } catch {
          toast({ title: 'Failed to decrypt plan', variant: 'destructive' });
      }
      setIsDecrypting(false);
  };

  const handleOptimizeRoute = async () => {
    if (!plan) return;
    if (!user) {
      toast({ title: 'Please sign in to optimize this plan.', variant: 'destructive' });
      router.push(`/signin?redirect=/plan/${planId}`);
      return;
    }

    setIsOptimizingRoute(true);
    try {
      const idToken = await user.getIdToken();
      const result = await optimizePlanRouteAction(idToken, plan.activities);
      if (result.error) {
        throw new Error(result.error);
      }

      const optimizedActivities = result.activities;
      if (optimizedActivities) {
        setPlan((currentPlan) => currentPlan ? { ...currentPlan, activities: optimizedActivities } : currentPlan);
        toast({ title: 'Route optimized', description: 'The itinerary was reordered for a cleaner route.' });
      }
    } catch (optimizationError: unknown) {
      toast({
        title: 'Optimization failed',
        description: optimizationError instanceof Error ? optimizationError.message : 'Unable to optimize this route right now.',
        variant: 'destructive',
      });
    } finally {
      setIsOptimizingRoute(false);
    }
  };

  if (loading || authLoading) {
    return (
      <main className="w-full max-w-3xl mx-auto px-4 py-4">
          <PlanSkeleton />
      </main>
    )
  }

  if (error || !plan) {
    return (
        <main className="w-full max-w-3xl mx-auto px-4 py-8 text-center">
          <h1 className="text-2xl font-bold">Plan Not Found</h1>
          <p className="text-muted-foreground">{error || "The plan you are looking for does not exist or has been removed."}</p>
          <Button asChild className="mt-4"><Link href="/">Go Home</Link></Button>
      </main>
    )
  }
  
  const isFull = plan.participants.length >= plan.maxAttendees;
  const isParticipant = user && (plan.participants.some(p => p.userId === user.uid) || plan.proposer.userId === user.uid);
  const isProposer = user && plan.proposer.userId === user.uid;
  const isEncrypted = isEncryptedContent(plan.publicTitle) || isEncryptedContent(plan.title) || isEncryptedContent(plan.summary);

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-4">
      {plan.isSponsored && (
          <div className="mb-8 flex justify-center">
              <div className="inline-flex items-center gap-2 bg-primary/10 text-primary border border-primary/20 px-4 py-1.5 rounded-full shadow-lg shadow-primary/5 animate-bounce">
                  <Zap className="h-4 w-4 fill-primary" />
                  <span className="text-sm font-black uppercase tracking-widest">Featured Plan</span>
                  <Zap className="h-4 w-4 fill-primary" />
              </div>
          </div>
      )}

      <header className="text-center mb-10">
        <p className="text-lg text-primary font-bold tracking-tight mb-2 uppercase italic">You&apos;re invited to a plan!</p>
        <h1 className="text-4xl md:text-6xl font-black tracking-tighter leading-none mb-6">
          {plan.publicTitle}
        </h1>
         <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <Avatar className="h-12 w-12 shrink-0 ring-2 ring-primary/20 shadow-lg transition-transform hover:scale-110 duration-300">
                <AvatarImage src={plan.proposer.userPhotoURL ?? undefined} alt={plan.proposer.userName} />
                <AvatarFallback>{plan.proposer.userName.charAt(0)}</AvatarFallback>
            </Avatar>
          <div className="min-w-0 text-left">
            <p className="font-black text-lg leading-none mb-1 break-words">{plan.proposer.userName}</p>
                <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
                  {plan.createdAt ? formatDistanceToNow(new Date(plan.createdAt), { addSuffix: true }) : ''}
                </p>
            </div>
        </div>
      </header>

        {(!user || user.isAnonymous) && (
          <Alert className="mb-8 border-primary/30 bg-primary/5 rounded-[1.5rem] shadow-sm">
              <Info className="h-5 w-5 text-primary" />
              <AlertTitle className="font-bold">You&apos;re viewing as a guest</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                  <Link href={`/signin?redirect=/plan/${planId}`} className="font-black text-primary hover:underline decoration-2">Sign in or create an account</Link> to join this plan, chat with participants, and create your own plans.
              </AlertDescription>
          </Alert>
      )}

      <Card className={cn(
          "flex flex-col animate-fade-in-up rounded-[2.5rem] overflow-hidden transition-all duration-500 border-none shadow-2xl",
          plan.isSponsored ? "bg-gradient-to-b from-primary/10 via-card to-card ring-2 ring-primary/40" : "bg-card shadow-border/10 border border-border/40"
      )}>
          <CardHeader className="p-8 pb-4">
               <CardTitle className="text-3xl font-black tracking-tight mb-2">{plan.title}</CardTitle>
               <CardDescription className="text-lg font-medium leading-relaxed">{plan.summary}</CardDescription>
          </CardHeader>
          <CardContent className="flex-grow p-8 space-y-6">
              {plan.activities.map((activity, index) => (
                  <div key={index} className="flex items-start gap-4 p-4 rounded-2xl bg-muted hover:bg-muted transition-colors border border-transparent hover:border-border/40 group">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground font-black text-sm shrink-0 transition-transform group-hover:rotate-12">
                          {index + 1}
                      </div>
                      <div className="space-y-1">
                         <p className="font-black text-primary/80 uppercase tracking-widest text-xs">{activity.time}</p>
                         <p className="text-lg font-bold leading-snug">{activity.description}</p>
                         {activity.establishment && (
                            <p className="text-muted-foreground font-semibold text-sm flex items-center gap-1.5 mt-2">
                                <MapPin className="h-4 w-4 text-primary/40" /> 
                                {activity.establishment}
                            </p>
                         )}
                      </div>
                  </div>
              ))}
          </CardContent>
          <CardFooter className="flex-col items-stretch gap-6 bg-muted p-8 border-t border-border/40">
              <div className="flex w-full flex-col items-stretch gap-4 lg:flex-row lg:items-center lg:justify-between">
                   <div className="flex w-full items-center justify-center gap-3 bg-background px-4 py-2 rounded-full border border-border/40 sm:w-auto sm:justify-start">
                      <Users className="h-5 w-5 text-primary" />
                      <span className="font-black text-sm tracking-tight">{plan.participants.length} / {plan.maxAttendees} attending</span>
                  </div>
                  
                  <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto lg:flex-wrap lg:justify-end lg:gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleOptimizeRoute}
                      disabled={isOptimizingRoute || plan.activities.length < 2}
                      className="h-10 w-full rounded-full border-border/40 px-4 font-black text-foreground hover:bg-primary/5 lg:w-auto"
                    >
                      {isOptimizingRoute ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                      ✨ Optimize Route
                    </Button>
                    {isEncrypted && (
                        <Button 
                            variant="default" 
                            size="sm" 
                            onClick={handleDecrypt} 
                            disabled={isDecrypting}
                          className="h-10 w-full rounded-full px-4 font-black lg:w-auto"
                        >
                            {isDecrypting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Zap className="h-4 w-4 mr-2" />}
                            Decrypt
                        </Button>
                    )}
                    {activeActor && !plan.isSponsored && (
                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleSponsor} 
                            disabled={isSponsoring}
                          className="h-10 w-full rounded-full border-primary/30 px-4 font-black text-primary hover:bg-primary/5 lg:w-auto"
                        >
                            {isSponsoring ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Zap className="h-4 w-4 mr-2" />}
                            Sponsor
                        </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={handleShare} className="h-10 w-full rounded-full px-4 font-black lg:w-auto">
                      <Share2 className="mr-2 h-4 w-4" />
                      Share
                    </Button>
                    
                    <Dialog>
                        <DialogTrigger asChild>
                            <Button size="sm" variant={isParticipant ? "default" : "outline"} disabled={!isParticipant} className="h-10 w-full rounded-full px-4 font-black lg:w-auto">
                              <MessageCircle className="mr-2 h-4 w-4" />
                              Chat
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-md p-0 overflow-hidden rounded-[2rem]">
                          <DialogHeader className="sr-only">
                            <DialogTitle>Plan Chat</DialogTitle>
                            <DialogDescription>Chat with plan participants</DialogDescription>
                          </DialogHeader>
                          {plan && user && <PlanChat plan={plan} currentUser={user} />}
                        </DialogContent>
                    </Dialog>
                  </div>
              </div>

              <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Guest List:</p>
                    <div className="flex -space-x-3 overflow-hidden">
                        {plan.participants.map(p => (
                            <TooltipProvider key={p.userId}>
                            <Tooltip>
                                <TooltipTrigger>
                                    <Avatar className="h-10 w-10 border-4 border-background transition-transform hover:scale-110 hover:z-20">
                                        <AvatarImage src={p.userPhotoURL ?? undefined} />
                                        <AvatarFallback className="font-bold">{p.userName.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                </TooltipTrigger>
                                <TooltipContent className="font-bold"><p>{p.userName}</p></TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        ))}
                    </div>
                  </div>

                  <Button 
                    onClick={handleJoinPlan} 
                    disabled={isFull || !!isParticipant}
                    className="w-full py-8 text-xl font-black rounded-[1.5rem] shadow-xl shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95 active:animate-bounce-pop"
                  >
                    <UserPlus className="mr-3 h-6 w-6" />
                    {isParticipant ? "YOU'RE IN!" : (isFull ? 'PLAN FULL' : 'JOIN THE PLAN')}
                  </Button>
              </div>
          </CardFooter>
      </Card>

      {isProposer && (
        <PlanAnalyticsSection planId={plan.id} />
      )}
      {guestDialog}
    </div>
  );
}

function PlanAnalyticsSection({ planId }: { planId: string }) {
  const [views, setViews] = useState<PlanView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAnalytics = async () => {
      setLoading(true);
      try {
        let proposerLat, proposerLng;
        // Try to get proposer location to calculate distances
        try {
          const res = await fetch('https://get.geojs.io/v1/ip/geo.json');
          if (res.ok) {
            const data = await res.json();
            proposerLat = parseFloat(data.latitude);
            proposerLng = parseFloat(data.longitude);
          }
        } catch (e) {
          console.error('Could not get proposer location', e);
        }

        const res = await getPlanAnalyticsAction(planId, proposerLat, proposerLng);
        if (res.error) throw new Error(res.error);
        setViews(res.views || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load analytics.');
      }
      setLoading(false);
    };
    fetchAnalytics();
  }, [planId]);

  return (
    <Card className="mt-8 animate-fade-in-up rounded-[2.5rem] border-none shadow-xl bg-card">
      <CardHeader className="p-8 pb-4">
        <CardTitle className="text-2xl font-black flex items-center gap-2">
          <Zap className="h-5 w-5 text-primary" /> Plan Analytics
        </CardTitle>
        <CardDescription>See who has viewed your plan</CardDescription>
      </CardHeader>
      <CardContent className="p-8 pt-0">
        {loading ? (
          <div className="flex justify-center p-4"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : views.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center">No views recorded yet.</p>
        ) : (
          <div className="space-y-4">
            <div className="text-sm font-bold text-primary">{views.length} Total Unique Viewers</div>
            <div className="space-y-3">
              {views.map((view) => (
                <div key={view.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/50">
                  <div className="flex items-center gap-3">
                    {view.isAnonymous ? (
                      <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center shrink-0">
                        <Users className="h-5 w-5 text-secondary-foreground" />
                      </div>
                    ) : (
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarImage src={view.userPhotoURL ?? undefined} />
                        <AvatarFallback>{view.userName?.charAt(0) || 'U'}</AvatarFallback>
                      </Avatar>
                    )}
                    <div>
                      <p className="font-bold text-sm">
                        {view.isAnonymous ? 'Anonymous Viewer' : view.userName || 'Unknown User'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {view.viewedAt ? formatDistanceToNow(new Date(view.viewedAt), { addSuffix: true }) : ''}
                      </p>
                    </div>
                  </div>
                  {view.isAnonymous && view.approxDistanceMiles !== undefined && (
                    <div className="text-xs font-black bg-primary/10 text-primary px-3 py-1 rounded-full whitespace-nowrap">
                      ~{view.approxDistanceMiles} mi away
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}


function PlanSkeleton() {
    return (
      <>
        <header className="text-center mb-10 space-y-4">
            <Skeleton className="h-6 w-48 mx-auto" />
            <Skeleton className="h-12 w-3/4 mx-auto" />
            <div className="flex items-center justify-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
        </header>
        <Card className="rounded-[2.5rem]">
            <CardHeader className="p-8">
                <Skeleton className="h-10 w-3/4" />
                <Skeleton className="h-6 w-full mt-2" />
            </CardHeader>
            <CardContent className="p-8 space-y-4">
                 {[...Array(3)].map((_, index) => (
                    <div key={index} className="flex items-start gap-4">
                        <Skeleton className="h-8 w-8 rounded-xl" />
                        <div className="space-y-2 flex-1">
                           <Skeleton className="h-4 w-1/4" />
                           <Skeleton className="h-6 w-full" />
                        </div>
                    </div>
                ))}
            </CardContent>
            <CardFooter className="p-8">
                 <Skeleton className="h-16 w-full rounded-[1.5rem]" />
            </CardFooter>
        </Card>
      </>
    );
}
