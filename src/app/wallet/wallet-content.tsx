'use client';

import React, { useState, useEffect } from 'react';
import { Heart, Zap, ChevronRight, ShieldCheck, CreditCard, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/shared/hooks/use-toast';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { useUser } from '@/shared/providers/firebase/provider';
import { FiatOnramp } from '@/features/web3/FiatOnramp';

/**
 * Wallet page content — extracted for lazy loading via next/dynamic.
 * Uses window.location.search and window.history.replaceState (ssr: false).
 */
export default function WalletPageContent() {
  const { toast } = useToast();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const { user } = useUser();
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success')) {
      toast({ title: 'Payment successful!', description: 'Your credits will appear shortly.', className: 'bg-green-500 text-white' });
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (params.get('canceled')) {
      toast({ title: 'Payment canceled', description: 'Your transaction was canceled.', variant: 'destructive' });
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [toast]);

  const handlePurchase = async (planName: string, credits: number) => {
    if (!activeActor) {
      toast({ title: 'Please sign in to purchase credits', variant: 'destructive' });
      return;
    }
    
    setIsProcessing(true);
    toast({
      title: "Processing Payment...",
      description: `Opening secure checkout for ${credits} credits...`,
    });
    
    try {
      if (!user) {
        toast({ title: 'Please sign in to purchase credits', variant: 'destructive' });
        setIsProcessing(false);
        return;
      }
      const idToken = await user.getIdToken();
      const res = await fetch('/api/checkout/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          amount: credits,
          actorId: activeActor.id,
          userType: activeActor.type,
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data.error || 'Failed to create checkout session');
      }
    } catch (e: unknown) {
      toast({ title: 'Checkout Error', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto py-8 sm:py-12 px-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* Header & Balance */}
      <div className="md-surface rounded-[var(--radius)] p-6 sm:p-8 mb-8 flex flex-col sm:flex-row items-center justify-between gap-6 relative overflow-hidden border border-primary/20">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-background to-accent/10 opacity-50 pointer-events-none" />
        
        <div className="relative z-10 flex items-center gap-5 w-full sm:w-auto">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 shadow-inner">
            <Heart className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-1">Current Balance</h2>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl sm:text-5xl font-black text-foreground tracking-tighter">{activeActor?.balance?.toLocaleString() || 0}</span>
              <span className="text-lg font-bold text-primary">Credits</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 w-full sm:w-auto flex flex-col gap-2">
          <Button variant="outline" className="w-full sm:w-auto rounded-full font-bold shadow-sm" disabled>
            View Transaction History
          </Button>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground justify-center sm:justify-start">
            <ShieldCheck className="h-3 w-3" /> Secure Wallet
          </div>
        </div>
      </div>

      <div className="text-center mb-10">
        <h1 className="text-3xl font-black tracking-tight mb-3">Power Up Your Experience</h1>
        <p className="text-muted-foreground max-w-lg mx-auto">
          Credits allow you to use premium AI features, instantly connect with business owners, and highlight your pulses in the local pulse.
        </p>
      </div>

      {/* Pricing Packages */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Starter Pack */}
        <div className="md-surface rounded-[var(--radius)] p-6 flex flex-col border border-border/40 hover:border-primary/30 transition-all hover:-translate-y-1 hover:shadow-xl group">
          <div className="mb-4">
            <h3 className="text-xl font-black mb-1">Starter</h3>
            <p className="text-sm text-muted-foreground">Perfect for trying things out.</p>
          </div>
          <div className="mb-6 flex items-end gap-1">
            <span className="text-4xl font-black tracking-tighter">$4.99</span>
            <span className="text-muted-foreground font-medium pb-1">/ one-time</span>
          </div>
          <div className="mb-8 p-4 bg-muted/50 rounded-2xl flex items-center gap-3">
            <Heart className="h-6 w-6 text-primary" />
            <div>
              <div className="font-black text-lg leading-none">50 Credits</div>
              <div className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider mt-1">~10¢ per credit</div>
            </div>
          </div>
          <Button onClick={() => handlePurchase('Starter', 50)} disabled={isProcessing} className="w-full mt-auto rounded-full font-bold transition-all h-12 shadow-md">
            {isProcessing ? <Loader2 className="animate-spin h-4 w-4" /> : <>Buy Now <ChevronRight className="h-4 w-4 ml-1" /></>}
          </Button>
        </div>

        {/* Popular Pack */}
        <div className="md-surface rounded-[var(--radius)] p-6 flex flex-col border-2 border-primary relative shadow-lg hover:-translate-y-1 transition-all group overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary via-accent to-primary" />
          <div className="absolute top-0 right-6 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-b-lg">
            Most Popular
          </div>
          
          <div className="mb-4 mt-2">
            <h3 className="text-xl font-black mb-1 flex items-center gap-2">Power User <Zap className="h-4 w-4 text-yellow-500 fill-yellow-500" /></h3>
            <p className="text-sm text-muted-foreground">Best value for active locals.</p>
          </div>
          <div className="mb-6 flex items-end gap-1">
            <span className="text-4xl font-black tracking-tighter">$19.99</span>
            <span className="text-muted-foreground font-medium pb-1">/ one-time</span>
          </div>
          <div className="mb-8 p-4 bg-primary/10 rounded-2xl flex items-center gap-3 border border-primary/20">
            <Heart className="h-8 w-8 text-primary" />
            <div>
              <div className="font-black text-xl leading-none">250 Credits</div>
              <div className="text-[11px] text-primary font-bold uppercase tracking-wider mt-1">~8¢ per credit (Save 20%)</div>
            </div>
          </div>
          <Button onClick={() => handlePurchase('Power', 250)} disabled={isProcessing} size="lg" className="w-full mt-auto rounded-full font-black text-md shadow-xl hover:shadow-primary/25 h-12">
            {isProcessing ? <Loader2 className="animate-spin h-4 w-4" /> : <>Buy Now <ChevronRight className="h-4 w-4 ml-1" /></>}
          </Button>
        </div>

        {/* Business Pack */}
        <div className="md-surface rounded-[var(--radius)] p-6 flex flex-col border border-border/40 hover:border-primary/30 transition-all hover:-translate-y-1 hover:shadow-xl group">
          <div className="mb-4">
            <h3 className="text-xl font-black mb-1">Business</h3>
            <p className="text-sm text-muted-foreground">High volume for brand growth.</p>
          </div>
          <div className="mb-6 flex items-end gap-1">
            <span className="text-4xl font-black tracking-tighter">$49.99</span>
            <span className="text-muted-foreground font-medium pb-1">/ one-time</span>
          </div>
          <div className="mb-8 p-4 bg-muted/50 rounded-2xl flex items-center gap-3">
            <Heart className="h-6 w-6 text-primary" />
            <div>
              <div className="font-black text-lg leading-none">800 Credits</div>
              <div className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider mt-1">~6¢ per credit (Save 40%)</div>
            </div>
          </div>
          <Button onClick={() => handlePurchase('Business', 800)} disabled={isProcessing} className="w-full mt-auto rounded-full font-bold transition-all h-12 shadow-md">
            {isProcessing ? <Loader2 className="animate-spin h-4 w-4" /> : <>Buy Now <ChevronRight className="h-4 w-4 ml-1" /></>}
          </Button>
        </div>
      </div>

      <FiatOnramp />

      <div className="mt-12 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-green-500" />
          <span>Payments are secured and encrypted.</span>
        </div>
        <div className="flex gap-2 items-center opacity-60">
          <CreditCard className="h-5 w-5" />
          <span className="font-bold text-xs">STRIPE</span>
        </div>
      </div>
    </div>
  );
}

