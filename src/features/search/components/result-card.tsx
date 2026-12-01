
'use client';

import type { AIResult, Establishment } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    CarouselNext,
    CarouselPrevious,
} from "@/components/ui/carousel";
import { Badge } from "@/components/ui/badge";
import { MapPin, Navigation, Star, Heart, Sparkles, Award, MessageSquarePlus, DollarSign, Utensils, Ticket, Trash2 } from "lucide-react";
import { cn } from "@/shared/utils";
import { useUser } from "@/shared/providers/firebase/provider";
import { useToast } from "@/shared/hooks/use-toast";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import RecommendationForm from "@/features/search/components/recommendation-form";
import TribeContent from "@/features/search/components/tribe-content";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import Link from "next/link";
import { saveSpotAction } from '@/app/saved/actions';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import SanitizedHtml from '@/components/sanitized-html';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useState } from "react";


interface ResultCardProps {
  result: Establishment | AIResult;
  isFeatured?: boolean;
  isSavedView?: boolean;
  onDelete?: (spotId: string) => void;
  isAiTopPick?: boolean;
}

function PriceLevel({ level }: { level?: number | null }) {
    if (level === undefined || level === null) return null;

    const labels: Record<number, { name: string; range: string }> = {
      0: { name: 'Free', range: '$0' },
      1: { name: 'Budget', range: '$1-$15' },
      2: { name: 'Moderate', range: '$15-$35' },
      3: { name: 'Premium', range: '$35-$70' },
      4: { name: 'Luxury', range: '$70+' },
    };

    const normalized = Math.min(Math.max(level, 0), 4);
    const label = labels[normalized] ?? labels[2];

    return (
        <div className="flex items-center gap-2 bg-primary/10 text-primary px-2.5 py-1.5 rounded-lg border border-primary/25">
            <div className="flex items-center">
                {Array.from({ length: 4 }).map((_, i) => (
                    <DollarSign
                        key={i}
                        className={cn(
                            'h-3.5 w-3.5',
                            i < normalized ? 'text-primary' : 'text-primary/35'
                        )}
                    />
                ))}
            </div>
            <div className="leading-none">
              <p className="text-[10px] uppercase tracking-wider font-bold text-primary/80">Est. Price</p>
              <p className="text-xs sm:text-sm font-extrabold">{label.name} · {label.range}</p>
            </div>
        </div>
    );
}

