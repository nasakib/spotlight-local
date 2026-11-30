import { Loader2 } from 'lucide-react';

/**
 * Shared loading fallback for route-level loading.tsx files.
 * Renders a centered spinner with consistent styling.
 *
 * Usage in any route's loading.tsx:
 * ```tsx
 * import { RouteLoadingFallback } from '@/components/route-loading-fallback';
 * export default function Loading() {
 *   return <RouteLoadingFallback />;
 * }
 * ```
 */
export function RouteLoadingFallback() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground font-medium animate-in fade-in duration-700">
        Loading…
      </p>
    </div>
  );
}

