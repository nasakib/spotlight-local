import type { PublicPlan } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { deletePublicPlanAction } from '@/app/pulse/actions/plans';
import { useToast } from '@/shared/hooks/use-toast';
import { useState } from 'react';
import { decryptMessageContent } from '@/shared/utils/message-crypto';

export function PublicPlanCard({ plan, onDelete }: { plan: PublicPlan, onDelete?: (id: string) => void }) {
    const { publicTitle, proposer, createdAt } = plan;
    const actorContext = useOptionalActor();
    const activeActor = actorContext?.activeActor;
    const { toast } = useToast();
    const [decryptedTitle, setDecryptedTitle] = useState<string | null>(null);

    const isEncrypted = typeof publicTitle === 'string' && publicTitle.startsWith('enc:v1:');
    const displayTitle = decryptedTitle || (isEncrypted ? 'A Local Plan' : publicTitle);

    const handleDecrypt = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isEncrypted) {
            const decrypted = await decryptMessageContent(publicTitle as string);
            if (decrypted && !decrypted.startsWith('enc:v1:')) {
                setDecryptedTitle(decrypted);
                toast({ title: 'Plan title decrypted' });
            } else {
                toast({ title: 'Decryption failed', variant: 'destructive' });
            }
        }
    };

    const handleDelete = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!activeActor) return;
        if (!window.confirm('Are you sure you want to delete this plan?')) return;

        try {
            const res = await deletePublicPlanAction(plan.id, activeActor.id);
            if (res.error) throw new Error(res.error);
            toast({ title: 'Plan deleted successfully' });
            if (onDelete) onDelete(plan.id);
        } catch (err: unknown) {
            toast({ title: 'Failed to delete plan', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' });
        }
    };

    return (
        <Link href={`/plan/${plan.id}`} className="block w-full">
            <Card className="w-full bg-card hover:bg-card/80 transition-colors p-4 rounded-3xl border border-border/50 shadow-sm relative overflow-hidden group">
                 <div className="absolute top-0 left-0 w-1 h-full bg-primary/10 group-hover:bg-primary/30 transition-colors" />
                 <CardHeader className="p-0 mb-3 z-10 relative">
                     <div className="flex flex-wrap items-start gap-3">
                        <Link href={`/users/${proposer.userId}`} className="shrink-0" onClick={(e) => e.stopPropagation()}>
                            <Avatar className="h-10 w-10 hover:opacity-80 transition-opacity">
                                <AvatarImage src={proposer.userPhotoURL ?? ''} alt={proposer.userName} />
                                <AvatarFallback className="bg-primary/10 text-primary font-bold">{proposer.userName.charAt(0)}</AvatarFallback>
                            </Avatar>
                        </Link>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <Link href={`/users/${proposer.userId}`} className="font-bold text-[14px] hover:underline truncate break-all" onClick={(e) => e.stopPropagation()}>
                                    {proposer.userName}
                                </Link>
                                <span className="text-muted-foreground text-sm shrink-0">·</span>
                                <span className="text-[12px] text-muted-foreground shrink-0">
                                    {createdAt ? formatDistanceToNow(new Date(createdAt), { addSuffix: false }) : ''}
                                </span>
                            </div>
                            <p className="text-[13px] text-muted-foreground mt-0.5 truncate break-all">
                                Proposed a plan
                            </p>
                        </div>
                        {activeActor && activeActor.id === proposer.userId && (
                            <button
                                onClick={handleDelete}
                                className="h-8 w-8 rounded-full hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors shrink-0"
                                title="Delete Plan"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                        {isEncrypted && !decryptedTitle && (
                            <button
                                onClick={handleDecrypt}
                                className="h-8 rounded-full bg-primary/10 px-3 flex items-center justify-center text-primary hover:bg-primary/20 transition-colors shrink-0 text-xs font-bold ml-auto sm:ml-0"
                                title="Decrypt Plan"
                            >
                                Decrypt
                            </button>
                        )}
                    </div>
                 </CardHeader>
                 <CardContent className="p-0">
                      <h3 className="font-bold text-lg leading-tight break-words break-all">{displayTitle}</h3>
                 </CardContent>
            </Card>
        </Link>
    );
}

export function PulseCardSkeleton() {
    return (
        <div className="flex gap-4 w-full animate-pulse">
            <div className="h-12 w-12 rounded-full shrink-0 bg-muted" />
            <div className="space-y-3 flex-1">
                <div className="flex gap-2">
                    <div className="h-4 w-24 bg-muted rounded" />
                    <div className="h-4 w-16 bg-muted rounded" />
                </div>
                <div className="h-4 w-full bg-muted rounded" />
                <div className="h-4 w-5/6 bg-muted rounded" />
                <div className="h-8 w-24 mt-3 rounded-full bg-muted" />
            </div>
        </div>
    );
}

