'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { createGroupThreadAction } from '@/app/messages/actions';
import { searchUsersAction } from '@/app/pulse/actions/search';
import type { UserSearchResult, ChatThreadData } from '@/services/server/social';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Users, Search, Loader2, X } from 'lucide-react';

interface NewGroupDialogProps {
  onGroupCreated: (thread: ChatThreadData) => void;
}

export function NewGroupDialog({ onGroupCreated }: NewGroupDialogProps) {
  const { user } = useUser();
  const { toast } = useToast();
  
  const [isOpen, setIsOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<UserSearchResult[]>([]);
  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  const [groupSearchResults, setGroupSearchResults] = useState<UserSearchResult[]>([]);
  const [isGroupSearching, setIsGroupSearching] = useState(false);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (groupSearchQuery.length >= 2 && user) {
        setIsGroupSearching(true);
        try {
          const result = await searchUsersAction(groupSearchQuery);
          if (result.users) {
            const existingIds = new Set(groupMembers.map((m) => m.id));
            setGroupSearchResults(
              result.users.filter((u) => u.id !== user.uid && !existingIds.has(u.id))
            );
          }
        } catch (e) {
          console.error("Error searching group users:", e);
        } finally {
          setIsGroupSearching(false);
        }
      } else {
        setGroupSearchResults([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [groupSearchQuery, user, groupMembers]);

  const handleCreateGroup = async () => {
    if (!user || !groupName.trim() || groupMembers.length < 1) return;
    setIsCreatingGroup(true);
    try {
      const idToken = await user.getIdToken();
      const result = await createGroupThreadAction(
        idToken,
        groupName.trim(),
        groupMembers.map((m) => m.id),
        user.uid
      );
      if (result.error) throw new Error(result.error);
      if (result.thread) {
        onGroupCreated(result.thread);
        setIsOpen(false);
        setGroupName('');
        setGroupMembers([]);
        toast({ title: 'Group created!' });
      }
    } catch (e: unknown) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Failed to create group',
        variant: 'destructive',
      });
    } finally {
      setIsCreatingGroup(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="bg-primary hover:bg-primary/90">
          <Users className="h-4 w-4 mr-1" /> New Group
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Group Chat</DialogTitle>
          <DialogDescription>Add members and give your group a name.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Group Name</Label>
            <Input
              placeholder="e.g., Weekend Crew"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>
          {groupMembers.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {groupMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-full"
                >
                  {m.name}
                  <button
                    onClick={() => setGroupMembers((prev) => prev.filter((p) => p.id !== m.id))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users to add..."
              className="pl-9"
              value={groupSearchQuery}
              onChange={(e) => setGroupSearchQuery(e.target.value)}
            />
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1">
            {isGroupSearching ? (
              <div className="flex justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              groupSearchResults.map((u) => (
                <button
                  key={u.id}
                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted transition-colors"
                  onClick={() => {
                    setGroupMembers((prev) => [...prev, u]);
                    setGroupSearchQuery('');
                  }}
                >
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={u.photoURL} />
                    <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm">{u.name}</span>
                </button>
              ))
            )}
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={handleCreateGroup}
            disabled={!groupName.trim() || groupMembers.length < 1 || isCreatingGroup}
          >
            {isCreatingGroup ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Create Group
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

