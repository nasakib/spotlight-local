'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/shared/hooks/use-toast';
import { createAdCampaignAction, getAdPriceEstimateAction } from '@/app/actions/commerce';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Megaphone, MapPin, TrendingUp } from 'lucide-react';
import type { AdCampaign } from '@/services/server/commerce/ads';

interface BusinessLocation {
  lat: number;
  lng: number;
  city?: string;
  state?: string;
}

export default function BusinessAdsClient({ businessId, initialBalance, campaigns, businessLocation }: { businessId: string, initialBalance: number, campaigns: AdCampaign[], businessLocation?: BusinessLocation }) {
  const { user } = useUser();
  const [balance, setBalance] = useState(initialBalance);
  const [content, setContent] = useState('');
  const [cost, setCost] = useState('10');
  const [tier, setTier] = useState<'local' | 'town' | 'city' | 'state' | 'nation' | 'world'>('local');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeCampaigns, setActiveCampaigns] = useState<AdCampaign[]>(campaigns);
  const { toast } = useToast();

  // Location state — pre-fill from business profile if available
  const [adLat, setAdLat] = useState<number | undefined>(businessLocation?.lat);
  const [adLng, setAdLng] = useState<number | undefined>(businessLocation?.lng);
  const [adCity, setAdCity] = useState(businessLocation?.city || '');
  const [adState, setAdState] = useState(businessLocation?.state || '');
  const [locationStatus, setLocationStatus] = useState<'detecting' | 'found' | 'manual' | 'business'>(
    businessLocation?.lat ? 'business' : 'detecting'
  );

  // Dynamic pricing state
  const [priceEstimate, setPriceEstimate] = useState<{ minCost: number; competitors: number; multiplier: number }>({ minCost: 5, competitors: 0, multiplier: 1 });
  const [isLoadingPrice, setIsLoadingPrice] = useState(false);

  // Auto-detect location on mount (only if business didn't provide one)
  useEffect(() => {
    if (businessLocation?.lat) return; // Business location already set
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setAdLat(pos.coords.latitude);
          setAdLng(pos.coords.longitude);
          setLocationStatus('found');
        },
        () => {
          setLocationStatus('manual');
        },
        { enableHighAccuracy: false, timeout: 5000 }
      );
    } else {
      setLocationStatus('manual');
    }
  }, [businessLocation?.lat]);

  // Fetch price estimate when tier or location changes
  const fetchPriceEstimate = useCallback(async () => {
    setIsLoadingPrice(true);
    try {
      const res = await getAdPriceEstimateAction(tier, adLat, adLng);
      if (res.success) {
        setPriceEstimate({ minCost: res.minCost, competitors: res.competitors, multiplier: res.multiplier });
        // Auto-set cost to suggested minimum if current is below
        setCost(prev => {
          const current = parseInt(prev, 10);
          return (isNaN(current) || current < res.minCost) ? String(res.minCost) : prev;
        });
      }
    } catch {
      // silently fail
    } finally {
      setIsLoadingPrice(false);
    }
  }, [tier, adLat, adLng]);

  useEffect(() => {
    fetchPriceEstimate();
  }, [fetchPriceEstimate]);

  useEffect(() => {
    setBalance(initialBalance);
  }, [initialBalance]);

  const handleLaunchCampaign = async () => {
    const creditCost = parseInt(cost, 10);
    if (!content || isNaN(creditCost) || creditCost <= 0) {
      return toast({ title: 'Invalid Input', description: 'Please provide content and a valid credit cost.', variant: 'destructive' });
    }

    if (creditCost < priceEstimate.minCost) {
      return toast({ title: 'Below Minimum', description: `The minimum cost for this tier is ${priceEstimate.minCost} credits based on current demand.`, variant: 'destructive' });
    }

    if (creditCost > balance) {
      return toast({ title: 'Insufficient Credits', description: 'Please buy more credits to launch this campaign.', variant: 'destructive' });
    }

    setIsSubmitting(true);
    try {
      const idToken = await user!.getIdToken();
      const res = await createAdCampaignAction(idToken, businessId, content, creditCost, tier, adLat, adLng, adCity || undefined, adState || undefined);
      if (!res.success) throw new Error(res.error);
      
      setBalance(prev => prev - creditCost);
      setActiveCampaigns(prev => [res.campaign!, ...prev]);
      setContent('');
      setCost(String(priceEstimate.minCost));
      toast({ title: 'Ad Campaign Launched!', description: 'Your ad will now appear in targeted pulses.' });
      // Refresh price estimate since we added a new campaign
      fetchPriceEstimate();
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black flex items-center gap-2">
            <Megaphone className="w-8 h-8 text-primary" />
            Ad Campaigns
          </h1>
          <p className="text-muted-foreground mt-1">Promote deals and ads directly in user pulses. Pricing adjusts based on local demand.</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Available Credits</p>
          <p className="text-4xl font-black text-primary">{balance}</p>
        </div>
      </div>

      <Card className="border-primary/20 shadow-xl">
        <CardHeader>
          <CardTitle>Launch New Campaign</CardTitle>
          <CardDescription>Target users in your locality. Pricing scales with local ad density.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Advertisement Content / Promotion</Label>
            <Textarea 
              placeholder="e.g. Flash Sale: 20% off all abandoned order items for the next hour! Mention this ad to redeem." 
              value={content}
              onChange={e => setContent(e.target.value)}
              className="resize-none h-24"
            />
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> Campaign Location</Label>
            {locationStatus === 'detecting' ? (
              <p className="text-sm text-muted-foreground flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting your location...</p>
            ) : locationStatus === 'business' ? (
              <p className="text-sm text-muted-foreground">📍 Using business profile location ({adLat?.toFixed(3)}, {adLng?.toFixed(3)})</p>
            ) : locationStatus === 'found' ? (
              <p className="text-sm text-muted-foreground">📍 Detected from browser ({adLat?.toFixed(3)}, {adLng?.toFixed(3)})</p>
            ) : (
              <p className="text-sm text-muted-foreground">Location not available. Enter your city/state below for better targeting.</p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="City" value={adCity} onChange={e => setAdCity(e.target.value)} />
              <Input placeholder="State" value={adState} onChange={e => setAdState(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Target Tier</Label>
            <Select value={tier} onValueChange={(val: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world') => setTier(val)}>
              <SelectTrigger>
                <SelectValue placeholder="Select a reach tier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="local">Local (2 mi radius)</SelectItem>
                <SelectItem value="town">Town (10 mi)</SelectItem>
                <SelectItem value="city">City (30 mi)</SelectItem>
                <SelectItem value="state">State (200 mi)</SelectItem>
                <SelectItem value="nation">Nation (no geo limit)</SelectItem>
                <SelectItem value="world">World (no geo limit)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Dynamic Pricing Indicator */}
          <div className="rounded-xl border border-border/40 bg-muted/30 p-3 space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold">
              <TrendingUp className="h-4 w-4 text-primary" />
              Market Rate
              {isLoadingPrice && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-primary">{priceEstimate.minCost}</span>
              <span className="text-sm text-muted-foreground">credits min</span>
              {priceEstimate.multiplier > 1 && (
                <Badge variant="secondary" className="text-[10px]">{priceEstimate.multiplier}x demand</Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {priceEstimate.competitors === 0
                ? 'No competing ads in this area — lowest rates available!'
                : `${priceEstimate.competitors} active campaign${priceEstimate.competitors > 1 ? 's' : ''} competing in this area.`}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Campaign Budget (Credits)</Label>
            <Input 
              type="number" 
              min={priceEstimate.minCost}
              value={cost}
              onChange={e => setCost(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Minimum: {priceEstimate.minCost} credits. More credits = higher reach and longer duration.</p>
          </div>
        </CardContent>
        <CardFooter>
          <Button 
            className="w-full font-bold h-12" 
            onClick={handleLaunchCampaign}
            disabled={isSubmitting || !content || parseInt(cost) < priceEstimate.minCost}
          >
            {isSubmitting && <Loader2 className="w-5 h-5 animate-spin mr-2" />}
            Launch Campaign ({cost} credits)
          </Button>
        </CardFooter>
      </Card>

      <div className="space-y-4">
        <h2 className="text-xl font-bold">Active Campaigns</h2>
        {activeCampaigns.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">You have no active ad campaigns.</p>
        ) : (
          <div className="grid gap-4">
            {activeCampaigns.map(camp => (
              <Card key={camp.id} className="p-4 shadow-sm">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="capitalize">{camp.status}</Badge>
                    <Badge variant="outline" className="capitalize text-[10px]">{camp.tier}</Badge>
                  </div>
                  <span className="text-sm font-bold text-muted-foreground">{camp.remainingBudget}/{camp.creditCost} Credits</span>
                </div>
                <p className="text-foreground">{camp.content}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

