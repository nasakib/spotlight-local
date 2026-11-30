'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { getOrCreateDmThreadAction } from '@/app/messages/actions';
import { searchUsersAction } from '@/app/pulse/actions/search';
import type { UserSearchResult, ChatThreadData } from '@/services/server/social';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Plus, Search, Loader2 } from 'lucide-react';

interface NewMessageDialogProps {
  onThreadStarted: (thread: ChatThreadData, targetName: string) => void;
}

export function NewMessageDialog({ onThreadStarted }: NewMessageDialogProps) {
  const { user } = useUser();
  const { toast } = useToast();
  
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.length >= 2 && user) {
        setIsSearching(true);
        try {
          const result = await searchUsersAction(searchQuery);
          if (result.users) {
            setSearchResults(result.users.filter((u) => u.id !== user.uid));
          }
        } catch (e) {
          console.error("Error searching users:", e);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, user]);

  const handleStartDm = async (targetUser: UserSearchResult) => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const result = await getOrCreateDmThreadAction(idToken, user.uid, targetUser.id);
      if (result.error) throw new Error(result.error);
      if (result.thread) {
        onThreadStarted(result.thread, targetUser.name);
        setIsOpen(false);
        setSearchQuery('');
      }
    } catch (e: unknown) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Failed to start conversation',
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="h-4 w-4 mr-1" /> New Message
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Message</DialogTitle>
          <DialogDescription>Search for a user to start a conversation.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="max-h-60 overflow-y-auto space-y-1">
            {isSearching ? (
              <div className="flex justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              searchResults.map((u) => (
                <button
                  key={u.id}
                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted transition-colors"
                  onClick={() => handleStartDm(u)}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={u.photoURL} />
                    <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div className="text-left">
                    <p className="text-sm font-medium">{u.name}</p>
                    {u.username && (
                      <p className="text-xs text-muted-foreground">@{u.username.replace(/\s+/g, '').toLowerCase()}</p>
                    )}
                  </div>
                </button>
              ))
            )}
            {!isSearching && searchQuery.length >= 2 && searchResults.length === 0 && (
              <p className="text-center text-sm text-muted-foreground p-4">No users found.</p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

