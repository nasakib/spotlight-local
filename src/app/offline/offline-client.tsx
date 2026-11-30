'use client';

import { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, CalendarDays, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function OfflineClient() {
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleRetry = () => {
    if (navigator.onLine) {
      window.location.href = '/pulse';
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-6 text-center animate-in fade-in duration-500">
      <div className="w-full max-w-md">
        {/* Branding */}
        <div className="mb-8">
          <div className="mx-auto w-20 h-20 bg-gradient-to-br from-purple-600 to-purple-800 rounded-3xl flex items-center justify-center mb-6 shadow-2xl shadow-purple-500/20">
            <WifiOff className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl font-black tracking-tight mb-2 bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
            You&apos;re Offline
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed max-w-xs mx-auto">
            No worries — your saved plans are still here. 
            Reconnect when you&apos;re ready to explore more.
          </p>
        </div>

        {/* Plan access card */}
        <div className="bg-card border border-primary/10 rounded-3xl p-6 mb-6 shadow-lg">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-primary/10 p-2.5 rounded-xl">
              <CalendarDays className="h-5 w-5 text-primary" />
            </div>
            <div className="text-left">
              <h3 className="font-bold text-sm">Your Daily Plan</h3>
              <p className="text-xs text-muted-foreground">Cached for offline access</p>
            </div>
          </div>
          <Button asChild variant="outline" className="w-full rounded-xl font-bold border-primary/20 text-primary hover:bg-primary/5">
            <Link href="/planner">
              <CalendarDays className="h-4 w-4 mr-2" />
              View My Plan
            </Link>
          </Button>
        </div>

        {/* Connection status */}
        <div className={`rounded-2xl p-4 mb-6 border ${isOnline ? 'bg-green-500/5 border-green-500/20' : 'bg-muted border-border/40'}`}>
          <div className="flex items-center justify-center gap-2">
            <div className={`h-2 w-2 rounded-full ${isOnline ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`} />
            <span className={`text-xs font-bold ${isOnline ? 'text-green-600' : 'text-muted-foreground'}`}>
              {isOnline ? 'Connection restored!' : 'No internet connection'}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3">
          <Button 
            onClick={handleRetry} 
            size="lg" 
            className="w-full h-12 rounded-2xl font-bold shadow-lg shadow-primary/10"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            {isOnline ? 'Go to Pulse' : 'Try Reconnecting'}
          </Button>
        </div>

        {/* Footer */}
        <div className="mt-10 flex items-center justify-center gap-1.5 text-muted-foreground/40">
          <Sparkles className="h-3 w-3" />
          <span className="text-[10px] font-bold uppercase tracking-widest">sL</span>
        </div>
      </div>
    </div>
  );
}

