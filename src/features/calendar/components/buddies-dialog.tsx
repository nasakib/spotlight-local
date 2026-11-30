'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Users, Loader2 } from 'lucide-react';
import { getBuddiesAction } from '@/app/calendar/actions';
import type { CalendarBuddy } from '@/features/calendar/types';

export function BuddiesDialog() {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const [buddies, setBuddies] = useState<CalendarBuddy[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const load = useCallback(async () => {
    if (!user) {
      setBuddies([]);
      return;
    }

    setIsLoading(true);
    try {
      const idToken = await user.getIdToken();
      const result = await getBuddiesAction(idToken);
      setBuddies(result.buddies ?? []);
    } catch (error) {
      console.error('Failed to load calendar buddies:', error);
      setBuddies([]);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl">
          <Users className="h-4 w-4 mr-2" /> Buddies
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" /> Calendar Buddies
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-1">
          These are your mutual connections (people you follow who follow you back). They can be added to your plans.
        </p>

        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="space-y-4 pt-2">
            <div>
              {buddies.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">No mutual connections found. Start following people!</p>
              ) : (
                <div className="space-y-2">
                  {buddies.map(b => (
                    <div key={b.buddyId} className="flex items-center gap-3 p-2 rounded-lg border">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={b.buddyPhoto} />
                        <AvatarFallback>{b.buddyName?.[0] || '?'}</AvatarFallback>
                      </Avatar>
                      <span className="flex-1 text-sm font-medium truncate">{b.buddyName || b.buddyId}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

