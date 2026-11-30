import { PubSub } from '@google-cloud/pubsub';

// Initialize PubSub (Uses GOOGLE_APPLICATION_CREDENTIALS automatically if set, or local emulators)
const pubsub = new PubSub();

// The connective artery between Spotlight Local and babelForge
const FLOWS_TOPIC_NAME = 'local-resource-flows';

interface ConnectomeEvent {
  eventType: 'micropayment_sent' | 'boost_purchased' | 'shroomber_waste_logged' | 'gig_completed';
  timestamp: string;
  geohash: string;    // Only broad geohash sent to preserve privacy
  volumeUsd: number;  // Generalized economic impact
}

/**
 * Pushes an anonymized, aggregated resource vector to the Ecosystem Connectome.
 * This is ingested by babelForge to map topological grid health.
 */
export async function emitConnectomeEvent(event: ConnectomeEvent) {
  try {
    const topic = pubsub.topic(FLOWS_TOPIC_NAME);
    
    // Convert payload to buffer
    const dataBuffer = Buffer.from(JSON.stringify(event));

    // Publish to GCP
    const messageId = await topic.publishMessage({ data: dataBuffer });
    console.log(`[Connectome] Emitted topological flow vector: ${messageId}`);
  } catch (error) {
    console.error(`[Connectome] Failed to emit vector to ${FLOWS_TOPIC_NAME}:`, error);
  }
}

