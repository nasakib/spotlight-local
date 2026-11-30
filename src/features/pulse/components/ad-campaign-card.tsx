'use client';

import { Card, CardHeader, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Award, Share2, MapPin, Loader2 } from "lucide-react";
import type { AdCampaign } from "@/services/server/commerce/ads";
import { Button } from "@/components/ui/button";
import { useToast } from "@/shared/hooks/use-toast";
import { rewardFacilitatorAction } from "@/app/actions/commerce";
import { useUser } from "@/shared/providers/firebase/provider";
import { useState } from "react";
import Link from "next/link";

const TIER_LABELS: Record<string, string> = {
  local: 'Neighborhood',
  town: 'Town',
  city: 'City',
  state: 'Statewide',
  nation: 'Nationwide',
  world: 'Global',
};

export function AdCampaignCard({ campaign }: { campaign: AdCampaign }) {
  const { user } = useUser();
  const { toast } = useToast();
  const [isSharing, setIsSharing] = useState(false);

  const handleShare = async () => {
    if (!user) return toast({ title: 'Sign in to share' });
    
    setIsSharing(true);
    try {
      const idToken = await user.getIdToken();
      const res = await rewardFacilitatorAction(idToken, user.uid, campaign.id);
      if (res.success) {
        toast({ title: 'Ad Shared!', description: 'You earned credits for sharing this promotion!' });
      }
    } catch {
      // ignore
    } finally {
      setIsSharing(false);
    }
  };

  const tierLabel = TIER_LABELS[campaign.tier] || campaign.tier;
  const locationLine = [campaign.city, campaign.state].filter(Boolean).join(', ');

  return (
    <Card className="w-full bg-card/80 backdrop-blur-sm hover:bg-card transition-all duration-200 rounded-2xl border border-border/20 shadow-sm hover:shadow-md relative overflow-hidden group">
      {/* Subtle accent stripe */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-yellow-500/40 via-amber-400/60 to-yellow-500/40 group-hover:from-yellow-500/60 group-hover:via-amber-400/80 group-hover:to-yellow-500/60 transition-colors" />
      
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-600 border border-yellow-500/30 gap-1 pl-1.5 pr-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider pointer-events-none">
            <Award className="h-3 w-3" />
            Promoted
          </Badge>
          <Badge variant="outline" className="text-[10px] font-bold text-muted-foreground border-border/20 uppercase tracking-widest py-0.5">
            {tierLabel}
          </Badge>
        </div>

        <CardDescription className="pt-3 break-words text-[15px] leading-relaxed text-foreground/90 font-normal">
          {campaign.content}
        </CardDescription>

        {/* Location line */}
        {locationLine && (
          <div className="flex items-center gap-1 pt-2">
            <MapPin className="h-3 w-3 text-muted-foreground/60" />
            <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground/60">{locationLine}</span>
          </div>
        )}
      </CardHeader>

      <CardFooter className="px-4 pb-4 pt-2 flex gap-2">
        <Link href={`/business/${campaign.businessId}/order`} className="flex-1">
          <Button variant="default" size="sm" className="w-full font-semibold text-xs h-9">
            Order Ahead
          </Button>
        </Link>
        <Button onClick={handleShare} disabled={isSharing} variant="ghost" size="sm" className="text-xs h-9 text-muted-foreground hover:text-foreground gap-1.5">
          {isSharing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
          Share & Earn
        </Button>
      </CardFooter>
    </Card>
  );
}

