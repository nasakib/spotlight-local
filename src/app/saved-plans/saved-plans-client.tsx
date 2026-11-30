'use client';

import { useEffect, useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { getSavedPlansAction, deleteSavedPlanAction } from './actions';
import type { SavedPlan } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/shared/hooks/use-toast';
import { Trash2, CalendarRange, MapPin, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Info } from 'lucide-react';

export default function SavedPlansClient() {
  const { user } = useUser();
  const { toast } = useToast();
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    getSavedPlansAction(user.uid).then(({ plans: fetched, error }) => {
      if (error) {
        toast({ title: 'Error', description: error, variant: 'destructive' });
      } else {
        setPlans(fetched ?? []);
      }
      setLoading(false);
    });
  }, [user, toast]);

  const handleDelete = async (planId: string) => {
    if (!user) return;
    setDeleting(planId);
    const { error } = await deleteSavedPlanAction(user.uid, planId);
    if (error) {
      toast({ title: 'Error', description: error, variant: 'destructive' });
    } else {
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      toast({ title: 'Plan deleted', description: 'The saved plan has been removed.' });
    }
    setDeleting(null);
  };

  if (!user) {
    return (
      <Alert className="border-primary/50">
        <Info className="h-4 w-4" />
        <AlertTitle>Sign in to view your saved plans</AlertTitle>
        <AlertDescription>
          <Button asChild className="mt-3">
            <Link href="/signin?redirect=/saved-plans">Sign In</Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-full mt-2" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-20 gap-4">
        <Sparkles className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-xl font-semibold">No saved plans yet</h2>
        <p className="text-muted-foreground max-w-sm">
          Generate a plan in the AI Daily Planner and save it here. Saved plans
          automatically appear in your Calendar.
        </p>
        <Button asChild>
          <Link href="/planner">Open AI Planner</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {plans.map((plan) => (
        <Card key={plan.id} className="animate-fade-in-up">
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-lg">{plan.title}</CardTitle>
                {plan.suggestedDate && (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <CalendarRange className="h-3 w-3" />
                    {plan.suggestedDate}
                  </p>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                disabled={deleting === plan.id}
                onClick={() => handleDelete(plan.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <CardDescription>{plan.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {plan.activities.map((activity, i) => (
                <li key={i} className="text-sm text-muted-foreground flex gap-2">
                  <span className="text-primary font-medium shrink-0">{i + 1}.</span>
                  <span>{activity}</span>
                </li>
              ))}
            </ul>
            {plan.conditions?.location && (
              <p className="mt-3 text-xs text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {plan.conditions.location}
                {plan.conditions.budget ? ` · $${plan.conditions.budget}/person` : ''}
              </p>
            )}
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm" asChild>
              <Link href="/calendar">
                <CalendarRange className="mr-2 h-3 w-3" />
                View in Calendar
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

