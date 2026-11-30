import { PubSub } from '@google-cloud/pubsub';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load env
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

// Ensure firebase admin is initialized
if (!getApps().length) {
  // Try to use GOOGLE_APPLICATION_CREDENTIALS or default credentials
  try {
    initializeApp();
  } catch (e) {
    console.error("Failed to initialize Firebase Admin in Connectome Listener.", e);
    process.exit(1);
  }
}

const db = getFirestore();
const pubsub = new PubSub();
const SUBSCRIPTION_NAME = 'harmonic-state-vectors-sub-studio';

async function listenToConnectome() {
  console.log(`[Studio Connectome] Initializing listener on subscription: ${SUBSCRIPTION_NAME}`);
  
  const subscription = pubsub.subscription(SUBSCRIPTION_NAME);

  subscription.on('message', async (message) => {
    try {
      const data = JSON.parse(message.data.toString());
      if (data.harmony_score !== undefined) {
        console.log(`[Studio Connectome] Received harmony score: ${data.harmony_score}`);
        
        // Write to Firestore so the frontend can react to it
        await db.collection('system').doc('connectome').set({
          harmony_score: data.harmony_score,
          harmonic_frequency: data.harmonic_frequency,
          last_updated: new Date()
        }, { merge: true });
        
      }
    } catch (e) {
      console.error(`[Studio Connectome] Error processing message:`, e);
    } finally {
      message.ack();
    }
  });

  subscription.on('error', (error) => {
    console.error('[Studio Connectome] Subscription error:', error);
  });
}

listenToConnectome().catch(console.error);
