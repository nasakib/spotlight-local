
'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Icons } from '@/components/icons';
import { Percent, Sparkles, Ticket, Building, MapPin, SearchX, Info, Award } from 'lucide-react';
import { getRelevantDeals } from './actions';
import { getActiveAdCampaignsAction } from '@/app/actions/commerce';
import type { BusinessProfile } from '@/lib/types';
import type { AdCampaign } from '@/services/server/commerce/ads';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function DealsClient() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [location, setLocation] = useState('');
  const [deals, setDeals] = useState<BusinessProfile[] | null>(null);
  const [globalPromotions, setGlobalPromotions] = useState<AdCampaign[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
    getActiveAdCampaignsAction(3).then(res => {
      if (res.success) setGlobalPromotions(res.campaigns);
    });
  }, []);

  useEffect(() => {
    if (isMounted) {
      const savedLocation = localStorage.getItem('userLocation');
      if (savedLocation) {
        setLocation(savedLocation);
      }
    }
  }, [isMounted]);

  const handleGetDeals = async () => {
    if (!user) {
      router.push('/signin?redirect=/deals');
      return;
    }
    if (!location.trim()) {
        toast({ title: 'Please provide a location.', variant: 'destructive' });
        return;
    }
    setIsLoading(true);
    setDeals(null);
    try {
        const result = await getRelevantDeals(user.uid, location);
        if (result.error || !result.deals) {
            throw new Error(result.error || "The AI failed to find deals.");
        }
        setDeals(result.deals);
    } catch (error: unknown) {
       toast({
        title: 'Error Finding Deals',
        description: error instanceof Error ? error.message : 'An unknown error occurred.',
        variant: 'destructive',
      });
    } finally {
        setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8 sm:py-12">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
          <Percent className="h-8 w-8" />
          Today&apos;s Deals
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground">
          AI-powered deals, personalized just for you.
        </p>
      </header>
      
      {!user && (
         <Alert className="mb-8 border-primary/50 text-center">
            <Info className="h-4 w-4" />
            <AlertTitle>Sign In for Personalized Deals</AlertTitle>
            <AlertDescription>
                This feature uses AI to find deals based on your saved spots. Please sign in to continue.
            </AlertDescription>
                <Button asChild className="mt-4">
                <Link href="/signin?redirect=/deals">Sign In</Link>
            </Button>
        </Alert>
      )}

      {globalPromotions.length > 0 && (
        <div className="mb-8 space-y-4">
          <h2 className="text-xl font-bold flex items-center gap-2 text-yellow-600">
            <Award className="h-5 w-5" />
            Sponsored Global Promotions
          </h2>
          {globalPromotions.map((promo, idx) => (
            <Card key={`promo-${idx}`} className="bg-yellow-500/10 border-yellow-500/50 shadow-sm shadow-yellow-500/20">
              <CardHeader className="py-4">
                <CardTitle className="text-lg text-foreground">{promo.content}</CardTitle>
              </CardHeader>
              <CardFooter className="py-0 pb-4">
                 <Button asChild variant="outline" size="sm" className="bg-background">
                    <Link href={`/business/${promo.businessId}/order`}>Order Ahead</Link>
                 </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Find Deals Near You</CardTitle>
          <CardDescription>
            Enter your location to find promotions and end-of-day deals from local businesses.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="location">Your Location</Label>
            <Input
              id="location"
              placeholder="e.g., San Francisco, CA or 37.77,-122.41"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              disabled={isLoading || !user}
            />
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleGetDeals} disabled={isLoading || !user} className="w-full">
              {isLoading ? <Icons.spinner className="mr-2" /> : <Sparkles className="mr-2 h-5 w-5" />}
              Find Personalized Deals
          </Button>
        </CardFooter>
      </Card>

      {isLoading && (
          <div className="mt-8 space-y-4">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
          </div>
      )}

      {deals && deals.length > 0 && (
          <div className="mt-8">
              <h2 className="text-2xl font-bold tracking-tight mb-4 flex items-center gap-2 animate-fade-in-up">
                  
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-6 w-6 text-primary" />
                  Here are some deals we found...
              </h2>
              <div className="space-y-4">
                  {deals.map((deal, index) => {
                    const hasEndOfDayDeal = deal.endOfDayDeals && deal.endOfDayDeals.trim() !== "";
                    const dealText = hasEndOfDayDeal ? deal.endOfDayDeals : deal.promotions;
                    const DealIcon = hasEndOfDayDeal ? Award : Ticket;
                    const borderColorClass = hasEndOfDayDeal ? "border-green-500" : "border-primary";
                    
                    return (
                      <Card key={deal.id} className="bg-muted animate-fade-in-up" style={{ animationDelay: `${index * 100}ms`}}>
                          <CardHeader>
                              <CardTitle className="flex items-center gap-3">
                                  <Building className="h-5 w-5 text-primary" />
                                  <span>{deal.name}</span>
                              </CardTitle>
                              <CardDescription className="flex items-center gap-2 pt-1">
                                <MapPin className="h-4 w-4" />
                                {deal.address}
                              </CardDescription>
                          </CardHeader>
                          <CardContent>
                              {deal.isOverflowMode && (
                                  <div className="bg-destructive/10 border-l-4 border-destructive p-3 rounded-lg space-y-1 mb-4">
                                      <div className="flex items-center gap-2 text-destructive">
                                          <Info className="h-5 w-5 shrink-0" />
                                          <h3 className="font-semibold">We&apos;re extremely busy right now!</h3>
                                      </div>
                                      <p className="text-sm text-destructive/80 pl-1">
                                          If you need faster service, please try our partners: {deal.overflowPartners?.join(', ') || 'other local spots'}.
                                      </p>
                                  </div>
                              )}
                              <div className={`bg-background p-3 rounded-lg space-y-2 border-l-4 ${borderColorClass}`}>
                                <div className="flex items-center gap-2">
                                    <DealIcon className={`h-5 w-5 ${hasEndOfDayDeal ? "text-green-600" : "text-primary"} shrink-0`} />
                                    <h3 className="font-semibold text-foreground">
                                      {hasEndOfDayDeal ? "End-of-Day Deal" : "Current Promotion"}
                                    </h3>
                                </div>
                                <p className="text-sm text-muted-foreground whitespace-pre-wrap pl-1">{dealText}</p>
                            </div>
                          </CardContent>
                      </Card>
                    )
                  })}
              </div>
          </div>
      )}
      
       {deals && deals.length === 0 && !isLoading && (
          <div className="text-center py-10 animate-fade-in-up">
            <SearchX className="mx-auto h-12 w-12 text-muted-foreground" />
            <h2 className="mt-4 text-2xl font-semibold">No Deals Found</h2>
            <p className="mt-2 text-muted-foreground">
                We couldn&apos;t find any relevant deals for you right now. Check back later!
            </p>
          </div>
      )}
    </div>
  );
}

