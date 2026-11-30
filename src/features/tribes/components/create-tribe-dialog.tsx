'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useLocation } from '@/shared/hooks/use-location';

interface CreateTribeDialogProps {
  isDisabled: boolean;
  onCreate: (name: string, description: string, tags: string[], rules: string, isAnonymous: boolean, allowedRadius?: number, location?: { lat: number; lng: number }) => Promise<boolean>;
}

export function CreateTribeDialog({ isDisabled, onCreate }: CreateTribeDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [rules, setRules] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [radiusStr, setRadiusStr] = useState('0');
  const [isCreating, setIsCreating] = useState(false);
  
  const { location: sharedLocation } = useLocation();

  const handleCreate = async () => {
    if (!name.trim()) return;
    setIsCreating(true);
    try {
      const tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
      const radius = parseInt(radiusStr, 10);
      let location: { lat: number; lng: number } | undefined = undefined;
      if (radius > 0 && sharedLocation) {
        location = { lat: sharedLocation.latitude, lng: sharedLocation.longitude };
      }
      const success = await onCreate(name, description, tags, rules, isAnonymous, radius, location);
      if (success) {
        setIsOpen(false);
        setName('');
        setDescription('');
        setTagsInput('');
        setRules('');
        setIsAnonymous(false);
      }
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary hover:bg-primary/90 shadow-sm" disabled={isDisabled}>
          <Plus className="h-4 w-4 mr-1.5" /> Create
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create a New Tribe</DialogTitle>
          <DialogDescription>Bring people together around shared interests.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="tribe-name">Tribe Name</Label>
            <Input
              id="tribe-name"
              placeholder="e.g., Local Foodies"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tribe-desc">Description</Label>
            <Textarea
              id="tribe-desc"
              placeholder="What is this tribe about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tribe-tags">Tags (comma-separated)</Label>
            <Input
              id="tribe-tags"
              placeholder="e.g., food, networking, tech"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tribe-rules">Tribe Rules (Optional)</Label>
            <Textarea
              id="tribe-rules"
              placeholder="e.g., Be respectful, no spam..."
              value={rules}
              onChange={(e) => setRules(e.target.value)}
            />
          </div>
          <div className="flex flex-row items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label className="text-base">Anonymous Group</Label>
              <div className="text-sm text-muted-foreground">
                If enabled, members and their messages will be encrypted and hidden.
              </div>
            </div>
            <Switch
              checked={isAnonymous}
              onCheckedChange={setIsAnonymous}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="tribe-radius">Allowed Radius (Miles)</Label>
            <div className="text-sm text-muted-foreground mb-1">
                Restrict who can join to people within this physical distance. Leave at 0 for no limit.
            </div>
            <select 
                id="tribe-radius" 
                value={radiusStr}
                onChange={(e) => setRadiusStr(e.target.value)}
                className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
                <option value="0">Global (No Limit)</option>
                <option value="5">Neighborhood (5 miles)</option>
                <option value="25">Local (25 miles)</option>
                <option value="100">State (100 miles)</option>
                <option value="1000">National (1,000 miles)</option>
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleCreate} disabled={!name.trim() || isCreating}>
            {isCreating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
