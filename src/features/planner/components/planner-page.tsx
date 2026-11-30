
'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import type { DailyPlan, DailyPlanInput } from '@/lib/types';
import { useToast } from '@/shared/hooks/use-toast';
import { Icons } from '@/components/icons';
import { MapPin, Sparkles, Wand2, Download, Info, Share2, PlusCircle, Cloud, DollarSign, Bookmark, ChevronDown, Calendar as CalIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { createCalendarEvent, proposePublicPlanAction, generateDailyPlan, getPrefillData } from '@/features/planner/server/actions';
import { savePlanAction } from '@/app/saved-plans/actions';
import { useUser } from '@/shared/providers/firebase/provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useWeather } from '@/shared/providers/weather';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';

// Zod schema for the "Propose Plan" form.
const ProposePlanFormSchema = z.object({
  publicTitle: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  maxAttendees: z.coerce.number().min(2, { message: 'Must allow at least 2 attendees.' }).max(50, { message: 'Cannot exceed 50 attendees.' }),
});


export default function PlannerPageContent() {
  const { user } = useUser();
  const router = useRouter();
  const { weather } = useWeather();
  const [formData, setFormData] = useState<Omit<DailyPlanInput, 'userId'>>({
    location: '',
    interests: '',
    timeOfDay: 'full day',
    budget: undefined,
  });
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const { toast } = useToast();
  const [proposeDialogOpen, setProposeDialogOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Populates the location field with the user's nearest city.
  // IMPORTANT: this only fills the input — it does NOT trigger plan generation.
  // The user must still click "Generate My Personalized Plan" themselves.
  const handleUseNearestCity = async () => {
    if (isLocating || isGenerating) return;
    setIsLocating(true);
    try {
      const response = await fetch('/api/ip-location', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Could not determine your nearest city.');
      }
      const data = (await response.json()) as { location?: string };
      const label = typeof data.location === 'string' ? data.location.trim() : '';
      if (!label) {
        throw new Error('No city was returned for your location.');
      }
      // Use just the city portion (everything before the first comma) so the
      // planner input stays short and human-friendly.
      const city = label.split(',')[0]?.trim() || label;
      setFormData(prev => ({ ...prev, location: city }));
      try {
        localStorage.setItem('userLocation', city);
      } catch {
        // localStorage may be unavailable (private mode); non-fatal.
      }
      toast({
        title: 'Nearest city set',
        description: `Using ${city}. Tap "Generate My Personalized Plan" when you're ready.`,
      });
    } catch (err) {
      toast({
        title: 'Location unavailable',
        description: err instanceof Error ? err.message : 'Please enter your location manually.',
        variant: 'destructive',
      });
    } finally {
      setIsLocating(false);
    }
  };

  const createIdempotencyKey = () =>
    (typeof window !== "undefined" && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : Math.random().toString(36).slice(2));

  const { run: runGeneratePlan, isLoading: isGenerating } = useAsyncFlow(async () => {
    if (!user) {
      throw new Error('Authentication Required');
    }

    setPlan(null);
    const input: DailyPlanInput = {
      ...formData,
      userId: user.uid,
      budget: formData.budget || undefined,
    };

    const { plan: generatedPlan, error } = await generateDailyPlan(input, {
      idempotencyKey: createIdempotencyKey(),
    });

    if (error || !generatedPlan) {
      throw new Error(error || 'The AI failed to create a plan. Please try again.');
    }

    setPlan(generatedPlan);

    // Pre-cache plan data for offline access
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await caches.open('spotlight-plans-v1');
        await cache.put(
          new Request('/api/cached-plan-today'),
          new Response(JSON.stringify(generatedPlan), {
            headers: { 'Content-Type': 'application/json' }
          })
        );
      } catch {
        // Silently fail — caching is best-effort
      }
    }
  }, {
    onError: (error) => {
      toast({
        title: 'Error Generating Plan',
        description: error.message,
        variant: 'destructive',
      });
    }
  });

  const { run: runProposePlan, isLoading: isProposing } = useAsyncFlow(
    async (values: z.infer<typeof ProposePlanFormSchema>) => {
      if (!plan || !user) {
        throw new Error('Generate a plan before proposing it.');
      }

      const result = await proposePublicPlanAction(
        {
          plan,
          user,
          ...values,
        },
        { idempotencyKey: createIdempotencyKey() }
      );

      if (result.error || !result.planId) {
        throw new Error(result.error || 'An unknown error occurred.');
      }

      toast({
        title: 'Plan Proposed!',
        description: 'Your plan is now visible to the tribe.',
      });
      setProposeDialogOpen(false);
      form.reset();
      router.push(`/plan/${result.planId}`);
    },
    {
      onError: (error) => {
        toast({
          title: 'Error Proposing Plan',
          description: error.message,
          variant: 'destructive',
        });
      },
    }
  );

  const form = useForm<z.infer<typeof ProposePlanFormSchema>>({
    resolver: zodResolver(ProposePlanFormSchema),
    defaultValues: {
      publicTitle: '',
      maxAttendees: 10,
    },
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Restore cached plan for offline access
  useEffect(() => {
    if (!isMounted || plan) return;

    const restoreCachedPlan = async () => {
      if (typeof window === 'undefined' || !('caches' in window)) return;
      try {
        const cache = await caches.open('spotlight-plans-v1');
        const response = await cache.match('/api/cached-plan-today');
        if (response) {
          const cachedPlan = await response.json();
          if (cachedPlan && cachedPlan.title) {
            setPlan(cachedPlan);
          }
        }
      } catch {
        // Cache miss or parse failure — that's fine
      }
    };

    restoreCachedPlan();
  }, [isMounted, plan]);

  useEffect(() => {
    if (!isMounted) return;

    const prefillLocation = async () => {
        const savedLocation = localStorage.getItem('userLocation');
        if (savedLocation) {
            setFormData(prev => ({ ...prev, location: savedLocation }));
        } else if (user) {
            const { location } = await getPrefillData(user.uid);
             if (location) {
                setFormData(prev => ({...prev, location }));
                toast({
                    title: 'Location Pre-filled',
                    description: "We've used the location from one of your saved spots.",
                });
             }
        }
    };
    prefillLocation();
  }, [user, toast, isMounted]);


  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleBudgetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const budgetValue = value === '' ? undefined : parseInt(value, 10);
    if (budgetValue !== undefined && (isNaN(budgetValue) || budgetValue < 0)) {
        return;
    }
    setFormData(prev => ({...prev, budget: budgetValue}));
  }

  // Handles form submission to generate a new plan.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast({
        title: 'Authentication Required',
        description: 'Please sign in to use the AI Daily Planner.',
        variant: 'destructive',
      });
      router.push('/signin?redirect=/planner');
      return;
    }
    if (!formData.location || !formData.interests) {
      toast({
        title: 'Missing Information',
        description: 'Please provide your location and interests.',
        variant: 'destructive',
      });
      return;
    }
    void runGeneratePlan();
  };

  // Creates and downloads an .ics calendar file from the generated plan.
   const handleAddToCalendar = async () => {
    if (!plan) return;

    const { error, event } = await createCalendarEvent(plan);

    if (error || !event) {
      toast({
        title: 'Error Creating Calendar File',
        description: error || 'An unknown error occurred.',
        variant: 'destructive',
      });
      return;
    }

    const blob = new Blob([event], { type: 'text/calendar;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'daily-plan.ics');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

     toast({
        title: 'Calendar File Created!',
        description: 'Your daily plan has been downloaded as an .ics file.',
      });
  };

  const handleGoogleCalendar = () => {
    if (!plan) return;
    const start = new Date();
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: plan.title,
      dates: `${start.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}/${end.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
      details: plan.activities.map(a => `${a.time}: ${a.description}`).join('\n'),
    });
    window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank');
  };

  const handleOutlookCalendar = () => {
    if (!plan) return;
    const start = new Date();
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    const params = new URLSearchParams({
      rru: 'addevent',
      subject: plan.title,
      startdt: start.toISOString(),
      enddt: end.toISOString(),
      body: plan.activities.map(a => `${a.time}: ${a.description}`).join('\n'),
      path: '/calendar/action/compose',
    });
    window.open(`https://outlook.live.com/calendar/0/action/compose?${params.toString()}`, '_blank');
  };

  const handleSavePlan = async () => {
    if (!plan || !user) return;
    setIsSaving(true);
    const planIdea = {
      title: plan.title,
      description: plan.summary,
      activities: plan.activities.map(
        (a) => `${a.time}: ${a.description}${a.establishment ? ' at ' + a.establishment : ''}`
      ),
    };
    const conditions = {
      location: formData.location,
      budget: formData.budget,
    };
    const { error } = await savePlanAction(user.uid, planIdea, conditions);
    if (error) {
      toast({ title: 'Error Saving Plan', description: error, variant: 'destructive' });
    } else {
      toast({
        title: 'Plan Saved!',
        description: 'Your plan has been saved and will appear in your Calendar.',
      });
    }
    setIsSaving(false);
  };

  // Handles submitting the plan to make it public for the tribe.
  const onProposeSubmit = (values: z.infer<typeof ProposePlanFormSchema>) => {
    if (!plan) {
      toast({
        title: 'Plan Required',
        description: 'Generate a plan before proposing it to the tribe.',
        variant: 'destructive',
      });
      return;
    }
    if (!user) {
      toast({
        title: 'Authentication Required',
        description: 'Please sign in to propose a public plan.',
        variant: 'destructive',
      });
      router.push('/signin?redirect=/planner');
      return;
    }

    void runProposePlan(values);
  };

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
        <header className="text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
            <Wand2 className="h-8 w-8 md:h-10 md:w-10" />
            AI Daily Planner
          </h1>
          <p className="mt-3 text-md md:text-lg text-muted-foreground">
            Let our AI craft the perfect day for you. Your saved spots help us personalize your recommendations!
          </p>
        </header>
        
        {!user && (
            <Alert className="mb-8 border-primary/50 text-center">
                <Info className="h-4 w-4" />
                <AlertTitle>Sign In to Unlock the AI Planner</AlertTitle>
                <AlertDescription>
                   This powerful feature uses AI to create personalized itineraries based on your saved spots and preferences.
                </AlertDescription>
                 <Button asChild className="mt-4">
                    <Link href="/signin?redirect=/planner">Sign In to Create a Plan</Link>
                </Button>
            </Alert>
        )}

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Create Your Plan</CardTitle>
            <CardDescription>Tell us what you&apos;re looking for, and we&apos;ll handle the rest.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="location">Where are you?</Label>
                <div className="flex gap-2">
                  <Input
                    id="location"
                    placeholder="e.g., San Francisco, CA"
                    value={formData.location}
                    onChange={handleInputChange}
                    disabled={isGenerating || !user}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleUseNearestCity}
                    disabled={isGenerating || isLocating || !user}
                    aria-label="Use my nearest city"
                    title="Use my nearest city"
                  >
                    {isLocating ? <Icons.spinner className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                  </Button>
                </div>
                 <p className="text-xs text-muted-foreground">The AI will use this location to find nearby spots and check the weather.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="interests">What are your interests for today?</Label>
                <Textarea
                  id="interests"
                  placeholder="e.g., 'A relaxing day with good coffee and a park', 'Something exciting for a date night', 'Find the best vintage shops...'"
                  value={formData.interests}
                  onChange={handleInputChange}
                  disabled={isGenerating || !user}
                />
                <p className="text-xs text-muted-foreground">Describe the vibe, activities, or types of places you&apos;re interested in.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget" className='flex items-center gap-2'>
                    <DollarSign className="h-4 w-4" />
                    Budget Per Person (Optional)
                </Label>
                <Input
                    id="budget"
                    type="number"
                    placeholder="e.g., 25 for $25"
                    value={formData.budget === undefined ? '' : formData.budget}
                    onChange={handleBudgetChange}
                    disabled={isGenerating || !user}
                />
                <p className="text-xs text-muted-foreground">Providing a budget helps the AI suggest places and activities in your price range.</p>
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={isGenerating || !user}>
                {isGenerating ? <Icons.spinner className="mr-2" /> : <Sparkles className="mr-2 h-5 w-5" />}
                Generate My Personalized Plan
              </Button>
            </form>
          </CardContent>
        </Card>

        {isGenerating && <PlanSkeleton />}
        
        {plan && (
          <Card className="animate-fade-in-up">
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3 text-primary animate-fade-in-down">
                        
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-8 w-8" />
                        <CardTitle className="text-3xl">{plan.title}</CardTitle>
                    </div>
                    {weather && (
                         <div className="flex items-center gap-2 text-sm text-muted-foreground pt-1 animate-fade-in-down" style={{ animationDelay: '0.1s' }}>
                            <Cloud className="h-5 w-5" />
                            <span>{weather.temperature}°F, {weather.description}</span>
                        </div>
                    )}
                </div>
              <CardDescription className="pt-2 animate-fade-in-down select-text" style={{ animationDelay: '0.2s', animationFillMode: 'both' }}>{plan.summary}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {plan.activities.map((activity, index) => (
                <div key={index} className="flex gap-4 animate-fade-in-down" style={{ animationDelay: `${0.3 + index * 0.15}s`, animationFillMode: 'both' }}>
                  <div className="flex flex-col items-center">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
                      {index + 1}
                    </div>
                    {index < plan.activities.length - 1 && (
                      <div className="w-px flex-grow bg-border" />
                    )}
                  </div>
                  <div className="flex-1 pb-6">
                    <p className="font-semibold text-foreground">{activity.time}</p>
                    <p className="text-muted-foreground select-text">{activity.description}</p>
                    {activity.establishment && (
                      <div className="mt-2 flex items-center gap-2 text-sm text-primary">
                        <MapPin className="h-4 w-4" />
                        <span>{activity.establishment}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
             <CardFooter className="flex flex-col sm:flex-row flex-wrap gap-3 w-full animate-fade-in-up" style={{ animationDelay: `${0.4 + plan.activities.length * 0.15}s`, animationFillMode: 'both' }}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="flex-1 sm:flex-none">
                      <Download className="mr-2 h-4 w-4" />
                      Export
                      <ChevronDown className="ml-1.5 h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-52">
                    <DropdownMenuItem onClick={handleAddToCalendar} className="cursor-pointer">
                      <span className="mr-2">🍎</span> Apple Calendar (.ics)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleGoogleCalendar} className="cursor-pointer">
                      <span className="mr-2">📅</span> Google Calendar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleOutlookCalendar} className="cursor-pointer">
                      <span className="mr-2">📧</span> Microsoft Outlook
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/calendar">
                        <CalIcon className="h-3.5 w-3.5 mr-2" />
                        Go to Calendar
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button onClick={handleSavePlan} variant="outline" disabled={isSaving || !user} className="flex-1 sm:flex-none">
                  {isSaving ? <span className="mr-2 animate-spin">⟳</span> : <Bookmark className="mr-2 h-4 w-4" />}
                  Save Plan
                </Button>
                
                <Dialog open={proposeDialogOpen} onOpenChange={setProposeDialogOpen}>
                    <DialogTrigger asChild>
                         <Button disabled={!user} className="flex-1 sm:flex-none w-full sm:w-auto">
                            <Share2 className="mr-2 h-4 w-4" />
                            Share as Public Plan
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Propose a Public Plan</DialogTitle>
                            <DialogDescription>
                                Make this plan available for other tribe members to join via a shareable link.
                            </DialogDescription>
                        </DialogHeader>
                        <Alert variant="destructive">
                            <AlertTitle>Warning</AlertTitle>
                            <AlertDescription>
                                Public plans are visible to everyone. Please do not share sensitive or personally identifiable information.
                            </AlertDescription>
                        </Alert>
                        <form onSubmit={form.handleSubmit(onProposeSubmit)} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="publicTitle">Public Title</Label>
                                <Input id="publicTitle" placeholder="e.g., Afternoon Coffee & Art Tour" {...form.register('publicTitle')} />
                                {form.formState.errors.publicTitle && <p className="text-sm text-destructive">{form.formState.errors.publicTitle.message}</p>}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="maxAttendees">Max Attendees</Label>
                                <Input id="maxAttendees" type="number" {...form.register('maxAttendees')} />
                                {form.formState.errors.maxAttendees && <p className="text-sm text-destructive">{form.formState.errors.maxAttendees.message}</p>}
                            </div>
                            <Button type="submit" disabled={isProposing} className="w-full">
                                {isProposing ? <Icons.spinner className="mr-2" /> : <PlusCircle className="mr-2" />}
                                Make Public & Get Link
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            </CardFooter>
          </Card>
        )}
      </div>
  );
}

function PlanSkeleton() {
    return (
        <Card>
            <CardHeader>
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-4 w-full mt-2" />
            </CardHeader>
            <CardContent className="space-y-6">
                {[...Array(3)].map((_, index) => (
                     <div key={index} className="flex gap-4">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <div className="flex-1 space-y-2">
                           <Skeleton className="h-5 w-1/4" />
                           <Skeleton className="h-4 w-full" />
                           <Skeleton className="h-4 w-5/6" />
                        </div>
                     </div>
                ))}
            </CardContent>
        </Card>
    );
}

