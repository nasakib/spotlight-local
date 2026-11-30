'use client';

import { Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/shared/utils';

type BannerVariant = 'default' | 'destructive' | 'info' | 'success' | 'warning';

interface LocationSharingBannerProps {
  title: string;
  description: string;
  className?: string;
  variant?: BannerVariant;
}

export function LocationSharingBanner({
  title,
  description,
  className,
  variant = 'info',
}: LocationSharingBannerProps) {
  return (
    <Alert variant={variant} className={cn('rounded-2xl', className)}>
      <Info className="h-4 w-4" />
      <AlertTitle className="text-sm font-semibold">{title}</AlertTitle>
      <AlertDescription className="text-xs leading-relaxed">{description}</AlertDescription>
    </Alert>
  );
}

