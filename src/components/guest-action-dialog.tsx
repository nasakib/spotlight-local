'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface GuestActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  redirectTo?: string;
}

export function GuestActionDialog({
  open,
  onOpenChange,
  title = 'Create an account to interact',
  description = 'Guests can explore the pulse, maps, and events. Create a full account to vote, post, save events, and join plans without losing your guest session.',
  redirectTo = '/pulse',
}: GuestActionDialogProps) {
  const encodedRedirect = encodeURIComponent(redirectTo);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-3xl border border-border/20 bg-background/95 p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 via-background to-accent/10 px-6 py-5 border-b border-border/20">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Member Feature
          </div>
          <DialogHeader className="mt-4 text-left">
            <DialogTitle className="text-2xl font-black tracking-tight">{title}</DialogTitle>
            <DialogDescription className="pt-2 text-sm leading-relaxed text-muted-foreground">
              {description}
            </DialogDescription>
          </DialogHeader>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div className="rounded-2xl border border-border/20 bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Google OAuth and email/password are the supported sign-in methods. You can finish profile details later in Get Started.
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
            <Button asChild className="h-11 rounded-2xl font-bold">
              <Link href={`/signup?redirect=${encodedRedirect}`}>Create Account</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 rounded-2xl font-bold border-border/40">
              <Link href={`/signin?redirect=${encodedRedirect}`}>Sign In</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-2xl text-muted-foreground"
              onClick={() => onOpenChange(false)}
            >
              Keep Browsing
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
