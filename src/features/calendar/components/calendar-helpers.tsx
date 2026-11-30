import type { CalendarEntry } from '@/features/calendar/types';
import { MapPin, PartyPopper, ClipboardList, Lock, Globe, Users } from 'lucide-react';

// ============================================================================
// COLOR SYSTEM
// ============================================================================

export type EntryCategory = 'my_public_plan' | 'my_private_plan' | 'friend_plan' | 'tribe_event' | 'my_private_event' | 'my_public_event';

export function getEntryCategory(entry: CalendarEntry, userId?: string): EntryCategory {
  if (entry.source === 'tribe_event') return 'tribe_event';
  if (entry.source === 'custom_event') {
    return entry.visibility === 'public' ? 'my_public_event' : 'my_private_event';
  }
  if (entry.source === 'public_plan') {
    if (entry.ownerId && entry.ownerId !== userId) return 'friend_plan';
    return 'my_public_plan';
  }
  if (entry.source === 'saved_plan') return 'my_private_plan';
  return 'my_public_plan';
}

export const CATEGORY_STYLES: Record<EntryCategory, { dot: string; border: string; bg: string; text: string; label: string }> = {
  my_public_plan:   { dot: 'bg-blue-500',   border: 'border-l-blue-500',   bg: 'bg-blue-500/10',   text: 'text-blue-400',   label: 'Your Public Plan' },
  my_private_plan:  { dot: 'bg-purple-500',  border: 'border-l-purple-500',  bg: 'bg-purple-500/10',  text: 'text-purple-400',  label: 'Your Private Plan' },
  friend_plan:      { dot: 'bg-green-500',   border: 'border-l-green-500',   bg: 'bg-green-500/10',   text: 'text-green-400',   label: "Friend's Plan" },
  tribe_event:  { dot: 'bg-orange-500',  border: 'border-l-orange-500',  bg: 'bg-orange-500/10',  text: 'text-orange-400',  label: 'Tribe Event' },
  my_private_event: { dot: 'bg-rose-500',    border: 'border-l-rose-500',    bg: 'bg-rose-500/10',    text: 'text-rose-400',    label: 'Private Event' },
  my_public_event:  { dot: 'bg-pink-500',    border: 'border-l-pink-500',    bg: 'bg-pink-500/10',    text: 'text-pink-400',    label: 'Public Event' },
};

export function getEntryIcon(entry: CalendarEntry) {
  if (entry.type === 'event') return <PartyPopper className="h-3.5 w-3.5" />;
  if (entry.type === 'plan') return <ClipboardList className="h-3.5 w-3.5" />;
  return <MapPin className="h-3.5 w-3.5" />;
}

export function getVisibilityIcon(entry: CalendarEntry) {
  if (entry.visibility === 'private') return <Lock className="h-3 w-3" />;
  if (entry.ownerId) return <Users className="h-3 w-3" />;
  return <Globe className="h-3 w-3" />;
}

export function getEntryLink(entry: CalendarEntry): string | null {
  if (entry.source === 'saved_plan') return '/saved-plans';
  if (entry.source === 'public_plan' && entry.sourceId) return `/plan/${entry.sourceId}`;
  if (entry.source === 'tribe_event' && entry.sourceId) return `/events/${entry.sourceId}`;
  return null;
}

// ============================================================================
// LEGEND COMPONENT
// ============================================================================

export function CalendarLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[10px]">
      {Object.values(CATEGORY_STYLES).map(s => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${s.dot}`} />
          <span className="text-muted-foreground">{s.label}</span>
        </span>
      ))}
    </div>
  );
}

