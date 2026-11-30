'use client';

import { RouteErrorFallback } from '@/components/route-error-fallback';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteErrorFallback {...props} />;
}

