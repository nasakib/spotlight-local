'use server';

import { authedAction } from '@/lib/authed-action';
import { getUserCalendarEntries } from '@/features/calendar/server/actions';
import { sendBuddyRequest, acceptBuddyRequest, removeBuddy, getCalendarBuddies, getPendingBuddyRequests } from '@/features/calendar/server/buddies';
import { addCustomEvent, deleteCustomEvent } from '@/features/calendar/server/custom-events';
import { generateICalString, type CalendarEntry, type CalendarBuddy, type CustomEvent } from '@/features/calendar/types';

export type { CalendarEntry, CalendarBuddy, CustomEvent };

// ─── Calendar Entries ────────────────────────────────────────────────

export const getCalendarEntriesAction = authedAction(
  async (userId: string): Promise<{ entries?: CalendarEntry[]; error?: string }> => {
    try {
      const entries = await getUserCalendarEntries(userId);
      return JSON.parse(JSON.stringify({ entries }));
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to load calendar.' };
    }
  }
);

export const exportCalendarICalAction = authedAction(
  async (userId: string): Promise<{ ical?: string; error?: string }> => {
    try {
      const entries = await getUserCalendarEntries(userId);
      const ical = generateICalString(entries);
      return { ical };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to export calendar.' };
    }
  }
);

// ─── Calendar Buddies ────────────────────────────────────────────────

export const sendBuddyRequestAction = authedAction(
  async (
    userId: string,
    buddyId: string,
    userName: string,
    userPhoto: string,
    buddyName: string,
    buddyPhoto: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      await sendBuddyRequest(userId, buddyId, userName, userPhoto, buddyName, buddyPhoto);
      return { success: true };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to send buddy request.' };
    }
  }
);

export const acceptBuddyRequestAction = authedAction(
  async (
    userId: string,
    buddyId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      await acceptBuddyRequest(userId, buddyId);
      return { success: true };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to accept request.' };
    }
  }
);

export const removeBuddyAction = authedAction(
  async (
    userId: string,
    buddyId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      await removeBuddy(userId, buddyId);
      return { success: true };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to remove buddy.' };
    }
  }
);

export const getBuddiesAction = authedAction(
  async (userId: string): Promise<{ buddies?: CalendarBuddy[]; error?: string }> => {
    try {
      const buddies = await getCalendarBuddies(userId);
      return JSON.parse(JSON.stringify({ buddies }));
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to load buddies.' };
    }
  }
);

export const getPendingRequestsAction = authedAction(
  async (userId: string): Promise<{ requests?: CalendarBuddy[]; error?: string }> => {
    try {
      const requests = await getPendingBuddyRequests(userId);
      return JSON.parse(JSON.stringify({ requests }));
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to load requests.' };
    }
  }
);

// ─── Custom Events ───────────────────────────────────────────────────

export const addCustomEventAction = authedAction(
  async (
    userId: string,
    event: Omit<CustomEvent, 'id' | 'createdAt'>
  ): Promise<{ id?: string; error?: string }> => {
    try {
      const id = await addCustomEvent(userId, event);
      return { id };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to add event.' };
    }
  }
);

export const deleteCustomEventAction = authedAction(
  async (
    userId: string,
    eventId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      await deleteCustomEvent(userId, eventId);
      return { success: true };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to delete event.' };
    }
  }
);

