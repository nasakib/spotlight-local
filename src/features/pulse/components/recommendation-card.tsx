import type { Recommendation } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { MapPin } from 'lucide-react';
import Link from 'next/link';

export function RecommendationCard({ recommendation }: { recommendation: Recommendation }) {
  const { userId, placeName, userName, userPhotoURL, createdAt, review } = recommendation;
  return (
    <Card className="w-full bg-card hover:bg-card transition-colors p-4 rounded-3xl border border-border/50 shadow-sm relative overflow-hidden group">
         <div className="absolute top-0 left-0 w-1 h-full bg-secondary/20 group-hover:bg-secondary/40 transition-colors" />
         <CardHeader className="p-0 mb-3 z-10 relative">             <div className="flex items-center gap-3">
                <Link href={`/users/${userId}`} className="shrink-0">
                    <Avatar className="h-10 w-10 hover:opacity-80 transition-opacity">
                        <AvatarImage src={userPhotoURL ?? ''} alt={userName} />
                        <AvatarFallback className="bg-primary/10 text-primary font-bold">{userName.charAt(0)}</AvatarFallback>
                    </Avatar>
                </Link>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Link href={`/users/${userId}`} className="font-bold text-[14px] hover:underline truncate break-all">
                            {userName}
                        </Link>
                        <span className="text-muted-foreground text-sm shrink-0">·</span>
                        <span className="text-[12px] text-muted-foreground shrink-0">
                            {createdAt ? formatDistanceToNow(new Date(createdAt), { addSuffix: false }) : ''}
                        </span>
                    </div>
                    <p className="text-[13px] text-muted-foreground mt-0.5 truncate break-all">
                        Recommended <strong>{placeName}</strong>
                    </p>
                </div>
            </div>
        </CardHeader>
        <CardContent className="p-0">
             {review && <p className="text-[14px] leading-relaxed mb-3 break-words whitespace-pre-wrap break-all">&quot;{review}&quot;</p>}
             <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:bg-secondary/80 transition-colors">
                <MapPin className="h-3.5 w-3.5" />
                {placeName}
            </div>
        </CardContent>
    </Card>
  );
}

