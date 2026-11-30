'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/shared/hooks/use-toast';
import { createPulseDealAction } from '@/app/actions/commerce';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Zap, Target, Activity } from 'lucide-react';
import type { PulseDeal } from '@/services/server/commerce/pulse-deals';
import { useEffect } from 'react';
import { GoogleMap, OverlayViewF, useJsApiLoader } from '@react-google-maps/api';
import { getLiveVibeZones, type VibeZone } from '@/services/babel-forge-vibe';

const VIBE_OPTIONS = [
  'Lively and Energized',
  'Chill and Relaxed',
  'Electric and Buzzing',
  'Focused and Productive',
  'Warm and Welcoming',
  'Creative and Inspired'
];

export default function PulseDealsClient({ businessId, initialDeals, businessLocation }: { businessId: string, initialDeals: PulseDeal[], businessLocation: { lat: number, lng: number } }) {
  const { user } = useUser();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetVibe, setTargetVibe] = useState(VIBE_OPTIONS[0]);
  const [maxRedemptions, setMaxRedemptions] = useState('50');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deals, setDeals] = useState<PulseDeal[]>(initialDeals);
  const { toast } = useToast();
  const [vibeZones, setVibeZones] = useState<VibeZone[]>([]);
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
  });

  useEffect(() => {
    getLiveVibeZones(businessLocation.lat, businessLocation.lng).then(setVibeZones);
  }, [businessLocation]);

  const handleCreateDeal = async () => {
    const maxRedemps = parseInt(maxRedemptions, 10);
    if (!title || !description || isNaN(maxRedemps) || maxRedemps <= 0) {
      return toast({ title: 'Invalid Input', description: 'Please provide all fields correctly.', variant: 'destructive' });
    }

    setIsSubmitting(true);
    try {
      const idToken = await user!.getIdToken();
      const res = await createPulseDealAction(idToken, businessId, title, description, targetVibe, maxRedemps);
      if (!res.success) throw new Error(res.error);
      
      setDeals(prev => [res.deal as PulseDeal, ...prev]);
      setTitle('');
      setDescription('');
      setMaxRedemptions('50');
      toast({ title: 'Pulse Deal Created!', description: 'Your flash deal is now active and will trigger when the vibe matches.' });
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
          <h1 className="text-3xl font-black flex items-center gap-2 text-primary">
            <Zap className="w-8 h-8" />
            Pulse Flash Deals
          </h1>
          <p className="text-muted-foreground mt-1">Trigger deals automatically when the community vibe matches your target.</p>
        </div>
      </div>

      {isLoaded && (
        <Card className="border-primary/20 shadow-xl overflow-hidden relative">
          <CardHeader className="bg-muted/30 pb-4">
            <CardTitle className="text-xl flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Live Vibe Map
            </CardTitle>
            <CardDescription>
              Real-time BabelForge wearable data aggregated into local vibe zones. Click a zone to automatically target it.
            </CardDescription>
          </CardHeader>
          <div className="h-[350px] w-full relative">
            <GoogleMap
              mapContainerStyle={{ width: '100%', height: '100%' }}
              center={businessLocation}
              zoom={13}
              options={{
                disableDefaultUI: true,
                clickableIcons: false,
                mapId: 'f00e9fcb9bbdf209', // consistent styling
              }}
            >
              {vibeZones.map((zone) => {
                let colorClass = 'from-emerald-400 to-teal-400';
                let textColorClass = 'text-emerald-700 dark:text-emerald-300';
                let borderColorClass = 'border-emerald-500/20';
                let bgColorClass = 'bg-emerald-500/10';

                if (zone.energyLevel > 70) { 
                  colorClass = 'from-orange-400 to-amber-500'; 
                  textColorClass = 'text-orange-700 dark:text-orange-300';
                  borderColorClass = 'border-orange-500/20';
                  bgColorClass = 'bg-orange-500/10';
                }
                else if (zone.energyLevel < 40) { 
                  colorClass = 'from-blue-400 to-indigo-500'; 
                  textColorClass = 'text-blue-700 dark:text-blue-300';
                  borderColorClass = 'border-blue-500/20';
                  bgColorClass = 'bg-blue-500/10';
                }

                return (
                  <OverlayViewF key={zone.id} position={{ lat: zone.latitude, lng: zone.longitude }} mapPaneName="overlayMouseTarget">
                    <div 
                      className="relative flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
                      onClick={() => {
                        setTargetVibe(zone.vibe);
                        toast({ title: 'Target Updated', description: `Now targeting "${zone.vibe}" deals` });
                      }}
                    >
                      <span className={`absolute rounded-full opacity-20 blur-2xl animate-pulse bg-gradient-to-tr ${colorClass} group-hover:opacity-40 transition-opacity`} style={{ width: '200px', height: '200px', animationDuration: '4s' }} />
                      <span className={`absolute rounded-full opacity-40 blur-xl animate-pulse bg-gradient-to-tr ${colorClass}`} style={{ width: '120px', height: '120px', animationDelay: '1s', animationDuration: '3s' }} />
                      <div className={`relative z-10 ${bgColorClass} backdrop-blur-md px-3 py-1.5 rounded-full border ${borderColorClass} shadow-xl flex items-center gap-1.5 group-hover:scale-110 transition-transform`}>
                        <Activity className={`w-3.5 h-3.5 ${textColorClass}`} />
                        <span className={`text-[10px] font-black uppercase tracking-widest ${textColorClass} drop-shadow-sm`}>{zone.vibe}</span>
                      </div>
                    </div>
                  </OverlayViewF>
                );
              })}
            </GoogleMap>
          </div>
        </Card>
      )}

      <Card className="border-primary/20 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-5">
           <Target className="h-40 w-40" />
        </div>
        <CardHeader className="relative z-10">
          <CardTitle>Create Flash Deal</CardTitle>
          <CardDescription>
            <span className="font-bold text-primary">Free to launch!</span> You only pay a 10-credit commission fee ($1.00) 
            when a customer physically redeems this deal at your business.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 relative z-10">
          <div className="space-y-2">
            <Label>Deal Title</Label>
            <Input 
              placeholder="e.g. 50% Off Espresso Drinks" 
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea 
              placeholder="e.g. The community is feeling lively! Come get an espresso to keep the energy going." 
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="resize-none h-20"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Target Vibe</Label>
              <Select value={targetVibe} onValueChange={setTargetVibe}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a vibe" />
                </SelectTrigger>
                <SelectContent>
                  {VIBE_OPTIONS.map(vibe => (
                    <SelectItem key={vibe} value={vibe}>{vibe}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label>Max Redemptions</Label>
              <Input 
                type="number" 
                min="1"
                value={maxRedemptions}
                onChange={e => setMaxRedemptions(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
        <CardFooter className="relative z-10">
          <Button 
            className="w-full font-bold h-12 text-lg" 
            onClick={handleCreateDeal}
            disabled={isSubmitting || !title || !description}
          >
            {isSubmitting && <Loader2 className="w-5 h-5 animate-spin mr-2" />}
            Launch Deal for Free
          </Button>
        </CardFooter>
      </Card>

      <div className="space-y-4">
        <h2 className="text-xl font-bold">Your Active Deals</h2>
        {deals.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">You have no active pulse deals.</p>
        ) : (
          <div className="grid gap-4">
            {deals.map(deal => (
              <Card key={deal.id} className="p-4 shadow-sm border-l-4 border-l-primary">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={deal.status === 'active' ? 'default' : 'secondary'} className="capitalize">
                      {deal.status}
                    </Badge>
                    <Badge variant="outline">Vibe: {deal.targetVibe}</Badge>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-primary block">
                      {deal.currentRedemptions} / {deal.maxRedemptions}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-widest block">Redemptions</span>
                  </div>
                </div>
                <h3 className="font-bold text-lg">{deal.title}</h3>
                <p className="text-foreground text-sm mt-1">{deal.description}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
