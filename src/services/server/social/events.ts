'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import type { TribeEvent } from '@/lib/types';
import { FieldValue } from 'firebase-admin/firestore';
import { serializeTimestamp } from '@/services/server/db-helpers';

const EVENT_DEDUPE_WINDOW_MS = 48 * 60 * 60 * 1000;

function normalizeEventText(value?: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(center|centre)\b/g, 'ctr')
    .replace(/\b(the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEventTimestamp(dateValue?: string): number | null {
  if (!dateValue) return null;
  const timestamp = Date.parse(dateValue);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function getLevenshteinDistance(left: string, right: string): number {
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;

  const previousRow = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    let diagonal = previousRow[0];
    previousRow[0] = leftIndex + 1;

    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      const nextDiagonal = previousRow[rightIndex + 1];
      const cost = left[leftIndex] === right[rightIndex] ? 0 : 1;

      previousRow[rightIndex + 1] = Math.min(
        previousRow[rightIndex + 1] + 1,
        previousRow[rightIndex] + 1,
        diagonal + cost
      );

      diagonal = nextDiagonal;
    }
  }

  return previousRow[right.length];
}

function getNormalizedDistance(left: string, right: string): number {
  if (!left || !right) return 1;
  return getLevenshteinDistance(left, right) / Math.max(left.length, right.length, 1);
}

function scoreEventRichness(event: TribeEvent): number {
  return [
    event.description ? Math.min(event.description.length / 80, 2) : 0,
    event.imageUrl ? 1 : 0,
    event.externalUrl ? 1 : 0,
    event.location ? 0.5 : 0,
    event.category && event.category !== 'Event' ? 0.5 : 0,
  ].reduce((sum, value) => sum + value, 0);
}

function areEventsLikelyDuplicates(left: TribeEvent, right: TribeEvent): boolean {
  const leftTimestamp = getEventTimestamp(left.date);
  const rightTimestamp = getEventTimestamp(right.date);

  const isDateClose = leftTimestamp !== null && rightTimestamp !== null
    ? Math.abs(leftTimestamp - rightTimestamp) <= EVENT_DEDUPE_WINDOW_MS
    : normalizeEventText(left.date) === normalizeEventText(right.date);

  if (!isDateClose) {
    return false;
  }

  const titleDistance = getNormalizedDistance(
    normalizeEventText(left.title),
    normalizeEventText(right.title)
  );
  const venueDistance = getNormalizedDistance(
    normalizeEventText(left.venue),
    normalizeEventText(right.venue)
  );

  return titleDistance <= 0.28 && venueDistance <= 0.34;
}

function mergeTribeEvents(primary: TribeEvent, secondary: TribeEvent): TribeEvent {
  const preferred = scoreEventRichness(primary) >= scoreEventRichness(secondary) ? primary : secondary;
  const fallback = preferred === primary ? secondary : primary;

  return {
    ...fallback,
    ...preferred,
    description: preferred.description.length >= fallback.description.length ? preferred.description : fallback.description,
    category: preferred.category && preferred.category !== 'Event' ? preferred.category : fallback.category,
    venue: preferred.venue || fallback.venue,
    location: preferred.location || fallback.location,
    imageUrl: preferred.imageUrl || fallback.imageUrl,
    externalUrl: preferred.externalUrl || fallback.externalUrl,
    isFeatured: primary.isFeatured || secondary.isFeatured,
    featuredBy: primary.featuredBy || secondary.featuredBy,
    createdAt: preferred.createdAt || fallback.createdAt,
  };
}

function sortEventsByDate(events: TribeEvent[]): TribeEvent[] {
  return [...events].sort((left, right) => {
    const leftTimestamp = getEventTimestamp(left.date) ?? Number.MAX_SAFE_INTEGER;
    const rightTimestamp = getEventTimestamp(right.date) ?? Number.MAX_SAFE_INTEGER;
    return leftTimestamp - rightTimestamp;
  });
}

function dedupeTribeEvents(events: TribeEvent[]): TribeEvent[] {
  const mergedEvents: TribeEvent[] = [];

  for (const event of events) {
    const duplicateIndex = mergedEvents.findIndex((candidate) => areEventsLikelyDuplicates(candidate, event));

    if (duplicateIndex === -1) {
      mergedEvents.push(event);
      continue;
    }

    mergedEvents[duplicateIndex] = mergeTribeEvents(mergedEvents[duplicateIndex], event);
  }

  return sortEventsByDate(mergedEvents);
}

/**
 * Fetch public events — Ticketmaster is the primary source.
 * Falls back to local Firestore events, and auto-seeds if both are empty.
 */
export async function getPublicEvents(lat?: number, lng?: number): Promise<TribeEvent[]> {
  const apiKey = process.env.TICKETMASTER_API_KEY;
  const nowMs = Date.now();
  const threeWeeksMs = 21 * 24 * 60 * 60 * 1000;
  const externalEvents: TribeEvent[] = [];

  // Strict standalone instances: Do not fetch global events. We strictly require local coordinates.
  if (lat === undefined || lng === undefined) {
      return [];
  }

  // ── 1. Try Ticketmaster API first ──
  if (apiKey && apiKey !== 'YOUR_TICKETMASTER_API_KEY') {
    try {
      const now = new Date().toISOString().split('.')[0] + 'Z';
      const threeWeeksFromNow = new Date(nowMs + threeWeeksMs).toISOString().split('.')[0] + 'Z';
      
       // Explicitly enforce latlong and radius to strictly populate the specific locality
       let radius = 30;
       const url = `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${apiKey}&size=21&sort=date,asc&startDateTime=${now}&endDateTime=${threeWeeksFromNow}`;
       let queryUrl = url + `&latlong=${lat},${lng}&radius=${radius}&unit=miles`;
 
       // We remove the next revalidate cache so each locality request is fresh and isolated
       let response = await fetch(queryUrl, { cache: 'no-store' });
       let data = null;
       if (response.ok) {
         data = await response.json();
       } else {
         console.error('[Events] Ticketmaster API error:', response.status, await response.text());
       }

       // Fallback: If 30 miles returned no events, try with a wider 100-mile radius
       if (response.ok && (!data || !data._embedded || !data._embedded.events || data._embedded.events.length === 0)) {
         radius = 100;
         console.log(`[Events] No events found in 30-mile radius. Retrying with ${radius} miles...`);
         queryUrl = url + `&latlong=${lat},${lng}&radius=${radius}&unit=miles`;
         response = await fetch(queryUrl, { cache: 'no-store' });
         if (response.ok) {
           data = await response.json();
         }
       }

       if (data && data._embedded && data._embedded.events && data._embedded.events.length > 0) {
         interface TicketmasterEvent {
           id: string;
           name: string;
           info?: string;
           description?: string;
           url?: string;
           images?: Array<{ url: string; ratio: string; width: number }>;
           classifications?: Array<{ segment?: { name?: string } }>;
           dates?: { start?: { dateTime?: string; localDate?: string } };
           _embedded?: { venues?: Array<{ name?: string; city?: { name?: string }; state?: { stateCode?: string } }> };
         }
         const tmEvents: TribeEvent[] = data._embedded.events.map((event: TicketmasterEvent) => {
           const venue = event._embedded?.venues?.[0]?.name || 'TBA';
           const city = event._embedded?.venues?.[0]?.city?.name || '';
           const state = event._embedded?.venues?.[0]?.state?.stateCode || '';
           const location = [city, state].filter(Boolean).join(', ');
           
           let imageUrl = undefined;
           if (event.images && event.images.length > 0) {
             const image = event.images.find((img: { ratio: string; width: number; url: string }) => img.ratio === '16_9' && img.width > 600) || event.images[0];
             imageUrl = image.url;
           }
           
           const dateStr = event.dates?.start?.dateTime 
             ? new Date(event.dates.start.dateTime).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
             : (event.dates?.start?.localDate || 'TBA');

           return {
             id: event.id,
             title: event.name,
             description: event.info || event.description || event.name,
             category: event.classifications?.[0]?.segment?.name || 'Event',
             date: dateStr,
             venue: venue,
             location: location,
             imageUrl: imageUrl,
             externalUrl: event.url,
             isFeatured: false,
             createdAt: new Date().toISOString(),
           };
         });

         externalEvents.push(...tmEvents);
       }
    } catch (error) {
      console.error('[Events] Error fetching from Ticketmaster:', error);
    }
  }

  // ── 2. Return strictly localized events without global mock fallback ──
  // We remove the fallback to `seedMockPublicEvents` which was inserting fake events globally
  // and causing instances to cross-pollinate. If Ticketmaster is empty or no API key is provided,
  // we return an empty array to maintain strict standalone behavior.

  return dedupeTribeEvents(externalEvents);
}

export async function getFeaturedEvents(): Promise<TribeEvent[]> {
  const db = await getAdminFirestore();
  const snap = await db.collection(COLLECTIONS.EVENTS || 'events')
    .where('isFeatured', '==', true)
    .orderBy('date', 'asc')
    .limit(10)
    .get();

  const featuredEvents = snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      title: d.title,
      description: d.description,
      category: d.category,
      date: d.date,
      venue: d.venue,
      location: d.location,
      imageUrl: d.imageUrl,
      externalUrl: d.externalUrl,
      isFeatured: d.isFeatured,
      featuredBy: d.featuredBy,
      createdAt: serializeTimestamp(d.createdAt)
    };
  });

  

  const nowMs = Date.now();
  const threeWeeksMs = 21 * 24 * 60 * 60 * 1000;

  return featuredEvents.filter(e => {
    // Note: We used to filter out mock titles here, but we now keep them as a fallback.
    const eventTime = new Date(e.date).getTime();
    if (!isNaN(eventTime)) {
      return eventTime > nowMs - 86400000 && eventTime <= nowMs + threeWeeksMs; // Allow events from today up to 3 weeks
    }
    return true; // Keep it if we can't parse the date easily
  });
}