export function ResultCard({ result, isFeatured = false, isSavedView = false, onDelete, isAiTopPick = false }: ResultCardProps) {
  const { name, rating, address, placeId, photoUrls, userRatingsTotal, sponsored, priceLevel, menu, promotions, description } = result;
  const reason = 'reason' in result ? result.reason : null;

  const { user } = useUser();
  const { toast } = useToast();
  const router = useRouter();
  const { run: runSaveSpot, isLoading: isSaving } = useAsyncFlow(
    async (spotToSave: Establishment) => {
      if (!user) {
        throw new Error('You need to be signed in to save spots.');
      }
      const idToken = await user.getIdToken();
      const result = await saveSpotAction(idToken, user.uid, spotToSave);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save spot.');
      }
      toast({
        title: 'Spot Saved!',
        description: `${spotToSave.name} has been added to your saved spots.`,
      });
    },
    {
      onError: (error) => {
        toast({
          title: 'Error Saving Spot',
          description: error.message,
          variant: 'destructive',
        });
      },
    }
  );
  
  const encodedName = encodeURIComponent(name);
  const encodedAddress = encodeURIComponent(address);
  
  const placeUrl = placeId 
    ? `https://www.google.com/maps/search/?api=1&query=${encodedName}&query_place_id=${placeId}`
    : `https://www.google.com/maps/search/?api=1&query=${encodedName}, ${encodedAddress}`;

  const handleDirectionsClick = (e: React.MouseEvent) => {
    e.stopPropagation(); // prevent card click
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}`;
    window.open(mapsUrl, "_blank", "noopener,noreferrer");
  };

  const handleSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || user.isAnonymous) {
      toast({
        title: 'Sign In Required',
        description: 'Create a free account to save spots across devices.',
        variant: 'destructive',
      });
      router.push('/signup?redirect=/saved');
      return;
    }

    const spotToSave: Establishment = {
      name: result.name,
      description: result.description,
      rating: result.rating,
      address: result.address,
      reviewData: result.reviewData,
      distance: result.distance,
      location: result.location,
      placeId: result.placeId,
      photoUrls: result.photoUrls,
      userRatingsTotal: result.userRatingsTotal,
      priceLevel: result.priceLevel,
      sponsored: result.sponsored,
      isPremium: result.isPremium,
      menu: result.menu,
      promotions: result.promotions,
      endOfDayDeals: result.endOfDayDeals,
      adTier: result.adTier,
      isOpenNow: result.isOpenNow,
      openingHoursText: result.openingHoursText,
      savedAt: new Date(),
    };

    void runSaveSpot(spotToSave);
  };
  
  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    const spotId = placeId || name.replace(/[\\/\[\]*~]/g, '');
    if (onDelete) {
        onDelete(spotId);
    }
  };


  const [failedImageIndices, setFailedImageIndices] = useState<Set<number>>(new Set());

  const handleImageError = (index: number) => {
    setFailedImageIndices((prev) => new Set([...prev, index]));
  };

  const realPhotoUrls = (photoUrls || [])
    .filter((url) => url && (url.startsWith('http://') || url.startsWith('https://')) && !url.includes('placehold.co'))
    .map((url) => `/api/place-photo?url=${encodeURIComponent(url)}`);

  // With providers that have no photos (Azure Maps), ask the proxy to resolve a
  // representative image by name; on 404 the card shows the branded cover.
  const nameLookupUrl = `/api/place-photo?name=${encodeURIComponent(name)}&address=${encodeURIComponent(address || '')}`;
  const candidatePhotoUrls = realPhotoUrls.length > 0 ? realPhotoUrls : [nameLookupUrl];

  const displayPhotoUrls = candidatePhotoUrls
    .map((url, originalIndex) => ({ url, originalIndex }))
    .filter(({ originalIndex }) => !failedImageIndices.has(originalIndex));

  return (
    <Card className={cn(
        "w-full min-w-0 overflow-hidden animate-fade-in-up transition-all group md-surface border-border/20 shadow-sm",
        isFeatured ? "ring-2 ring-primary/25 shadow-md shadow-primary/5 border-primary/20" : "hover:shadow-md hover:border-primary/30",
        sponsored && "ring-2 ring-purple-500/20 border-purple-500/30",
        isAiTopPick && "ring-2 ring-primary shadow-md shadow-primary/10"
        )}>
            {isAiTopPick && (
                <div className="bg-gradient-to-r from-primary/10 to-primary/5 p-4 border-b border-primary/10 flex items-center justify-between">
                    <h2 className="text-xl font-black tracking-tight flex items-center gap-3">
                        
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-6 w-6 text-primary animate-pulse" />
                        <span className="bg-gradient-to-r from-primary to-primary/60 text-transparent bg-clip-text">
                            AI Top Pick
                        </span>
                    </h2>
                    <Sparkles className="h-5 w-5 text-primary/40" />
                </div>
            )}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted/30">
                {displayPhotoUrls.length > 0 ? (
                    <Carousel className="h-full w-full" opts={{ loop: displayPhotoUrls.length > 1 }}>
                        <CarouselContent className="h-full">
                            {displayPhotoUrls.map(({ url, originalIndex }, index) => (
                                <CarouselItem key={originalIndex} className="h-full">
                                    <Link href={placeUrl} target="_blank" rel="noopener noreferrer" className="block h-full w-full cursor-pointer">
                                        <div className="relative h-full w-full overflow-hidden">
                                            <Image
                                                src={url}
                                                alt={`Photo of ${name}`}
                                                fill
                                                className="object-cover transition-transform duration-700 group-hover:scale-110"
                                                priority={index === 0}
                                                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                                                onError={() => handleImageError(originalIndex)}
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                                        </div>
                                    </Link>
                                </CarouselItem>
                            ))}
                        </CarouselContent>
                        {displayPhotoUrls.length > 1 && (
                            <>
                                <CarouselPrevious className="left-4 h-8 w-8 bg-black/40 border-none text-white hover:bg-black/60 transition-colors" />
                                <CarouselNext className="right-4 h-8 w-8 bg-black/40 border-none text-white hover:bg-black/60 transition-colors" />
                            </>
                        )}
                    </Carousel>
                ) : (
                    <PlaceCover name={name} />
                )}
            </div>

            <CardHeader className="p-4 pb-2 md:p-6 md:pb-2 text-center">
                <div className="flex flex-col items-center gap-3">
                    <Link href={placeUrl} target="_blank" rel="noopener noreferrer" className="block cursor-pointer w-full">
                        <CardTitle className="text-xl md:text-2xl lg:text-3xl font-black tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-2 text-center">{name}</CardTitle>
                    </Link>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {sponsored && (
                            <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 gap-1.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest pointer-events-none">
                                <Award className="h-3 w-3" />
                                Sponsored
                            </Badge>
                        )}
                        <PriceLevel level={priceLevel} />
                        <div className="flex items-center gap-1.5 bg-yellow-400/20 text-yellow-700 px-2 py-1 rounded-lg border border-yellow-400/40">
                            <Star className="h-4 w-4 fill-current" />
                            <span className="font-black text-lg leading-none">{rating.toFixed(1)}</span>
                        </div>
                        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-tighter">
                            {userRatingsTotal?.toLocaleString() ?? 'N/A'} Reviews
                        </span>
                    </div>
                </div>
                 <div className="text-[15px] leading-relaxed text-muted-foreground font-medium mt-4 line-clamp-3 text-center break-words overflow-hidden">
                    <SanitizedHtml html={description || ''} />
                 </div>
            </CardHeader>
            <CardContent className="space-y-5 pt-2 px-4 pb-4 md:px-6 md:pb-6">
                <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                    <div className="bg-muted p-1.5 rounded-md">
                        <MapPin className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-sm font-medium text-center break-words max-w-full px-2">{address}</p>
                </div>
                
                {reason && (
                    <div className="bg-primary/5 p-4 rounded-2xl border border-primary/10 space-y-2.5 relative overflow-hidden text-center">
                        <div className="absolute top-0 right-0 p-4 opacity-5">
                            
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-12 w-12" />
                        </div>
                        <div className="flex items-center justify-center gap-2">
                            <Sparkles className="h-4 w-4 text-primary" />
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-primary">Why we picked this</h3>
                        </div>
                        <div className="text-[14px] leading-relaxed text-foreground italic font-medium">
                            <SanitizedHtml html={reason || ''} />
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {menu && (
                        <div className="bg-muted p-3.5 rounded-xl space-y-2 border border-border/50 text-center">
                            <div className="flex items-center justify-center gap-2">
                                <Utensils className="h-3.5 w-3.5 text-primary" />
                                <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Highlights</h3>
                            </div>
                            <p className="text-[13px] text-foreground font-medium line-clamp-2 leading-snug">{menu}</p>
                        </div>
                    )}
                    
                    {promotions && (
                        <div className="bg-green-500/10 p-3.5 rounded-xl space-y-2 border border-green-500/30 text-center">
                            <div className="flex items-center justify-center gap-2">
                                <Ticket className="h-3.5 w-3.5 text-green-700" />
                                <h3 className="text-[11px] font-black uppercase tracking-widest text-green-800">Deals</h3>
                            </div>
                            <p className="text-[13px] text-green-950 line-clamp-2 leading-snug font-medium">{promotions}</p>
                        </div>
                    )}
                    
                    {result.endOfDayDeals && (
                        <div className="bg-orange-500/10 p-3.5 rounded-xl space-y-2 border border-orange-500/30 text-center">
                            <div className="flex items-center justify-center gap-2">
                                <Ticket className="h-3.5 w-3.5 text-orange-700" />
                                <h3 className="text-[11px] font-black uppercase tracking-widest text-orange-800">End of Day Deals</h3>
                            </div>
                            <p className="text-[13px] text-orange-950 line-clamp-2 leading-snug font-medium">{result.endOfDayDeals}</p>
                        </div>
                    )}
                </div>
                
                {placeId && <div className="pt-2 border-t border-border/20"><TribeContent placeId={placeId} /></div>}
            </CardContent>
            <CardFooter className="bg-muted p-4 border-t border-border/20 rounded-b-[var(--radius)]">
                <TooltipProvider>
                    <div className="flex flex-wrap gap-2 w-full justify-center">
                        <Button onClick={(e) => handleDirectionsClick(e)} className="flex-1 min-w-[140px] font-bold h-11 rounded-xl shadow-lg shadow-black/5" size="default">
                            <Navigation className="mr-2 h-4 w-4" />
                            <span className="truncate text-sm">Take Me There</span>
                        </Button>

                        <div className="flex gap-2 shrink-0">
                            {!isSavedView ? (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button onClick={handleSave} variant="outline" size="icon" className="h-11 w-11 rounded-xl border-border/60 hover:text-red-500 hover:bg-red-50 transition-colors" disabled={!user || isSaving}>
                                            <Heart className={cn("h-5 w-5", isSaving && "animate-pulse")} />
                                        </Button>
                                    </TooltipTrigger>
                                    {!user && <TooltipContent><p>Sign in to save</p></TooltipContent>}
                                </Tooltip>
                            ) : (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="icon" className="h-11 w-11 rounded-xl text-destructive hover:bg-destructive/5" onClick={(e) => e.stopPropagation()}>
                                            <Trash2 className="h-5 w-5" />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle className="text-xl font-black">Remove Spot?</AlertDialogTitle>
                                            <AlertDialogDescription className="text-base">
                                                This will permanently delete <strong>{name}</strong> from your collection.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter className="mt-4">
                                            <AlertDialogCancel className="rounded-xl font-bold">Keep It</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleDelete} className="rounded-xl font-bold bg-destructive hover:bg-destructive/90">Delete Spot</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}

                            {placeId && (
                                <Dialog onOpenChange={(open) => { if (!open) router.refresh() }}>
                                    <DialogTrigger asChild>
                                        <Button variant="secondary" size="icon" className="h-11 w-11 rounded-xl border-border/40" disabled={!user}>
                                            <MessageSquarePlus className="h-5 w-5" />
                                        </Button>
                                    </DialogTrigger>
                                    {user && (
                                        <DialogContent className="sm:max-w-md rounded-3xl">
                                            <DialogHeader>
                                                <DialogTitle className="text-2xl font-black">Recommend {name}</DialogTitle>
                                                <DialogDescription className="text-base">
                                                    Share a quick tip or full review with the tribe.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <RecommendationForm placeId={placeId} placeName={name} placeAddress={address} />
                                        </DialogContent>
                                    )}
                                </Dialog>
                            )}
                        </div>
                    </div>
                 </TooltipProvider>
            </CardFooter>
    </Card>
  );
}

/**
 * Branded cover used when a place has no usable photo. Deterministic per name so
 * the same spot always gets the same colours, and it fills whatever card width
 * the grid gives it.
 */
function PlaceCover({ name }: { name: string }) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  const from = `hsl(${hash} 62% 24%)`;
  const to = `hsl(${(hash + 48) % 360} 68% 34%)`;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
      aria-hidden
    >
      <div
        className="absolute inset-0 opacity-40"
        style={{ backgroundImage: 'radial-gradient(circle at 75% 15%, rgba(255,255,255,0.55), transparent 55%)' }}
      />
      <div className="relative flex flex-col items-center gap-1.5 text-white/90">
        <MapPin className="h-6 w-6" />
        <span className="text-sm font-black tracking-[0.2em]">{initials || 'SL'}</span>
      </div>
      <span className="absolute bottom-2 right-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/60">
        Local spot
      </span>
    </div>
  );
}

