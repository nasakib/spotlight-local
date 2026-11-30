'use client';

import { useState, useEffect } from 'react';
import { Activity, MapPin, Sparkles, Navigation, Users, Zap, Loader2, Lock } from 'lucide-react';
import { cn } from '@/shared/utils';
import Link from 'next/link';
import { getActivePulseDealsByVibeAction, claimPulseDealAction } from '@/app/actions/commerce';
import type { PulseDeal } from '@/services/server/commerce/pulse-deals';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { GoogleMap, OverlayViewF, useJsApiLoader } from '@react-google-maps/api';
import { getLiveVibeZones, type VibeZone } from '@/services/babel-forge-vibe';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { useLocation } from '@/shared/hooks/use-location';
import { VibeMapGoogle } from '@/components/map/vibe-map-google';
import { OsmMapEmbed, isOsmMapMode } from '@/components/map/osm-embed';

export default function LocalBioPulse() {
    const { user } = useUser();
    const { firestore } = useFirebase();
    const { toast } = useToast();
    const { location: sharedLocation } = useLocation();
    
    const [communityVibe, setCommunityVibe] = useState<string>("lively and energized");
    const [energyLevel, setEnergyLevel] = useState<number>(85); // 0-100 scale
    
    const [activeDeals, setActiveDeals] = useState<PulseDeal[]>([]);
    const [claimingDeals, setClaimingDeals] = useState<Record<string, boolean>>({});
    const [claimedDeals, setClaimedDeals] = useState<Record<string, boolean>>({});

    const [vibeZones, setVibeZones] = useState<VibeZone[]>([]);
    const [showMap, setShowMap] = useState(false);
    
    const centerLocation = sharedLocation 
        ? { lat: sharedLocation.latitude, lng: sharedLocation.longitude }
        : { lat: 37.7749, lng: -122.4194 }; // Mock fallback if location isn't available
    
    
    const [isOptedIn, setIsOptedIn] = useState<boolean>(false);
    const [loadingOptIn, setLoadingOptIn] = useState<boolean>(true);

    // Fetch opt-in state
    useEffect(() => {
        if (!user || !firestore) {
            setLoadingOptIn(false);
            return;
        }
        let mounted = true;
        (async () => {
            try {
                const userDoc = await getDoc(doc(firestore, 'users', user.uid));
                if (userDoc.exists() && mounted) {
                    setIsOptedIn(userDoc.data()?.wearableTelemetryOptIn === true);
                }
            } catch (error) {
                console.error(error);
            }
            if (mounted) setLoadingOptIn(false);
        })();
        return () => { mounted = false; };
    }, [user, firestore]);

    const handleOptIn = async () => {
        if (!user || !firestore) {
             toast({title: "Sign in required", description: "You must be signed in to participate.", variant: "destructive"});
             return;
        }
        try {
            await updateDoc(doc(firestore, 'users', user.uid), { wearableTelemetryOptIn: true });
            setIsOptedIn(true);
            toast({title: "Welcome to the Connectome", description: "Your wearable telemetry is now linked."});
        } catch {
            toast({title: "Error", description: "Failed to save settings.", variant: "destructive"});
        }
    }

    // Fetch deals when vibe changes
    useEffect(() => {
        if (!isOptedIn) return;
        let mounted = true;
        async function fetchDeals() {
            // Capitalize first letters to match VIBE_OPTIONS
            const normalizedVibe = communityVibe.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            
            const res = await getActivePulseDealsByVibeAction(normalizedVibe);
            if (res.success && mounted) {
                setActiveDeals(res.deals || []);
            }
        }
        fetchDeals();
        return () => { mounted = false; };
    }, [communityVibe, isOptedIn]);

    // Fetch Live Vibe Zones
    useEffect(() => {
        if (isOptedIn) {
            getLiveVibeZones(centerLocation.lat, centerLocation.lng).then(setVibeZones);
        }
    }, [isOptedIn, centerLocation.lat, centerLocation.lng]);

    useEffect(() => {
        if (!isOptedIn) return;
        // Simulate real-time localized stream from BabelForge wearable telemetry
        // Less frequent updates to save CPU
        const interval = setInterval(() => {
            setEnergyLevel(prev => {
                const shift = (Math.random() - 0.5) * 5;
                return Math.max(10, Math.min(99, prev + shift));
            });
            
            // Randomly shift community vibe occasionally based on energy
            if (Math.random() > 0.85) {
                const highEnergyVibes = ["lively and energized", "hyper-focused and active", "electric and buzzing", "upbeat and social"];
                const lowEnergyVibes = ["chill and relaxed", "winding down", "quiet and reflective", "cozy and calm"];
                
                if (energyLevel > 60) {
                    setCommunityVibe(highEnergyVibes[Math.floor(Math.random() * highEnergyVibes.length)]);
                } else {
                    setCommunityVibe(lowEnergyVibes[Math.floor(Math.random() * lowEnergyVibes.length)]);
                }
            }
        }, 12000);

        return () => clearInterval(interval);
    }, [energyLevel, isOptedIn]);

    const handleClaimDeal = async (dealId: string) => {
        if (!user) {
            toast({ title: "Sign in required", description: "Please sign in to claim this deal.", variant: "destructive" });
            return;
        }
        
        setClaimingDeals(prev => ({ ...prev, [dealId]: true }));
        try {
            const idToken = await user.getIdToken();
            const res = await claimPulseDealAction(idToken, user.uid, dealId);
            if (!res.success) throw new Error(res.error);
            
            setClaimedDeals(prev => ({ ...prev, [dealId]: true }));
            toast({ title: "Deal Claimed!", description: "Show this to the business to redeem." });
        } catch (err: unknown) {
            toast({ title: "Failed to claim", description: err instanceof Error ? err.message : 'Unknown error', variant: "destructive" });
        } finally {
            setClaimingDeals(prev => ({ ...prev, [dealId]: false }));
        }
    };

    if (loadingOptIn) {
        return <div className="w-full h-32 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    }

    if (!isOptedIn) {
        return (
            <div className="w-full mb-6">
                <div className="relative overflow-hidden rounded-3xl p-6 md:p-8 bg-card/40 backdrop-blur-sm border border-white/10 shadow-lg text-center flex flex-col items-center justify-center min-h-[300px]">
                    <div className="absolute top-0 right-0 p-8 opacity-5"><Activity className="w-40 h-40" /></div>
                    <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 border border-primary/20">
                        <Lock className="w-8 h-8 text-primary" />
                    </div>
                    <h2 className="text-xl md:text-2xl font-bold tracking-tight mb-2">Unlock the Universal Connectome</h2>
                    <p className="text-muted-foreground max-w-md text-sm md:text-base mb-6">
                        Anonymously link your BabelForge wearable telemetry to discover the real-time vibe of your city and access exclusive, state-based Flash Deals.
                    </p>
                    <Button size="lg" onClick={handleOptIn} className="font-bold px-8 rounded-xl shadow-md hover:scale-105 transition-transform">
                        Opt-In Now
                    </Button>
                    <p className="text-xs text-muted-foreground mt-4">
                        You can change this anytime in your <Link href="/settings/privacy" className="underline hover:text-primary">Privacy Settings</Link>.
                    </p>
                </div>
            </div>
        );
    }

    const isHighEnergy = energyLevel > 75;

    return (
        <div className="w-full mb-6 flex flex-col gap-4">
            <div className={cn(
                "relative overflow-hidden rounded-3xl p-5 md:p-6 transition-all duration-700",
                "bg-card/80 backdrop-blur-md border border-white/20 shadow-lg md-elevation-2",
                isHighEnergy ? "ring-1 ring-primary/30" : ""
            )}>
                {/* Background glow effects - replaced blur filters with radial gradients for mobile performance */}
                <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full animate-pulse opacity-10 pointer-events-none bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-primary via-primary/50 to-transparent" />
                <div className="absolute -bottom-24 -left-24 w-48 h-48 rounded-full animate-pulse opacity-10 pointer-events-none bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-secondary via-secondary/50 to-transparent" style={{ animationDelay: '1.5s' }} />

                <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
                    
                    {/* Header and Vibe Message */}
                    <div className="flex items-start gap-4 flex-1">
                        <div className="flex-shrink-0 flex items-center justify-center w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-primary/10 border border-primary/20 mt-1 relative overflow-hidden group">
                            <div className="absolute inset-0 bg-primary/20 animate-pulse" />
                            <Activity className="w-6 h-6 md:w-7 md:h-7 text-primary relative z-10" />
                        </div>
                        <div className="flex flex-col space-y-1.5">
                            <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                                Local Community Pulse
                                {isHighEnergy && <Sparkles className="w-4 h-4 text-yellow-500 animate-pulse" />}
                            </h2>
                            <p className="text-sm md:text-base text-muted-foreground font-medium leading-relaxed max-w-lg">
                                The community is feeling <span className="text-foreground font-bold">{communityVibe}</span> today. <span className="hidden sm:inline">Aggregated securely via BabelForge wearables.</span>
                            </p>
                        </div>
                    </div>

                    {/* Top Spots Action */}
                    <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto mt-2 md:mt-0">
                        <div className="flex items-center gap-2 bg-background/50 rounded-xl p-2.5 border border-border/50 backdrop-blur-md px-4">
                            <Users className="w-4 h-4 text-primary" />
                            <div>
                                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold leading-none mb-1">Energy Level</p>
                                <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className={cn("h-full rounded-full transition-all duration-1000", isHighEnergy ? "bg-primary" : "bg-primary/60")} 
                                        style={{ width: `${energyLevel}%` }}
                                    />
                                </div>
                            </div>
                        </div>

                        <button 
                            onClick={() => setShowMap(!showMap)}
                            className="group flex-1 sm:flex-none flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-xl p-2.5 px-5 font-bold text-sm shadow-md hover:bg-primary/90 transition-all hover:scale-[1.02]"
                        >
                            <MapPin className="w-4 h-4 group-hover:animate-bounce" />
                            {showMap ? 'Hide Vibe Map' : 'Explore Top Spots'}
                            <Navigation className="w-3 h-3 ml-1 opacity-70" />
                        </button>
                    </div>

                </div>
            </div>

            {/* Vibe Map Overlay */}
            {showMap && (
                <div className="w-full h-[400px] rounded-3xl overflow-hidden border border-border/50 shadow-xl relative animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="absolute top-4 left-4 z-10 bg-background/80 backdrop-blur-md p-3 rounded-2xl border border-border/50 shadow-lg">
                        <h3 className="font-bold text-sm flex items-center gap-2">
                            <Activity className="w-4 h-4 text-primary" />
                            Live Connectome Top Spots
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">
                            Real-time geospatial aggregation of physiological state data.
                        </p>
                    </div>
                    {isOsmMapMode() ? (
                        <OsmMapEmbed
                            lat={centerLocation.lat}
                            lng={centerLocation.lng}
                            zoom={13}
                            className="h-full w-full"
                            title="Vibe map (OpenStreetMap)"
                        />
                    ) : (
                        <VibeMapGoogle
                            center={centerLocation}
                            zones={vibeZones}
                            onSelect={(vibe) => {
                                setCommunityVibe(vibe.toLowerCase());
                                toast({ title: 'Zone Selected', description: 'Viewing deals for "' + vibe + '"' });
                            }}
                        />
                    )}
                </div>
            )}
            
            {/* Render Active Pulse Deals */}
            {activeDeals.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {activeDeals.map(deal => (
                        <div key={deal.id} className="relative overflow-hidden rounded-2xl p-4 bg-primary/5 border border-primary/20 hover:border-primary/40 transition-colors shadow-sm group">
                            <div className="absolute top-0 right-0 p-3 opacity-20 group-hover:opacity-40 transition-opacity">
                                <Zap className="w-12 h-12 text-primary" />
                            </div>
                            <div className="relative z-10 flex flex-col h-full">
                                <h3 className="font-bold text-lg text-primary flex items-center gap-1.5">
                                    <Zap className="w-4 h-4" /> Flash Deal
                                </h3>
                                <p className="font-semibold mt-1 leading-tight">{deal.title}</p>
                                <p className="text-sm text-muted-foreground mt-2 flex-grow">{deal.description}</p>
                                
                                <div className="mt-4 pt-4 border-t border-primary/10">
                                    {claimedDeals[deal.id] ? (
                                        <Button className="w-full font-bold opacity-80" variant="secondary" disabled>
                                            Saved to Wallet
                                        </Button>
                                    ) : (
                                        <Button 
                                            className="w-full font-bold group-hover:scale-[1.02] transition-transform" 
                                            onClick={() => handleClaimDeal(deal.id)}
                                            disabled={claimingDeals[deal.id]}
                                        >
                                            {claimingDeals[deal.id] && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                                            Claim Deal
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

