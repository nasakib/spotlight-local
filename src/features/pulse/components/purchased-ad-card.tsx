
"use client";

import type { Establishment } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MapPin, Navigation, Star, Award } from "lucide-react";

interface PurchasedAdCardProps {
  adData: Establishment;
}

export function PurchasedAdCard({ adData }: PurchasedAdCardProps) {
  const { name, description, rating, address, placeId, photoUrls } = adData;

  const encodedName = encodeURIComponent(name);
  const encodedAddress = encodeURIComponent(address);
  
  const placeUrl = placeId
    ? `https://www.google.com/maps/search/?api=1&query=${encodedName}&query_place_id=${placeId}`
    : `https://www.google.com/maps/search/?api=1&query=${encodedName}, ${encodedAddress}`;
  
  const handleDirectionsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}`;
    window.open(mapsUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <Card className="w-full bg-card hover:bg-card transition-colors rounded-3xl border border-purple-500/50 shadow-sm shadow-purple-500/20 hover:shadow-purple-500/30 relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-1 h-full bg-purple-500/20 group-hover:bg-purple-500/40 transition-colors z-10 pointer-events-none" />
        <a href={placeUrl} target="_blank" rel="noopener noreferrer" className="block cursor-pointer relative z-0">
            <div className="relative">
                {photoUrls && photoUrls[0] && (
                    <div className="relative h-48 w-full">
                        <Image
                            src={photoUrls[0]}
                            alt={`Photo of ${name}`}
                            fill
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        />
                    </div>
                )}
                 <div className="absolute top-2 right-2">
                    <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-600 border border-yellow-500/50 gap-1.5 pl-2 pr-3 py-1 text-sm pointer-events-none">
                        <Award className="h-4 w-4" />
                        Sponsored
                    </Badge>
                </div>
            </div>

            <CardHeader>
                <div className="flex justify-between items-start gap-4">
                    <div className="min-w-0 flex-1">
                        <CardTitle className="text-2xl font-bold text-primary group-hover:underline break-words break-all truncate">{name}</CardTitle>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                        <Badge variant="secondary" className="flex items-center gap-1.5 pt-1.5 pb-1.5 pl-2 pr-3">
                            <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                            <span className="font-semibold text-base">{rating.toFixed(1)}</span>
                        </Badge>
                    </div>
                </div>
                <CardDescription className="pt-2 break-words break-all">{description}</CardDescription>
            </CardHeader>
            <CardContent>
                 <div className="flex items-start gap-3 text-muted-foreground">
                    <MapPin className="h-5 w-5 mt-0.5 shrink-0" />
                    <p className="text-sm break-words break-all">{address}</p>
                </div>
            </CardContent>
        </a>
        <CardFooter className="bg-muted p-4 flex flex-col sm:flex-row gap-3 rounded-b-3xl">
            <Button onClick={() => window.open(placeUrl, '_blank')} variant="outline" size="lg" className="w-full sm:flex-1">
                View Details
            </Button>
            <Button onClick={(e) => handleDirectionsClick(e)} className="w-full sm:flex-1" size="lg">
                <Navigation className="mr-2 h-4 w-4" />
                Directions
            </Button>
      </CardFooter>
    </Card>
  );
}

