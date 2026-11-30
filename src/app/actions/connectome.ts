'use server';

import { emitConnectomeEvent } from '@/services/server/ConnectomeService';

/**
 * Server action to securely relay anonymized client-side economic/resource events 
 * to the Ecosystem Connectome (Pub/Sub) for babelForge ingestion.
 */
export async function relayToConnectome(
  eventType: 'micropayment_sent' | 'boost_purchased' | 'shroomber_waste_logged' | 'gig_completed',
  geohash: string,
  volumeUsd: number
) {
  try {
    await emitConnectomeEvent({
      eventType,
      timestamp: new Date().toISOString(),
      geohash: geohash.substring(0, 5), // Blur precision for privacy
      volumeUsd
    });
  } catch (error) {
    console.error('Failed to relay to connectome', error);
  }
}

