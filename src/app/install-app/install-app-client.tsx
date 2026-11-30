'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Download, Share, PlusSquare, ArrowRight, CheckCircle2, Gift, AlertCircle, MoreVertical, MonitorDown } from 'lucide-react';
import { useSidebar } from '@/components/ui/sidebar';
import { claimPwaInstallReward } from '@/services/server/social/economics';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { doc, onSnapshot } from 'firebase/firestore';

export default function InstallAppClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setOpenMobile, setOpen } = useSidebar();
  const { user } = useUser();
  const { firestore } = useFirebase();
  const { toast } = useToast();
  
  const [deferredPrompt, setDeferredPrompt] = useState<unknown>(null);
  const [os, setOs] = useState<'ios' | 'android' | 'desktop' | 'unknown'>('unknown');
  const [browser, setBrowser] = useState<'safari' | 'chrome' | 'firefox' | 'other'>('other');
  const [isStandalone, setIsStandalone] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [hasClaimedReward, setHasClaimedReward] = useState(false);

  useEffect(() => {
    if (searchParams?.get('openSidebar') === '1') {
      setOpenMobile(true);
      setOpen(true);
    }

    if (typeof window !== 'undefined') {
      const isPWA = window.matchMedia('(display-mode: standalone)').matches || ('standalone' in window.navigator && !!(window.navigator as unknown as { standalone: boolean }).standalone);
      setIsStandalone(isPWA);

      const ua = window.navigator.userAgent.toLowerCase();
      
      // OS Detection
      if (/ipad|iphone|ipod/.test(ua) && !('MSStream' in window)) {
        setOs('ios');
      } else if (/android/.test(ua)) {
        setOs('android');
      } else if (/windows|macintosh|linux/.test(ua)) {
        setOs('desktop');
      }

      // Browser Detection
      if (/crios|chrome|crmo/i.test(ua) && !/edg/i.test(ua)) {
        setBrowser('chrome');
      } else if (/fxios|firefox|focus/i.test(ua)) {
        setBrowser('firefox');
      } else if (/safari/i.test(ua) && !/chrome|crios|crmo|fxios|firefox|focus|edg/i.test(ua)) {
        setBrowser('safari');
      } else {
        setBrowser('other');
      }
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [searchParams, setOpenMobile, setOpen]);

  useEffect(() => {
    if (!user || user.isAnonymous || !firestore) {
      setHasClaimedReward(false);
      return;
    }

    const userRef = doc(firestore, 'users', user.uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        const userData = snapshot.data();
        setHasClaimedReward(Boolean(userData?.hasClaimedPwaReward));
      },
      () => {
        // If the listener fails, keep current claim state.
      }
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [user, firestore]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    
    const promptEvent = deferredPrompt as unknown as { prompt: () => void, userChoice: Promise<{ outcome: string }> };
    promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleClaimReward = async () => {
    if (!user || user.isAnonymous) {
      toast({ title: 'Please sign in to claim your reward', variant: 'destructive' });
      router.push('/signin?redirect=/install-app');
      return;
    }

    if (hasClaimedReward) {
      toast({ title: 'Notice', description: 'You have already claimed this install reward.' });
      return;
    }

    setIsClaiming(true);
    try {
      const result = await claimPwaInstallReward(user.uid);
      if (result.success) {
        setHasClaimedReward(true);
        router.refresh();
        toast({ title: 'Reward Claimed!', description: result.message });
      } else {
        if (result.message.toLowerCase().includes('already claimed')) {
          setHasClaimedReward(true);
        }
        toast({ title: 'Notice', description: result.message });
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to claim reward.', variant: 'destructive' });
    } finally {
      setIsClaiming(false);
    }
  };

  const renderInstallationInstructions = () => {
    if (os === 'ios') {
      return (
        <div className="bg-primary/5 rounded-2xl p-6 text-left border border-primary/10">
          <h3 className="font-bold mb-4 flex items-center gap-2 text-primary">
            iOS Installation Guide
          </h3>
          <ol className="space-y-4 text-sm text-muted-foreground font-medium">
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">1</span>
              <span>Tap the <Share className="inline h-4 w-4 mx-1 text-blue-500" /> Share button {browser === 'chrome' ? 'in the top right' : 'at the bottom'}.</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">2</span>
              <span>Scroll down and tap <strong className="text-foreground">&quot;Add to Home Screen&quot;</strong> <PlusSquare className="inline h-4 w-4 mx-1" /></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">3</span>
              <span>Tap <strong className="text-foreground">&quot;Add&quot;</strong> in the top right.</span>
            </li>
          </ol>
          {browser !== 'safari' && (
            <p className="mt-4 text-xs text-primary/80 italic">
              Note: This works on iOS 16.4+ for third-party browsers like Chrome and Firefox. For older iOS versions, please open this link in Safari.
            </p>
          )}
        </div>
      );
    }

    if (os === 'android') {
      return (
        <div className="bg-primary/5 rounded-2xl p-6 text-left border border-primary/10">
          <h3 className="font-bold mb-4 flex items-center gap-2 text-primary">
            Android Installation Guide
          </h3>
          <ol className="space-y-4 text-sm text-muted-foreground font-medium">
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">1</span>
              <span>Tap the <MoreVertical className="inline h-4 w-4 mx-1 text-foreground" /> menu icon in your browser (usually top right or bottom right).</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">2</span>
              <span>Tap <strong className="text-foreground">&quot;Install App&quot;</strong> or <strong className="text-foreground">&quot;Add to Home screen&quot;</strong>.</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">3</span>
              <span>Follow the on-screen prompt to install.</span>
            </li>
          </ol>
        </div>
      );
    }

    return (
      <div className="bg-primary/5 rounded-2xl p-6 text-left border border-primary/10">
        <h3 className="font-bold mb-4 flex items-center gap-2 text-primary">
          Desktop Installation Guide
        </h3>
        <ol className="space-y-4 text-sm text-muted-foreground font-medium">
          <li className="flex items-center gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">1</span>
            <span>Look for the <MonitorDown className="inline h-4 w-4 mx-1 text-foreground" /> install icon in the right side of your address bar.</span>
          </li>
          <li className="flex items-center gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">2</span>
            <span>Click it and select <strong className="text-foreground">&quot;Install&quot;</strong>.</span>
          </li>
          <li className="flex items-center gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/20 text-primary font-black text-xs shrink-0">3</span>
            <span>If you don&apos;t see the icon, open your browser menu (usually three dots or lines) and select <strong className="text-foreground">&quot;Install Spotlight Local&quot;</strong>.</span>
          </li>
        </ol>
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-4 text-center animate-in fade-in zoom-in duration-500">
      <div className="w-full max-w-md bg-card border border-primary/10 rounded-3xl p-8 shadow-2xl">
        <div className="mx-auto w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6 shadow-inner">
          <Download className="h-8 w-8 text-primary" />
        </div>
        
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">Install Spotlight Local</h1>
        <p className="text-muted-foreground text-sm sm:text-base mb-6">
          Get the full native experience on your device. Faster access, offline capabilities, and instant notifications.
        </p>

        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 mb-8 text-left">
          <div className="flex items-start gap-3">
            <Gift className="h-6 w-6 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-primary mb-1">Install Bonus: 100 Credits!</h3>
              <p className="text-xs text-muted-foreground mb-3">
                Download the app and sign in to claim your one-time reward of 100 credits.
              </p>
              {isStandalone && (
                <Button 
                  size="sm" 
                  onClick={handleClaimReward} 
                  disabled={isClaiming || hasClaimedReward}
                  className="rounded-full h-8 text-xs font-bold"
                >
                  {hasClaimedReward ? 'Already Claimed' : isClaiming ? 'Claiming...' : 'Claim My 100 Credits'}
                </Button>
              )}
            </div>
          </div>
        </div>

        {isStandalone ? (
          <div className="bg-green-500/10 border border-green-500/20 rounded-2xl p-6 mb-6">
            <CheckCircle2 className="h-10 w-10 text-green-500 mx-auto mb-3" />
            <h3 className="font-bold text-green-600 mb-1">App Installed!</h3>
            <p className="text-xs text-green-600/80">You are currently using the installed version of Spotlight Local.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {deferredPrompt ? (
              <Button 
                size="lg" 
                className="w-full h-14 text-base font-bold rounded-2xl shadow-lg hover:scale-105 transition-transform" 
                onClick={handleInstallClick}
              >
                <Download className="h-5 w-5 mr-2" /> Install App Now
              </Button>
            ) : (
              renderInstallationInstructions()
            )}
          </div>
        )}

        <div className="mt-8 pt-4 border-t border-border/40 text-[10px] text-muted-foreground flex items-start gap-2 text-left leading-relaxed">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 opacity-50" />
          <p className="opacity-70">
            <strong>IOU Disclaimer:</strong> Whenever Spotlight Local subsidizes connections or issues promotional credits (like the PWA install reward), we operate on an IOU basis. We will only be able to honor these IOUs and payouts based on what we can afford and the available platform funds at the time of redemption.
          </p>
        </div>

        <div className="mt-4 pt-4 border-t border-border/40">
          <Button variant="ghost" onClick={() => router.push('/search')} className="text-muted-foreground hover:text-primary">
            Skip for now <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </div>
    </div>
  );
}

