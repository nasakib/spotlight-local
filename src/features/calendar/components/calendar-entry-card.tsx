'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Download, MapPin, ExternalLink, Ticket, Clock } from 'lucide-react';
import { generateGoogleCalendarUrl, generateOutlookCalendarUrl, generateICalString } from '@/features/calendar/types';
import type { CalendarEntry } from '@/features/calendar/types';
import { getEntryCategory, getEntryLink, getEntryIcon, getVisibilityIcon, CATEGORY_STYLES } from './calendar-helpers';
import { cn } from '@/shared/utils';
import { format } from 'date-fns';

interface CalendarEntryCardProps {
  entry: CalendarEntry;
  userId?: string;
}

export function CalendarEntryCard({ entry, userId }: CalendarEntryCardProps) {
  const category = getEntryCategory(entry, userId);
  const style = CATEGORY_STYLES[category];
  const link = getEntryLink(entry);

  const handleExportICal = () => {
    const ical = generateICalString([entry]);
    const blob = new Blob([ical], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${entry.title.replace(/[^a-zA-Z0-9]/g, '_')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className={cn('rounded-xl overflow-hidden border-l-4', style.border)}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          {/* Icon */}
          <div className={cn('p-2 rounded-lg mt-0.5 shrink-0', style.bg, style.text)}>
            {getEntryIcon(entry)}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            {/* Title row */}
            <div className="flex items-center gap-1.5">
              {link ? (
                <Link href={link} className="text-sm font-bold truncate hover:text-primary transition-colors">
                  {entry.title}
                </Link>
              ) : (
                <h4 className="text-sm font-bold truncate">{entry.title}</h4>
              )}
              <span className={cn('shrink-0', style.text)}>{getVisibilityIcon(entry)}</span>
            </div>

            {/* Owner badge for friend entries */}
            {entry.ownerName && entry.ownerId !== userId && (
              <div className="flex items-center gap-1.5 mt-1">
                <Avatar className="h-4 w-4">
                  <AvatarImage src={entry.ownerPhoto} />
                  <AvatarFallback className="text-[8px]">{entry.ownerName?.[0]}</AvatarFallback>
                </Avatar>
                <span className="text-[10px] text-muted-foreground font-medium">{entry.ownerName}</span>
              </div>
            )}

            {/* Activities (full itinerary) */}
            {entry.activities && entry.activities.length > 0 && (
              <div className="mt-2 space-y-1 border-l-2 border-border pl-3 ml-1">
                {entry.activities.map((a, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    {a.time && (
                      <span className="text-muted-foreground font-mono shrink-0 flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />{a.time}
                      </span>
                    )}
                    <span className="text-foreground">{a.description}</span>
                    {a.establishment && (
                      <span className="text-muted-foreground shrink-0">@ {a.establishment}</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Description (if no activities) */}
            {(!entry.activities || entry.activities.length === 0) && entry.description && (
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{entry.description}</p>
            )}

            {/* Venue / Location */}
            {(entry.venue || entry.location) && (
              <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                {[entry.venue, entry.location].filter(Boolean).join(' · ')}
              </p>
            )}

            {/* Meta row */}
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-[10px] text-muted-foreground">
                {format(new Date(entry.date), 'h:mm a')}
              </span>
              <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-bold', style.bg, style.text)}>
                {style.label}
              </span>
            </div>

            {/* Ticket link */}
            {entry.ticketUrl && (
              <a
                href={entry.ticketUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-primary font-medium mt-2 hover:underline"
              >
                <Ticket className="h-3 w-3" /> Buy Tickets <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
          </div>

          {/* Export dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg" title="Export">
                <Download className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={handleExportICal} className="cursor-pointer">
                <span className="mr-2">🍎</span> Apple Calendar (.ics)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => window.open(generateGoogleCalendarUrl(entry), '_blank')} className="cursor-pointer">
                <span className="mr-2">📅</span> Google Calendar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => window.open(generateOutlookCalendarUrl(entry), '_blank')} className="cursor-pointer">
                <span className="mr-2">📧</span> Microsoft Outlook
              </DropdownMenuItem>
              {link && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild className="cursor-pointer">
                    <Link href={link}>View Details</Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardContent>
    </Card>
  );
}

