'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useUser, useFirestore } from '@/shared/providers/firebase/provider';
import { collection, onSnapshot, orderBy, query, limit as limitTo } from 'firebase/firestore';
import { getCalendarEntriesAction, exportCalendarICalAction } from '@/app/calendar/actions';
import type { CalendarEntry } from '@/features/calendar/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Loader2, ChevronLeft, ChevronRight, Download, Calendar as CalIcon, ChevronDown } from 'lucide-react';
import { cn } from '@/shared/utils';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isSameMonth, addMonths, subMonths, isToday } from 'date-fns';
import Link from 'next/link';
import { generateGoogleCalendarUrl, generateOutlookCalendarUrl } from '@/features/calendar/types';
import { getEntryCategory, CATEGORY_STYLES, CalendarLegend } from './calendar-helpers';
import { CalendarEntryCard } from './calendar-entry-card';
import { AddEventDialog } from './add-event-dialog';
import { BuddiesDialog } from './buddies-dialog';
import { NotificationBell } from '@/components/notification-bell';

export default function CalendarPageClient() {
  const { user, loading: authLoading } = useUser();
  const firestore = useFirestore();
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [isExporting, setIsExporting] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSeenInitialSnapshot = useRef<Record<string, boolean>>({});

  const loadEntries = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const idToken = await user.getIdToken();
      const result = await getCalendarEntriesAction(idToken);
      if (result.entries) setEntries(result.entries);
    } catch {
      /* silent */
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => { void loadEntries(); }, 300);
  }, [loadEntries]);

  // Initial load
  useEffect(() => {
    if (user && !user.isAnonymous) loadEntries();
    else if (!authLoading) setIsLoading(false);
  }, [user, authLoading, loadEntries]);

  // Real-time Firestore listeners for auto-refresh
  useEffect(() => {
    if (!firestore || !user || user.isAnonymous) return;

    hasSeenInitialSnapshot.current = {};

    const makeListener = (name: string, q: ReturnType<typeof query>) => {
      return onSnapshot(q, (snapshot) => {
        // Skip the first snapshot (initial cache hydration)
        if (!hasSeenInitialSnapshot.current[name]) {
          hasSeenInitialSnapshot.current[name] = true;
          return;
        }
        if (snapshot.docChanges().length > 0) {
          scheduleRefresh();
        }
      });
    };

    const unsubs: (() => void)[] = [];

    // Listen to tribe events
    unsubs.push(
      makeListener('events', query(collection(firestore, 'events'), orderBy('date', 'asc'), limitTo(50)))
    );

    // Listen to public plans
    unsubs.push(
      makeListener('publicPlans', query(collection(firestore, 'publicPlans'), orderBy('createdAt', 'desc'), limitTo(20)))
    );

    // Listen to user's custom events
    unsubs.push(
      makeListener('customEvents', query(collection(firestore, `users/${user.uid}/custom_events`), orderBy('date', 'asc'), limitTo(50)))
    );

    // Listen to user's saved plans
    unsubs.push(
      makeListener('savedPlans', query(collection(firestore, `users/${user.uid}/saved_plans`), orderBy('createdAt', 'desc'), limitTo(20)))
    );

    return () => {
      unsubs.forEach(fn => fn());
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, [firestore, user, scheduleRefresh]);

  const daysInMonth = useMemo(() => {
    return eachDayOfInterval({ start: startOfMonth(currentMonth), end: endOfMonth(currentMonth) });
  }, [currentMonth]);

  const getEntriesForDay = useCallback(
    (day: Date) => entries.filter(e => isSameDay(new Date(e.date), day)),
    [entries]
  );

  const selectedEntries = selectedDate ? getEntriesForDay(selectedDate) : [];
  const firstDayOfWeek = daysInMonth[0]?.getDay() ?? 0;

  const handleExportICal = async () => {
    if (!user) return;
    setIsExporting(true);
    try {
      const idToken = await user.getIdToken();
      const result = await exportCalendarICalAction(idToken);
      if (result.ical) {
        const blob = new Blob([result.ical], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'spotlight-calendar.ics'; a.click();
        URL.revokeObjectURL(url);
      }
    } finally { setIsExporting(false); }
  };

  if (authLoading || isLoading) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 py-12">
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (!user || user.isAnonymous) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-16 text-center space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">My Calendar</h1>
        <p className="text-muted-foreground text-lg">Sign in to see your plans and events.</p>
        <Button asChild size="lg"><Link href="/signin?redirect=/calendar">Sign In</Link></Button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 space-y-5">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
            <CalIcon className="h-6 w-6" /> My Calendar
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {entries.length} {entries.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <AddEventDialog onEventAdded={loadEntries} />
          <BuddiesDialog />
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={isExporting || entries.length === 0} className="rounded-xl">
                {isExporting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
                Export All <ChevronDown className="h-3 w-3 ml-1.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={handleExportICal} className="cursor-pointer">
                <span className="mr-2">🍎</span> Apple Calendar (.ics)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => entries[0] && window.open(generateGoogleCalendarUrl(entries[0]), '_blank')} className="cursor-pointer">
                <span className="mr-2">📅</span> Google Calendar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => entries[0] && window.open(generateOutlookCalendarUrl(entries[0]), '_blank')} className="cursor-pointer">
                <span className="mr-2">📧</span> Microsoft Outlook
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ── Legend ── */}
      <CalendarLegend />

      {/* ── Calendar Grid ── */}
      <Card className="rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-muted">
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="h-8 w-8 rounded-lg">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h2 className="text-sm font-bold tracking-tight">{format(currentMonth, 'MMMM yyyy')}</h2>
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="h-8 w-8 rounded-lg">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
            <div key={d} className="text-[10px] font-bold text-center text-muted-foreground py-2 uppercase tracking-wider border-b">{d}</div>
          ))}
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`pad-${i}`} className="border-b border-r last:border-r-0 min-h-[72px]" />
          ))}
          {daysInMonth.map(day => {
            const dayEntries = getEntriesForDay(day);
            const isSelected = selectedDate && isSameDay(day, selectedDate);
            const today = isToday(day);
            return (
              <button
                key={day.toISOString()}
                onClick={() => setSelectedDate(day)}
                className={cn(
                  'border-b border-r last:border-r-0 min-h-[72px] p-1 text-left transition-colors hover:bg-muted',
                  !isSameMonth(day, currentMonth) && 'opacity-40',
                  isSelected && 'bg-primary/10 ring-1 ring-primary/30',
                )}
              >
                <span className={cn(
                  'text-xs font-medium inline-flex items-center justify-center w-6 h-6 rounded-full',
                  today && 'bg-primary text-primary-foreground font-bold',
                )}>
                  {format(day, 'd')}
                </span>
                {dayEntries.length > 0 && (
                  <div className="flex gap-0.5 mt-1 flex-wrap">
                    {dayEntries.slice(0, 5).map(e => {
                      const cat = getEntryCategory(e, user.uid);
                      return <span key={e.id} className={cn('h-1.5 w-1.5 rounded-full', CATEGORY_STYLES[cat].dot)} />;
                    })}
                    {dayEntries.length > 5 && <span className="text-[8px] text-muted-foreground">+{dayEntries.length - 5}</span>}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* ── Selected Day Detail ── */}
      {selectedDate && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">
            {format(selectedDate, 'EEEE, MMMM d, yyyy')}
          </h3>
          {selectedEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No events or plans on this day.</p>
          ) : (
            selectedEntries.map(entry => (
              <CalendarEntryCard key={entry.id} entry={entry} userId={user.uid} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

