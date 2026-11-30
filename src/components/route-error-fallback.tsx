'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import Link from 'next/link';

/**
 * Shared error fallback component for route-level error boundaries.
 * Renders a consistent "something went wrong" UI with retry/home actions.
 *
 * Usage in any route's error.tsx:
 * ```tsx
 * 'use client';
 * import { RouteErrorFallback } from '@/components/route-error-fallback';
 * export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
 *   return <RouteErrorFallback {...props} />;
 * }
 * ```
 */
export function RouteErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[RouteError]', error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-500">
      <div className="bg-destructive/10 p-5 rounded-full mb-6 ring-8 ring-destructive/5">
        <AlertCircle className="h-10 w-10 text-destructive" />
      </div>
      <h2 className="text-2xl font-black tracking-tight mb-2">
        Unable to load this page
      </h2>
      <p className="text-muted-foreground max-w-md mx-auto mb-8 text-base">
        Something went wrong while loading this section. Please try again or
        head back home.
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
        <p className="mt-6 text-xs text-muted-foreground/60">
          Error reference:{' '}
          <span className="font-mono font-semibold">{error.digest}</span>
        </p>
      )}

      {process.env.NODE_ENV === 'development' && (
        <div className="mt-8 text-left bg-muted p-4 rounded-lg border border-border/50 max-w-2xl w-full overflow-auto">
          <p className="text-sm font-bold text-destructive mb-2 font-mono">
            Developer Details:
          </p>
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

