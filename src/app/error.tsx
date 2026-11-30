'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // We could log the error to an error reporting service like Sentry here
    console.error('Global Error Boundary caught:', error);
  }, [error]);

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-500">
      <div className="bg-destructive/10 p-6 rounded-full mb-6 ring-8 ring-destructive/5">
        <AlertCircle className="h-12 w-12 text-destructive" />
      </div>
      <h2 className="text-3xl font-black tracking-tight mb-2">Unable to load this page</h2>
      <p className="text-muted-foreground max-w-md mx-auto mb-8 text-lg">
        We attempted to load the page, but encountered an unexpected issue. Our team has been notified, please try refreshing.
      </p>
      
      <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
        <Button 
            onClick={() => reset()} 
            size="lg" 
            className="w-full sm:w-auto font-bold"
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Try Again
        </Button>
        <Button 
            variant="outline" 
            size="lg" 
            asChild
            className="w-full sm:w-auto font-bold border-border/50 hover:bg-muted"
        >
          <Link href="/">
            <Home className="mr-2 h-4 w-4" /> Return Home
          </Link>
        </Button>
      </div>

      {error.digest && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <p className="text-xs text-muted-foreground/60">
            Error reference: <span className="font-mono font-semibold">{error.digest}</span>
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs h-7 text-muted-foreground/50 hover:text-foreground"
            onClick={() => {
              navigator.clipboard.writeText(error.digest || '').then(() => {
                const btn = document.getElementById('copy-error-btn');
                if (btn) btn.textContent = 'Copied!';
                setTimeout(() => { if (btn) btn.textContent = 'Copy Error Code'; }, 2000);
              });
            }}
          >
            <span id="copy-error-btn">Copy Error Code</span>
          </Button>
        </div>
      )}

      {process.env.NODE_ENV === 'development' && (
        <div className="mt-12 text-left bg-muted p-4 rounded-lg border border-border/50 max-w-2xl w-full overflow-auto">
            <p className="text-sm font-bold text-destructive mb-2 font-mono">Developer Details:</p>
            <pre className="text-[11px] text-muted-foreground whitespace-pre-wrap break-all font-mono">
                {error.message}
                {'\n\n'}
                {error.stack}
            </pre>
        </div>
      )}
    </div>
  );
}

