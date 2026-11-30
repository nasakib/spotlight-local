import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import NodeGeocoder from 'node-geocoder';

const geocoder = NodeGeocoder({
  provider: 'google',
  apiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
});

export const geocodeEvent = onDocumentWritten(
  {
    document: 'events/{eventId}',
    region: 'us-central1',
    retry: false,
  },
  async (event) => {
    const after = event.data?.after?.data();
    const before = event.data?.before?.data();

    // Exit if deleted
    if (!after) return;

    // We can assume address fields are 'venue' and 'location' based on previous analysis
    const getAddress = (data: any) => {
        const parts = [data?.venue, data?.location].filter(Boolean);
        return parts.join(', ');
    };

    const newAddress = getAddress(after);
    const oldAddress = getAddress(before);

    // If address hasn't changed or is empty, or if we already have lat/lng and address hasn't changed
    if (!newAddress || (newAddress === oldAddress && after.lat != null && after.lng != null)) {
      return;
    }

    try {
      const res = await geocoder.geocode(newAddress);
      if (res && res.length > 0) {
        const { latitude, longitude } = res[0];
        
        if (latitude != null && longitude != null) {
          logger.info(`Geocoded event ${event.params.eventId} to ${latitude}, ${longitude}`);
          await event.data?.after.ref.update({
            lat: latitude,
            lng: longitude,
          });
        }
      }
    } catch (error) {
      logger.error('Geocoding failed for event', { eventId: event.params.eventId, error });
    }
  }
);
