'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Users, Sparkles, CreditCard, Loader2, MessageSquare, Bot, Shield, Tag, FileText, Trash2, LogOut, Link2, Copy, ExternalLink } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import Chat from '@/components/chat';
import { Switch } from '@/components/ui/switch';
import { toggleTribeAiAction } from '@/app/tribes/actions';
import type { TribeData } from '@/services/server/social';

interface TribeCardProps {
  tribe: TribeData;
  isUserJoined: boolean;
  onJoin: (tribeId: string, isAnonymous: boolean) => Promise<void>;
  onRequestJoin: (tribeId: string, code: string) => Promise<void>;
  onLeave?: (tribeId: string) => Promise<void>;
  onGenerateInvite?: (tribeId: string, maxUses?: number) => Promise<string | null>;
  onSponsor: (tribeId: string, amount: number) => Promise<void>;
  onOpenChat: (tribe: TribeData) => Promise<void>;
  onDelete?: (tribeId: string) => Promise<void>;
  joiningIds: Set<string>;
  leavingIds: Set<string>;
  checkoutId: string | null;
  chatThreadIds: Map<string, string>;
}

export function TribeCard({
  tribe,
  isUserJoined,
  onJoin,
  onRequestJoin,
  onLeave,
  onGenerateInvite,
  onSponsor,
  onOpenChat,
  onDelete,
  joiningIds,
  leavingIds,
  checkoutId,
  chatThreadIds,
}: TribeCardProps) {
  const { user } = useUser();
  const [sponsorAmount, setSponsorAmount] = useState<number>(10);
  const [aiEnabled, setAiEnabled] = useState(tribe.isAiEnabled ?? true);
  const [isTogglingAi, setIsTogglingAi] = useState(false);
  const [isJoinDialogOpen, setIsJoinDialogOpen] = useState(false);
  const [joinAnonymously, setJoinAnonymously] = useState(tribe.isAnonymous ?? false);
  const [inviteCode, setInviteCode] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState<string>('10');
  const [generatedInviteCode, setGeneratedInviteCode] = useState('');
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  const isSponsorshipPending = !tribe.isSponsored;
  const progress = Math.min(((tribe.sponsorshipRaised || 0) / (tribe.sponsorshipGoal || 50)) * 100, 100);
  const isCreator = user?.uid === tribe.creatorId;
  const isLeaving = leavingIds.has(tribe.id);
  const canGenerateInvite = Boolean(isUserJoined && isCreator && onGenerateInvite);

  const handleJoin = async () => {
    if (tribe.isAnonymous) {
      if (!inviteCode.trim()) return;
      await onRequestJoin(tribe.id, inviteCode.trim());
    } else {
      await onJoin(tribe.id, joinAnonymously);
    }
    setIsJoinDialogOpen(false);
  };

  const handleGenerateInvite = async () => {
    if (!onGenerateInvite || isGeneratingInvite) return;

    setIsGeneratingInvite(true);
    setInviteCopied(false);
    try {
      const parsedMaxUses = Number.parseInt(inviteMaxUses, 10);
      const maxUses = Number.isFinite(parsedMaxUses) && parsedMaxUses > 0 ? parsedMaxUses : undefined;
      const code = await onGenerateInvite(tribe.id, maxUses);
      if (code) {
        setGeneratedInviteCode(code);
      }
    } finally {
      setIsGeneratingInvite(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!generatedInviteCode) return;

    try {
      await navigator.clipboard.writeText(generatedInviteCode);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 1500);
    } catch {
      setInviteCopied(false);
    }
  };

  return (
    <Card className={`transition-all duration-300 group shadow-sm flex flex-col ${tribe.isSponsored ? 'border-primary/40 bg-primary/5' : 'hover:border-primary/50'}`}>
      <CardHeader className="pb-2 flex-1">
        <div className="flex justify-between items-start">
          <CardTitle className="text-lg group-hover:text-primary transition-colors pr-4">
            <Link href={`/tribes/${tribe.id}`} className="hover:underline">
              {tribe.name}
            </Link>
          </CardTitle>
          <div className="flex flex-col gap-1 items-end">
            <div className="flex gap-2 items-center">
              {tribe.isSponsored && (
                <span className="bg-primary/20 text-primary text-[10px] font-bold uppercase px-2 py-1 rounded-full shrink-0 flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Featured
                </span>
              )}
              {user && user.uid === tribe.creatorId && onDelete && (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Delete Tribe</DialogTitle>
                      <DialogDescription>
                        Are you sure you want to delete &quot;{tribe.name}&quot;? This action cannot be undone and will permanently remove all members and chats.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <Button variant="destructive" onClick={() => onDelete(tribe.id)}>
                        Yes, Delete
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
            {tribe.isAnonymous && (
              <span className="bg-muted text-muted-foreground border border-border text-[10px] font-bold uppercase px-2 py-1 rounded-full shrink-0 flex items-center gap-1">
                <Shield className="h-3 w-3" /> Anonymous
              </span>
            )}
          </div>
        </div>
        <CardDescription className="line-clamp-2 mt-1 text-sm">
          {tribe.description || 'No description'}
        </CardDescription>
        
        {tribe.tags && tribe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
                {tribe.tags.map(tag => (
                    <span key={tag} className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md flex items-center gap-1">
                        <Tag className="h-2.5 w-2.5" /> {tag}
                    </span>
                ))}
            </div>
        )}
        
        {tribe.rules && (
             <div className="text-xs text-muted-foreground mt-2 bg-muted p-2 rounded border border-border/30">
                <span className="font-semibold flex items-center gap-1 mb-1 text-foreground"><FileText className="h-3 w-3" /> Rules</span>
                <p className="line-clamp-2 italic">{tribe.rules}</p>
             </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between items-center text-xs text-muted-foreground bg-muted p-2 rounded-md">
          <span className="flex items-center gap-1.5 font-medium">
            <Users className="h-3.5 w-3.5 text-primary/70" /> {tribe.memberCount} members
          </span>
          <div className="flex -space-x-1.5">
            {[1, 2, 3].map((i) => (
              <Avatar key={i} className="h-5 w-5 border border-background shadow-sm">
                <AvatarFallback className="text-[8px] bg-primary/10 text-primary">
                  {i}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
        </div>

        {/* AI Toggle — visible to all joined members */}
        {isUserJoined && (
          <div className="flex items-center justify-between bg-muted p-2.5 rounded-lg border border-border/30">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-primary/70" />
              <span className="text-xs font-semibold">Summon Spotlight AI (@spotlight)</span>
            </div>
            <Switch
              checked={aiEnabled}
              disabled={isTogglingAi}
              onCheckedChange={async (checked) => {
                if (!user) return;
                setIsTogglingAi(true);
                setAiEnabled(checked); // optimistic
                const idToken = await user.getIdToken();
                const result = await toggleTribeAiAction(idToken, tribe.id, user.uid, checked);
                if (result.error) {
                  setAiEnabled(!checked); // revert
                }
                setIsTogglingAi(false);
              }}
            />
          </div>
        )}
        
        {isUserJoined && isSponsorshipPending && (
          <div className="bg-muted p-3 rounded-lg border border-border/40 space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-muted-foreground">Sponsorship Goal</span>
              <span>${tribe.sponsorshipRaised || 0} / ${tribe.sponsorshipGoal || 50}</span>
            </div>
            <Progress value={progress} className="h-1.5" />
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" className="w-full h-8 text-xs font-bold border-primary/20 text-primary hover:bg-primary/5 mt-1">
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Sponsor Tribe
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Sponsor &quot;{tribe.name}&quot;</DialogTitle>
                  <DialogDescription>
                    Help your tribe reach its goal to be featured on the Spotlight Local platform! Featured tribes are visible to everyone.
                  </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                  <div className="flex justify-between text-sm font-semibold mb-2">
                    <span>Current Progress:</span>
                    <span>${tribe.sponsorshipRaised || 0} / ${tribe.sponsorshipGoal || 50} raised</span>
                  </div>
                  <Progress value={progress} className="h-2 mb-6" />
                  
                  <div className="space-y-2">
                    <Label>Contribution Amount ($)</Label>
                    <Input 
                      type="number" 
                      min="1" 
                      value={sponsorAmount} 
                      onChange={(e) => setSponsorAmount(Number(e.target.value))} 
                      placeholder="e.g. 10" 
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button 
                      onClick={() => onSponsor(tribe.id, sponsorAmount)} 
                      disabled={checkoutId === tribe.id || sponsorAmount <= 0}
                      className="w-full"
                  >
                    {checkoutId === tribe.id ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
                    Checkout with Stripe
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          {isUserJoined ? (
            <div className="w-full space-y-2">
              <div className="flex gap-2">
                <Dialog onOpenChange={(open) => { if (open) onOpenChat(tribe); }}>
                  <DialogTrigger asChild>
                    <Button
                      size="sm"
                      className="flex-1 text-xs h-9 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground shadow-none"
                    >
                      <MessageSquare className="h-4 w-4 mr-1.5" /> Open Chat
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[500px] h-[600px] p-0 overflow-hidden">
                    <DialogHeader className="sr-only">
                      <DialogTitle>Tribe Chat</DialogTitle>
                      <DialogDescription>Tribe chat thread</DialogDescription>
                    </DialogHeader>
                    <Chat
                      threadId={chatThreadIds.get(tribe.id) || `tribe_${tribe.id}`}
                      title={`${tribe.name} Chat`}
                    />
                  </DialogContent>
                </Dialog>

                <Button asChild size="sm" variant="outline" className="h-9 px-3 text-xs font-semibold">
                  <Link href={`/tribes/${tribe.id}`}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open
                  </Link>
                </Button>
              </div>

              <div className="flex gap-2">
                {canGenerateInvite && (
                  <Dialog
                    onOpenChange={(open) => {
                      if (!open) {
                        setGeneratedInviteCode('');
                        setInviteCopied(false);
                      }
                    }}
                  >
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline" className="h-8 text-xs font-semibold">
                        <Link2 className="h-3.5 w-3.5 mr-1" /> Invite
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Create Invite</DialogTitle>
                        <DialogDescription>
                          Generate a shareable invite code for {tribe.name}.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-3 py-1">
                        <div className="space-y-1.5">
                          <Label htmlFor={`invite-max-${tribe.id}`}>Max uses (optional)</Label>
                          <Input
                            id={`invite-max-${tribe.id}`}
                            type="number"
                            min="1"
                            value={inviteMaxUses}
                            onChange={(event) => setInviteMaxUses(event.target.value)}
                            placeholder="10"
                          />
                        </div>

                        {generatedInviteCode && (
                          <div className="rounded-lg border border-border/40 p-2.5 bg-muted space-y-2">
                            <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-muted-foreground">Invite Code</p>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-sm font-semibold">{generatedInviteCode}</span>
                              <Button type="button" size="sm" variant="secondary" className="h-7 text-xs" onClick={handleCopyInvite}>
                                <Copy className="h-3 w-3 mr-1" /> {inviteCopied ? 'Copied' : 'Copy'}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                      <DialogFooter>
                        <Button type="button" onClick={handleGenerateInvite} disabled={isGeneratingInvite}>
                          {isGeneratingInvite ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                          Generate Code
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}

                {onLeave && !isCreator && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs font-semibold text-destructive hover:text-destructive"
                    disabled={isLeaving}
                    onClick={() => onLeave(tribe.id)}
                  >
                    {isLeaving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <LogOut className="h-3.5 w-3.5 mr-1" />}
                    Leave
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Dialog open={isJoinDialogOpen} onOpenChange={setIsJoinDialogOpen}>
                <DialogTrigger asChild>
                    <Button
                        size="sm"
                        className="flex-1 text-xs h-9 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground shadow-none"
                        disabled={joiningIds.has(tribe.id) || !user}
                    >
                    {joiningIds.has(tribe.id) ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                        'Join Tribe'
                    )}
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Join {tribe.name}</DialogTitle>
                        <DialogDescription>You are about to join this tribe.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        {tribe.isAnonymous && (
                          <div className="space-y-2">
                            <Label htmlFor="invite-code">Invite Code</Label>
                            <Input
                              id="invite-code"
                              placeholder="Enter 8-character invite code"
                              value={inviteCode}
                              onChange={(e) => setInviteCode(e.target.value)}
                            />
                            <div className="text-xs text-muted-foreground">
                              This tribe is anonymous and requires an invite code to submit a join request.
                            </div>
                          </div>
                        )}
                        <div className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <Label className="text-base">Join Anonymously</Label>
                                <div className="text-sm text-muted-foreground">
                                    Hide your identity from other members.
                                    {tribe.isAnonymous && " This tribe requires anonymous joining."}
                                </div>
                            </div>
                            <Switch
                                checked={joinAnonymously}
                                onCheckedChange={setJoinAnonymously}
                                disabled={tribe.isAnonymous}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button 
                            onClick={handleJoin} 
                            disabled={joiningIds.has(tribe.id) || (tribe.isAnonymous && !inviteCode.trim())}
                        >
                            {joiningIds.has(tribe.id) ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                            {tribe.isAnonymous ? 'Request to Join' : 'Confirm Join'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

