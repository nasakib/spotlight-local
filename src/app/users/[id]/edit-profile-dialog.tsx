'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, Settings2 } from 'lucide-react';
import { updateUserBasicInfoAction } from './actions';
import { useToast } from '@/shared/hooks/use-toast';
import { useRouter } from 'next/navigation';
import type { UserProfileData } from '@/services/server/social/users';

export function EditProfileDialog({
  userId,
  profile,
  onSave
}: {
  userId: string;
  profile: UserProfileData;
  onSave?: (data: { name: string; username: string; bio?: string; location?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(profile.name || '');
  const [username, setUsername] = useState(profile.username || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [location, setLocation] = useState(profile.location || '');
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const handleSave = async () => {
    if (!name.trim() || !username.trim()) {
      toast({ title: 'Validation Error', description: 'Name and username are required.', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const data = { name, username, bio, location };
      const res = await updateUserBasicInfoAction(userId, data);
      if (res.success) {
        toast({ title: 'Profile Updated', description: 'Your basic information has been saved.' });
        onSave?.(data);
        setOpen(false);
        router.refresh();
      } else {
        toast({ title: 'Update Failed', description: res.error || 'Failed to update profile.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'An unexpected error occurred.', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="rounded-full px-5 font-bold h-9 text-xs border border-border/20 bg-transparent hover:bg-muted/50 hover:border-border/60 transition-all">
          <Settings2 className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" /> Edit Profile
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Edit Profile</DialogTitle>
          <DialogDescription>
            Update your public facing profile information.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Display Name" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="username">Username</Label>
            <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell us about yourself..." className="resize-none h-20" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="location">Location</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Neighborhood" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={isSaving}>Cancel</Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
