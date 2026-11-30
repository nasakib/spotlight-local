'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { decryptMessageContent } from '@/shared/utils/message-crypto';
import { getCalendarBuddies } from './buddies';
import { getUserCustomEvents, getUserPublicCustomEvents } from './custom-events';
import type { CalendarEntry, CalendarActivity } from '../types';

// ============================================================================
// HELPERS
// ============================================================================

async function tryDecrypt(value: unknown): Promise<string> {
  if (typeof value !== 'string' || !value) return String(value || '');
  try {
    return await decryptMessageContent(value);
  } catch {
    return value;
  }
}

// ============================================================================
// MAIN AGGREGATOR
// ============================================================================

/**
 * Get all calendar entries for a user — their plans, events, custom events, and buddy data.
 */
export async function getUserCalendarEntries(userId: string): Promise<CalendarEntry[]> {
  const db = await getAdminFirestore();
  const entries: CalendarEntry[] = [];

  // ─── 1. Tribe events ────────────────────────────────────────────
  try {
    const now = new Date();
    const sixWeeks = new Date(now.getTime() + 42 * 24 * 60 * 60 * 1000);

    const eventsSnap = await db.collection(COLLECTIONS.EVENTS || 'events')
      .orderBy('date', 'asc')
      .limit(50)
      .get();

    for (const doc of eventsSnap.docs) {
      const d = doc.data();
      const eventDate = new Date(d.date);
      if (!isNaN(eventDate.getTime()) && eventDate >= now && eventDate <= sixWeeks) {
        entries.push({
          id: `event_${doc.id}`,
          title: d.title || 'Untitled Event',
          description: d.description || '',
          date: d.date,
          location: d.location,
          venue: d.venue,
          ticketUrl: d.ticketUrl || d.externalUrl,
          type: 'event',
          source: 'tribe_event',
          sourceId: doc.id,
          isPrivate: false,
          visibility: 'public',
        });
      }
    }
  } catch (e) {
    console.error('[Calendar] Error fetching tribe events:', e);
  }

  // ─── 2. User's saved plans (private, encrypted) ────────────────────
  try {
    const plansSnap = await db
      .collection(COLLECTIONS.USERS).doc(userId)
      .collection(SUBCOLLECTIONS.SAVED_PLANS)
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    for (const doc of plansSnap.docs) {
      const d = doc.data();
      const title = await tryDecrypt(d.title);
      const description = await tryDecrypt(d.description);
      const rawActivities = Array.isArray(d.activities) ? d.activities : [];
      const decryptedActivities: CalendarActivity[] = [];

      for (const a of rawActivities) {
        if (typeof a === 'string') {
          decryptedActivities.push({ time: '', description: await tryDecrypt(a) });
        } else if (a && typeof a === 'object') {
          decryptedActivities.push({
            time: a.time || '',
            description: await tryDecrypt(a.description || ''),
            establishment: a.establishment ? await tryDecrypt(a.establishment) : undefined,
          });
        }
      }

      entries.push({
        id: `plan_${doc.id}`,
        title: title || 'Saved Plan',
        description: description || decryptedActivities.map(a => a.description).join(', '),
        date: d.suggestedDate || serializeTimestamp(d.createdAt) || new Date().toISOString(),
        location: d.conditions?.location,
        type: 'plan',
        source: 'saved_plan',
        sourceId: doc.id,
        visibility: 'private',
        isPrivate: true,
        activities: decryptedActivities,
      });
    }
  } catch (e) {
    console.error('[Calendar] Error fetching saved plans:', e);
  }

  // ─── 3. User's public plans (proposed) ─────────────────────────────
  try {
    const publicPlansSnap = await db.collection(COLLECTIONS.PUBLIC_PLANS)
      .where('proposer.userId', '==', userId)
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    for (const doc of publicPlansSnap.docs) {
      const d = doc.data();
      const planTitle = await tryDecrypt(d.publicTitle || d.title);
      const planSummary = await tryDecrypt(d.summary || '');
      const rawActs = Array.isArray(d.activities) ? d.activities : [];
      const activities: CalendarActivity[] = [];

      for (const a of rawActs) {
        activities.push({
          time: a.time || '',
          description: await tryDecrypt(a.description || ''),
          establishment: a.establishment ? await tryDecrypt(a.establishment) : undefined,
        });
      }

      entries.push({
        id: `public_${doc.id}`,
        title: planTitle || 'Public Plan',
        description: planSummary || activities.map(a => a.description).join(', '),
        date: serializeTimestamp(d.createdAt) || new Date().toISOString(),
        type: 'plan',
        source: 'public_plan',
        sourceId: doc.id,
        visibility: 'public',
        isPrivate: false,
        activities,
        ownerName: d.proposer?.userName,
        ownerPhoto: d.proposer?.userPhotoURL,
        ownerId: userId,
      });
    }
  } catch (e) {
    console.error('[Calendar] Error fetching public plans:', e);
  }

  // ─── 4. User's custom events ───────────────────────────────────────
  try {
    const customEvents = await getUserCustomEvents(userId);
    for (const ce of customEvents) {
      entries.push({
        id: `custom_${ce.id}`,
        title: ce.title,
        description: ce.description,
        date: ce.date,
        endDate: ce.endDate,
        location: ce.location,
        venue: ce.venue,
        ticketUrl: ce.ticketUrl,
        type: 'event',
        source: 'custom_event',
        sourceId: ce.id,
        visibility: ce.visibility,
        isPrivate: ce.visibility === 'private',
        linkedEventId: ce.linkedEventId,
      });
    }
  } catch (e) {
    console.error('[Calendar] Error fetching custom events:', e);
  }

  // ─── 5. Calendar buddies' public plans + public custom events ──────
  try {
    const buddies = await getCalendarBuddies(userId);

    for (const buddy of buddies) {
      // Buddy's public plans
      try {
        const buddyPlansSnap = await db.collection(COLLECTIONS.PUBLIC_PLANS)
          .where('proposer.userId', '==', buddy.buddyId)
          .orderBy('createdAt', 'desc')
          .limit(10)
          .get();

        for (const doc of buddyPlansSnap.docs) {
          const d = doc.data();
          const planTitle = await tryDecrypt(d.publicTitle || d.title);
          const rawActs = Array.isArray(d.activities) ? d.activities : [];
          const activities: CalendarActivity[] = [];

          for (const a of rawActs) {
            activities.push({
              time: a.time || '',
              description: await tryDecrypt(a.description || ''),
              establishment: a.establishment ? await tryDecrypt(a.establishment) : undefined,
            });
          }

          entries.push({
            id: `buddy_plan_${buddy.buddyId}_${doc.id}`,
            title: planTitle || 'Friend\'s Plan',
            description: activities.map(a => a.description).join(', '),
            date: serializeTimestamp(d.createdAt) || new Date().toISOString(),
            type: 'plan',
            source: 'public_plan',
            sourceId: doc.id,
            visibility: 'public',
            isPrivate: false,
            activities,
            ownerName: buddy.buddyName,
            ownerPhoto: buddy.buddyPhoto,
            ownerId: buddy.buddyId,
          });
        }
      } catch (e) {
        console.error(`[Calendar] Error fetching buddy ${buddy.buddyId} plans:`, e);
      }

      // Buddy's public custom events
      try {
        const buddyEvents = await getUserPublicCustomEvents(buddy.buddyId);
        for (const ce of buddyEvents) {
          entries.push({
            id: `buddy_event_${buddy.buddyId}_${ce.id}`,
            title: ce.title,
            description: ce.description,
            date: ce.date,
            endDate: ce.endDate,
            location: ce.location,
            venue: ce.venue,
            ticketUrl: ce.ticketUrl,
            type: 'event',
            source: 'custom_event',
            sourceId: ce.id,
            visibility: 'public',
            isPrivate: false,
            ownerName: buddy.buddyName,
            ownerPhoto: buddy.buddyPhoto,
            ownerId: buddy.buddyId,
            linkedEventId: ce.linkedEventId,
          });
        }
      } catch (e) {
        console.error(`[Calendar] Error fetching buddy ${buddy.buddyId} events:`, e);
      }
    }
  } catch (e) {
    console.error('[Calendar] Error fetching calendar buddies:', e);
  }

  // Deduplicate by id, sort by date
  const seen = new Set<string>();
  const deduped = entries.filter(e => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  deduped.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return deduped;
}

