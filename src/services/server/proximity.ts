'use server';

import { getNearbyOfferings } from './firestore/offerings';
import { getDistanceInMeters } from './geohash';
// In a real app we'd import messaging from firebase-admin
// import { getMessaging } from 'firebase-admin/messaging';
// import { getAdminFirestore } from '@/lib/firebase-server';

/**
 * Processes a location update triggered by an OS-level Geofence transition.
 * Avoids constant background GPS polling to prevent battery drain.
 * Finds nearby offerings and simulates sending push notifications.
 */
export async function handleGeofenceTransition(lat: number, lng: number, userId: string): Promise<void> {
  // 1. Get nearby offerings based on Geohash
  const nearbyOfferings = await getNearbyOfferings(lat, lng);
  
  if (nearbyOfferings.length === 0) {
    return;
  }

  // 2. Filter offerings by distance (e.g. within 500 meters) and user preferences
  // (Assuming no user preferences for now for simplicity, just distance)
  const MAX_DISTANCE_METERS = 500;
  
  const relevantOfferings = nearbyOfferings.filter(offering => {
    const distance = getDistanceInMeters(
      lat, lng,
      offering.location.latitude, offering.location.longitude
    );
    return distance <= MAX_DISTANCE_METERS;
  });

  if (relevantOfferings.length === 0) {
    return;
  }

  // 3. For each relevant offering, send a notification
  for (const offering of relevantOfferings) {
    // Check if the seller has credits
    // We do a soft check here. The real deduction happens on click.
    // But we don't want to spam if we know they have 0 credits.
    // In this MVP, we will assume they have credits or skip the check.
    
    console.log(`[Proximity Engine] Match Found! User ${userId} is near Offering ${offering.id} (${offering.title})`);
    
    // Simulate FCM Push Notification
    // const db = await getAdminFirestore();
    // const userTokens = await db.collection('users').doc(userId).collection('fcm_tokens').get();
    // const tokens = userTokens.docs.map(doc => doc.data().token);
    // if (tokens.length > 0) {
    //   await getMessaging().sendEachForMulticast({
    //     tokens,
    //     notification: {
    //       title: 'Nearby Offering!',
    //       body: `${offering.title} is right around the corner!`,
    //     },
    //     data: {
    //       offeringId: offering.id,
    //       type: 'proximity_match'
    //     }
    //   });
    // }
  }
}

