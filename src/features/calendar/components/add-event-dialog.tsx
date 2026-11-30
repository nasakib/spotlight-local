'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Loader2 } from 'lucide-react';
import { addCustomEventAction } from '@/app/calendar/actions';

interface AddEventDialogProps {
  onEventAdded: () => void;
}

export function AddEventDialog({ onEventAdded }: AddEventDialogProps) {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [venue, setVenue] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');

  const reset = () => {
    setTitle(''); setDescription(''); setDate(''); setEndDate('');
    setLocation(''); setVenue(''); setTicketUrl(''); setVisibility('private');
  };

  const handleSubmit = async () => {
    if (!title.trim() || !date || !user) return;
    setSaving(true);
    try {
      const idToken = await user.getIdToken();
      const result = await addCustomEventAction(idToken, {
        title: title.trim(),
        description: description.trim(),
        date: new Date(date).toISOString(),
        endDate: endDate ? new Date(endDate).toISOString() : undefined,
        location: location.trim() || undefined,
        venue: venue.trim() || undefined,
        ticketUrl: ticketUrl.trim() || undefined,
        visibility,
      });
      if (!result.error) {
        reset();
        setOpen(false);
        onEventAdded();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl">
          <PlusCircle className="h-4 w-4 mr-2" /> Add Event
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Calendar Event</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <Input placeholder="Event title *" value={title} onChange={e => setTitle(e.target.value)} />
          <Textarea placeholder="Description" value={description} onChange={e => setDescription(e.target.value)} rows={2} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-muted-foreground uppercase font-bold">Start *</label>
              <Input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground uppercase font-bold">End</label>
              <Input type="datetime-local" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          <Input placeholder="Location" value={location} onChange={e => setLocation(e.target.value)} />
          <Input placeholder="Venue" value={venue} onChange={e => setVenue(e.target.value)} />
          <Input placeholder="Ticket URL (optional)" value={ticketUrl} onChange={e => setTicketUrl(e.target.value)} />
          <Select value={visibility} onValueChange={v => setVisibility(v as 'public' | 'private')}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="private">🔒 Private — only you</SelectItem>
              <SelectItem value="public">🌐 Public — shared with calendar buddies</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleSubmit} disabled={saving || !title.trim() || !date} className="w-full">
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Add Event
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

