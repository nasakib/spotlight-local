'use client';

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShoppingCart, Info, Store, ThumbsUp } from 'lucide-react';
import { useState } from 'react';

export interface Listing {
    id: string;
    title: string;
    description: string;
    price?: number;
    imageUrl?: string;
    sellerName?: string;
    initialVotes?: number;
    hasVotedInitially?: boolean;
}

export function ListingCard({ listing, onVote }: { listing: Listing, onVote?: (id: string) => Promise<void> }) {
    const { title, description, price, sellerName, imageUrl } = listing;
    const [votes, setVotes] = useState(listing.initialVotes || 0);
    const [hasVoted, setHasVoted] = useState(listing.hasVotedInitially || false);
    const [isVoting, setIsVoting] = useState(false);

    const handleVote = async () => {
        if (hasVoted || isVoting || !onVote) return;
        setIsVoting(true);
        try {
            await onVote(listing.id);
            setVotes(v => v + 1);
            setHasVoted(true);
        } catch (e) {
            console.error('Failed to vote', e);
        } finally {
            setIsVoting(false);
        }
    };

    return (
        <Card className="rounded-3xl overflow-hidden border-primary/10 hover:border-primary/30 transition-all group relative">
            <div className="aspect-video bg-muted flex items-center justify-center text-muted-foreground relative overflow-hidden">
                {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img 
                        src={imageUrl} 
                        alt={title} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                    />
                ) : (
                    <Store className="h-12 w-12 opacity-10 group-hover:scale-110 transition-transform duration-500" />
                )}
                {price !== undefined && (
                    <div className="absolute top-2 right-2 bg-primary/90 text-primary-foreground text-[10px] px-2 py-0.5 rounded-full font-bold shadow-sm">
                        ${price}
                    </div>
                )}
                {/* Vote Badge */}
                <div className="absolute top-2 left-2 bg-secondary/90 text-secondary-foreground text-[10px] px-2 py-0.5 rounded-full font-bold shadow-sm flex items-center gap-1">
                    <ThumbsUp className="h-3 w-3" /> {votes}
                </div>
            </div>
            <CardHeader className="p-4 pb-2">
                <div className="flex justify-between items-start min-w-0">
                    <CardTitle className="text-base group-hover:text-primary transition-colors truncate break-all break-words">{title}</CardTitle>
                </div>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1 truncate break-all">
                    <Store className="h-2.5 w-2.5 shrink-0" /> Sold by <span className="font-semibold truncate">{sellerName || 'Unknown'}</span>
                </p>
            </CardHeader>
            <CardContent className="p-4 pt-0">
                <p className="text-xs text-muted-foreground leading-relaxed break-words break-all">{description}</p>
            </CardContent>
            <CardFooter className="p-4 pt-0 flex gap-2 rounded-b-3xl">
                <Button size="sm" className="flex-1 h-8 text-[10px] bg-primary hover:bg-primary/90 shadow-none rounded-xl">
                    <ShoppingCart className="h-3 w-3 mr-1.5" /> Buy Now
                </Button>
                <Button 
                    size="sm" 
                    variant={hasVoted ? "default" : "outline"} 
                    className="flex-1 h-8 text-[10px] rounded-xl"
                    onClick={handleVote}
                    disabled={hasVoted || isVoting || !onVote}
                >
                    <ThumbsUp className="h-3 w-3 mr-1.5" /> {hasVoted ? 'Voted' : 'Vote'}
                </Button>
                <Button size="sm" variant="outline" className="h-8 w-8 p-0 border-primary/20 hover:bg-primary/5 hover:text-primary rounded-xl">
                    <Info className="h-3 w-3" />
                </Button>
            </CardFooter>
        </Card>
    );
}

