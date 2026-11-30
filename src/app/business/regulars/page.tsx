'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { Users, ShieldBan, Crown, Star, History } from 'lucide-react';
import type { RegularStatus } from '@/lib/types';
import { getRegularsForBusinessAction, revokeRegularStatusAction } from './actions';
import { formatDistanceToNow } from 'date-fns';

export default function BusinessRegularsPage() {
  const { user, loading: isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [regulars, setRegulars] = useState<RegularStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'vip' | 'regular'>('all');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/business/regulars');
    }
  }, [user, isUserLoading, router]);

  const fetchRegulars = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const result = await getRegularsForBusinessAction(user.uid);
      if (result.error) throw new Error(result.error);
      setRegulars(result.regulars || []);
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to fetch regulars',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (user) {
      fetchRegulars();
    }
  }, [user, fetchRegulars]);

  const handleRevoke = async (userId: string, userName: string) => {
    if (!user) return;
    if (!confirm(`Are you sure you want to revoke regular status for ${userName}? They will be notified.`)) return;

    try {
      const result = await revokeRegularStatusAction(userId, user.uid);
      if (result.error) throw new Error(result.error);
      
      toast({ title: 'Status Revoked', description: `${userName} is no longer a regular.` });
      fetchRegulars();
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to revoke status',
        variant: 'destructive',
      });
    }
  };

  const filteredRegulars = regulars.filter(r => filter === 'all' || r.tier === filter);

  if (!user) return null;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-3">
            <Users className="h-8 w-8" />
            Regulars & VIPs
          </h1>
          <p className="mt-2 text-muted-foreground">
            View your most loyal customers based on visit frequency.
          </p>
        </div>
        <Button onClick={() => router.push('/business/dashboard')} variant="outline">
          Back to Dashboard
        </Button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="bg-primary/20 p-3 rounded-full text-primary">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-black">{regulars.length}</p>
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Total Regulars</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-blue-500/5 border-blue-500/20">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="bg-blue-500/20 p-3 rounded-full text-blue-500">
              <Star className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-black">{regulars.filter(r => r.tier === 'regular').length}</p>
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Regulars</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-amber-500/5 border-amber-500/20">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="bg-amber-500/20 p-3 rounded-full text-amber-500">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-black">{regulars.filter(r => r.tier === 'vip').length}</p>
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">VIPs</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2 mb-6">
        <Button variant={filter === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('all')} className="rounded-full">All</Button>
        <Button variant={filter === 'vip' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('vip')} className="rounded-full">VIP Only</Button>
        <Button variant={filter === 'regular' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('regular')} className="rounded-full">Regular Only</Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Icons.spinner className="h-10 w-10 text-primary" />
        </div>
      ) : filteredRegulars.length === 0 ? (
        <Card className="bg-muted border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-20 text-center">
            <Users className="h-12 w-12 text-muted-foreground/30 mb-4" />
            <h3 className="text-xl font-semibold mb-2">No Regulars Yet</h3>
            <p className="text-muted-foreground max-w-sm">
              Customers automatically become regulars when they meet your visit threshold.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRegulars.map(regular => (
            <Card key={regular.userId} className="overflow-hidden border-border/50 hover:border-primary/20 transition-colors">
              <CardContent className="p-5">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="font-bold text-lg">{regular.userId}</h3>
                  <div className={`px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest flex items-center gap-1
                    ${regular.tier === 'vip' ? 'bg-amber-500/10 text-amber-600' : 'bg-blue-500/10 text-blue-600'}
                  `}>
                    {regular.tier === 'vip' ? <Crown className="h-3 w-3" /> : <Star className="h-3 w-3" />}
                    {regular.tier}
                  </div>
                </div>
                
                <div className="space-y-3 mt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1.5"><History className="h-4 w-4" /> Recent Visits</span>
                    <span className="font-bold">{regular.visitCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-1.5"><Users className="h-4 w-4" /> Total Recorded Visits</span>
                    <span className="font-bold">{regular.visitDates.length}</span>
                  </div>
                  <div className="text-xs text-muted-foreground pt-2 border-t border-border/50">
                    Last visited {formatDistanceToNow(new Date(regular.visitDates[regular.visitDates.length - 1] || regular.updatedAt || new Date()))} ago
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-border/50">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleRevoke(regular.userId, 'Customer')}
                  >
                    <ShieldBan className="h-4 w-4 mr-2" /> Revoke Status
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

