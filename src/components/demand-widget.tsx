'use client';

import { useUser } from '@/shared/providers/firebase/provider';
import { useEffect, useState } from 'react';
import { getDemandSignalAction, computeDemandSignalAction } from '@/app/business/demand/actions';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/shared/hooks/use-toast';
import { TrendingUp, RefreshCw, Users, AlertCircle, Megaphone } from 'lucide-react';
import type { DemandSignal } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';

export function DemandWidget({ businessId }: { businessId: string }) {
  const { user } = useUser();
  const [signal, setSignal] = useState<DemandSignal | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const loadSignal = async () => {
      const res = await getDemandSignalAction(businessId);
      if (res.signal) setSignal(res.signal);
      setIsLoading(false);
    };

    if (businessId) {
      loadSignal();
    }
  }, [businessId]);

  const handleRefresh = async () => {
    if (!user) return;
    setIsRefreshing(true);
    try {
      const idToken = await user.getIdToken();
      const res = await computeDemandSignalAction(idToken, businessId);
      if (res.error) throw new Error(res.error);
      if (res.signal) {
        setSignal(res.signal);
        toast({ title: 'Demand Signal Updated' });
      }
    } catch (error: unknown) {
      toast({ 
        title: 'Refresh Failed', 
        description: error instanceof Error ? error.message : 'Unknown error', 
        variant: 'destructive' 
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading) {
    return (
      <Card className="animate-pulse bg-muted h-[150px] rounded-3xl">
        <CardContent className="h-full flex items-center justify-center text-muted-foreground/50">
          Loading demand insights...
        </CardContent>
      </Card>
    );
  }

  const getDemandLevel = (score: number) => {
    if (score >= 80) return { label: 'Very High', color: 'text-rose-500', bg: 'bg-rose-500/10' };
    if (score >= 50) return { label: 'High', color: 'text-orange-500', bg: 'bg-orange-500/10' };
    if (score >= 20) return { label: 'Moderate', color: 'text-yellow-500', bg: 'bg-yellow-500/10' };
    return { label: 'Low', color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
  };

  const level = signal ? getDemandLevel(signal.demandScore) : { label: 'Unknown', color: 'text-muted-foreground', bg: 'bg-muted' };

  return (
    <Card className="border-primary/20 bg-background relative overflow-hidden rounded-3xl">
      <div className="absolute -right-6 -top-6 opacity-5 pointer-events-none">
        <TrendingUp className="h-32 w-32" />
      </div>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between min-w-0">
          <CardTitle className="text-lg font-bold flex items-center gap-2 truncate break-all">
            <TrendingUp className="h-5 w-5 text-primary shrink-0" />
            Live Demand Signal
          </CardTitle>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={handleRefresh} 
            disabled={isRefreshing}
            className="h-8 w-8 text-muted-foreground hover:text-primary rounded-full"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>
        <CardDescription className="break-words break-all">
          Real-time prediction of customer influx based on local activity.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!signal ? (
          <div className="py-6 text-center text-muted-foreground flex flex-col items-center gap-2">
            <AlertCircle className="h-8 w-8 opacity-20" />
            <p className="text-sm">No demand data computed yet.</p>
            <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isRefreshing} className="mt-2 rounded-full">
              Compute Now
            </Button>
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
              <p className={`text-4xl font-black tracking-tighter ${level.color}`}>
                {signal.demandScore}<span className="text-xl text-muted-foreground/50 font-medium">/100</span>
              </p>
              <div className={`mt-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${level.bg} ${level.color}`}>
                {level.label} Demand
              </div>
              </div>
            
              <div className="space-y-3 text-right shrink-0">
                <div className="flex flex-col items-end">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider mb-0.5">Nearby Users</span>
                  <span className="text-sm font-semibold flex items-center gap-1.5 bg-muted px-2 py-1 rounded-full">
                    <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    {signal.nearbyUserCount}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground font-medium">
                  Updated {signal.updatedAt ? formatDistanceToNow(new Date(signal.updatedAt)) : 'recently'} ago
                </p>
              </div>
            </div>

            {signal.shouldAdvertise && (
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <Megaphone className="h-3.5 w-3.5" />
                  Ad Opportunity
                </p>
                <p className="text-sm mt-1 text-foreground/90 break-words break-all">
                  {signal.recommendationSummary || 'Demand spike detected. Increase ad exposure now.'}
                </p>
                {signal.recommendedZones && signal.recommendedZones.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {signal.recommendedZones.slice(0, 4).map((zone) => (
                      <span key={zone} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-background border border-border/70">
                        {zone}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