/**
 * Upgrade an event to be featured
 */
export async function featureEvent(eventId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  await db.collection(COLLECTIONS.EVENTS || 'events').doc(eventId).update({
    isFeatured: true,
    featuredBy: userId,
  });
}

/**
 * Seed the database with mock realistic events (since we don't have an active Ticketmaster/Eventbrite API key)
 */
export async function seedMockPublicEvents(): Promise<void> {
  const db = await getAdminFirestore();
  const eventsRef = db.collection(COLLECTIONS.EVENTS || 'events');
  
  // Check if we already have events to avoid duplicates
  const existing = await eventsRef.limit(1).get();
  if (!existing.empty) return;

  const mockEvents = [
    {
      title: 'Downtown Summer Music Festival',
      description: 'Join us for a weekend of live music featuring local indie bands, food trucks, and craft beer.',
      category: 'Music',
      date: new Date(Date.now() + 86400000 * 5).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      venue: 'Centennial Park',
      location: 'Downtown',
      isFeatured: false,
      imageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?q=80&w=1000&auto=format&fit=crop',
    },
    {
      title: 'Weekly Farmers Market',
      description: 'Fresh organic produce, artisan breads, and handmade crafts from local vendors.',
      category: 'Tribe',
      date: new Date(Date.now() + 86400000 * 2).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      venue: 'Town Square',
      location: 'Central Plaza',
      isFeatured: true, // Let's have one pre-featured
      featuredBy: 'admin',
      imageUrl: 'https://images.unsplash.com/photo-1488459716781-31db52582fe9?q=80&w=1000&auto=format&fit=crop',
    },
    {
      title: 'Art Walk & Gallery Tour',
      description: 'Explore the vibrant local art scene. Free admission to 15 galleries with complimentary wine.',
      category: 'Art',
      date: new Date(Date.now() + 86400000 * 12).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      venue: 'Arts District',
      location: 'Westside',
      isFeatured: false,
      imageUrl: 'https://images.unsplash.com/photo-1536924940846-227afb31e2a5?q=80&w=1000&auto=format&fit=crop',
    },
    {
      title: 'Foodie Valley Restaurant Week',
      description: 'Exclusive 3-course menus from over 50 top-rated local restaurants.',
      category: 'Food',
      date: new Date(Date.now() + 86400000 * 20).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      venue: 'Various Locations',
      location: 'Citywide',
      isFeatured: false,
      imageUrl: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?q=80&w=1000&auto=format&fit=crop',
    },
    {
      title: 'Tech Meetup: AI in 2026',
      description: 'Networking and presentations on the future of agentic AI and web development.',
      category: 'Technology',
      date: new Date(Date.now() + 86400000 * 7).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      venue: 'Innovation Hub',
      location: 'Tech Park',
      isFeatured: false,
      imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=1000&auto=format&fit=crop',
    }
  ];

  const batch = db.batch();
  mockEvents.forEach(event => {
    const docRef = eventsRef.doc();
    batch.set(docRef, {
      ...event,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  
  await batch.commit();
}

/**
 * Create a new event (used by AI or users) — Day 25: now supports geolocation + capacity.
 */
export async function createTribeEvent(data: {
  title: string;
  description: string;
  category: string;
  date: string;
  endDate?: string;
  venue: string;
  location: string;
  latitude?: number;
  longitude?: number;
  capacity?: number;
  imageUrl?: string;
  isPrivate?: boolean;
  tribeId?: string;
  creatorId?: string;
}): Promise<TribeEvent> {
  const db = await getAdminFirestore();
  const eventData = {
    ...data,
    rsvpCount: 0,
    isFeatured: false,
    createdAt: FieldValue.serverTimestamp(),
  };

  const docRef = await db.collection(COLLECTIONS.EVENTS || 'events').add(eventData);

  return {
    id: docRef.id,
    title: data.title,
    description: data.description,
    category: data.category,
    date: data.date,
    venue: data.venue,
    location: data.location,
    imageUrl: data.imageUrl,
    isFeatured: false,
    createdAt: new Date().toISOString(),
  };
}

// ── Day 26: RSVP State Machine ──

type RsvpStatus = 'confirmed' | 'waitlisted' | 'cancelled';

export interface RsvpResult {
  success: boolean;
  status?: RsvpStatus;
  error?: string;
}

/**
 * RSVP to an event using a Firestore Transaction to prevent race conditions.
 * If the event has a capacity limit, the RSVP is confirmed only if space remains.
 * Otherwise the user is waitlisted.
 */
export async function rsvpToEvent(
  eventId: string,
  userId: string
): Promise<RsvpResult> {
  const db = await getAdminFirestore();
  const eventRef = db.collection(COLLECTIONS.EVENTS || 'events').doc(eventId);
  const rsvpRef = eventRef.collection('rsvps').doc(userId);

  try {
    const result = await db.runTransaction(async (transaction) => {
      const eventSnap = await transaction.get(eventRef);
      if (!eventSnap.exists) {
        return { success: false, error: 'Event not found.' } as RsvpResult;
      }

      const existingRsvp = await transaction.get(rsvpRef);
      if (existingRsvp.exists) {
        const current = existingRsvp.data();
        if (current?.status === 'confirmed' || current?.status === 'waitlisted') {
          return { success: true, status: current.status as RsvpStatus };
        }
      }

      const eventData = eventSnap.data()!;
      const capacity: number | undefined = eventData.capacity;
      const rsvpCount: number = eventData.rsvpCount || 0;

      let status: RsvpStatus;
      if (capacity != null && rsvpCount >= capacity) {
        status = 'waitlisted';
      } else {
        status = 'confirmed';
        transaction.update(eventRef, {
          rsvpCount: FieldValue.increment(1),
        });
      }

      transaction.set(rsvpRef, {
        userId,
        status,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { success: true, status };
    });

    return result;
  } catch (error) {
    console.error('[RSVP] Transaction error:', error);
    return { success: false, error: 'Failed to process RSVP.' };
  }
}

/**
 * Cancel an RSVP. If the user was confirmed, decrements the count
 * and promotes the first waitlisted user.
 */
export async function cancelRsvp(
  eventId: string,
  userId: string
): Promise<RsvpResult> {
  const db = await getAdminFirestore();
  const eventRef = db.collection(COLLECTIONS.EVENTS || 'events').doc(eventId);
  const rsvpRef = eventRef.collection('rsvps').doc(userId);

  try {
    await db.runTransaction(async (transaction) => {
      const rsvpSnap = await transaction.get(rsvpRef);
      if (!rsvpSnap.exists) return;

      const rsvpData = rsvpSnap.data()!;
      transaction.update(rsvpRef, { status: 'cancelled' });

      if (rsvpData.status === 'confirmed') {
        transaction.update(eventRef, {
          rsvpCount: FieldValue.increment(-1),
        });

        // Promote first waitlisted user
        const waitlistSnap = await transaction.get(
          eventRef.collection('rsvps')
            .where('status', '==', 'waitlisted')
            .orderBy('createdAt', 'asc')
            .limit(1)
        );

        if (!waitlistSnap.empty) {
          const promoted = waitlistSnap.docs[0];
          transaction.update(promoted.ref, { status: 'confirmed' });
          transaction.update(eventRef, {
            rsvpCount: FieldValue.increment(1),
          });
        }
      }
    });

    return { success: true, status: 'cancelled' };
  } catch (error) {
    console.error('[RSVP] Cancel error:', error);
    return { success: false, error: 'Failed to cancel RSVP.' };
  }
}


