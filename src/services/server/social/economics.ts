'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import * as crypto from 'crypto';

// --- DYNAMIC BUSINESS LOGIC CONFIGURATION ---
// These values are subject to change based on AI analysis of trends and patterns.
// Currently configured to make connections profitable for the receiver.
const ECONOMICS_CONFIG = {
  connectionCost: 5,     // The cost paid by the initiator
  connectionReward: 4,   // The reward given to the receiver (profitable connection)
  platformFee: 1,        // The amount burned/kept by the platform
  pwaInstallReward: 100, // One-time reward for downloading the PWA
  sponsorPostCost: 25,   // Cost to sponsor a pulse
  sponsorPlanCost: 50,   // Cost to sponsor a plan
  sponsorTribeCost: 100, // Cost to sponsor a tribe
};

// Manual follows/connections are intentionally free.
const MANUAL_CONNECTION_COST = 0;
const MANUAL_CONNECTION_REWARD = 0;

type ActorType = 'USER' | 'BUSINESS';

type ApplyConnectionEconomicsArgs = {
  db: FirebaseFirestore.Firestore;
  transaction: FirebaseFirestore.Transaction;
  connectionId: string;
  followerId: string;
  followerType: ActorType;
  followingId: string;
  followingType: ActorType;
  followerRef: FirebaseFirestore.DocumentReference;
  followingRef: FirebaseFirestore.DocumentReference;
  followerData: FirebaseFirestore.DocumentData;
  followingData: FirebaseFirestore.DocumentData;
};

function createLedgerSignature(payload: {
  type: string;
  amount: number;
  rewardAmount: number;
  payerId: string;
  receiverId: string;
  isIOU: boolean;
}): string {
  const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
  return crypto.createHmac('sha256', ledgerKey).update(JSON.stringify(payload)).digest('hex');
}

/**
 * Applies connection economics in an existing transaction so callers can keep
 * side effects (credits + connection write) fully atomic.
 */
export async function applyConnectionEconomicsInTransaction({
  db,
  transaction,
  connectionId,
  followerId,
  followerType,
  followingId,
  followingType,
  followerRef,
  followingRef,
  followerData,
  followingData,
}: ApplyConnectionEconomicsArgs): Promise<{ payerType: string; amount: number }> {
  const connectionCost = MANUAL_CONNECTION_COST;
  const connectionReward = MANUAL_CONNECTION_REWARD;

  let payerId: string;
  let payerType: 'USER' | 'BUSINESS' | 'SPOTLIGHT';
  let payerRef: FirebaseFirestore.DocumentReference | null = null;
  let payerBalanceField: 'walletBalance' | 'adCredits' = 'walletBalance';

  let receiverId = followingId;
  let receiverType: ActorType = followingType;
  let receiverRef = followingRef;
  let receiverBalanceField: 'walletBalance' | 'adCredits' = followingType === 'BUSINESS' ? 'adCredits' : 'walletBalance';

  if (followerType === 'BUSINESS') {
    // Business outreach: business pays ad credits.
    payerId = followerId;
    payerType = 'BUSINESS';
    payerRef = followerRef;
    payerBalanceField = 'adCredits';
  } else if (followingType === 'BUSINESS') {
    // Lead generation: business receiving follow pays, user gets reward.
    payerId = followingId;
    payerType = 'BUSINESS';
    payerRef = followingRef;
    payerBalanceField = 'adCredits';

    receiverId = followerId;
    receiverType = 'USER';
    receiverRef = followerRef;
    receiverBalanceField = 'walletBalance';
  } else {
    // User-to-user connection routing.
    const followerTier = followerData.authTier || 0;
    const followingTier = followingData.authTier || 0;

    if (followerTier >= 2 && followingTier >= 2) {
      payerId = 'SPOTLIGHT';
      payerType = 'SPOTLIGHT';
      payerRef = null;
    } else {
      payerId = followerId;
      payerType = 'USER';
      payerRef = followerRef;
      payerBalanceField = 'walletBalance';
    }
  }

  if (connectionCost > 0 && payerType !== 'SPOTLIGHT' && payerRef) {
    const balanceData = payerId === followerId ? followerData : followingData;
    const currentBalance = Number(balanceData[payerBalanceField] || 0);
    const legacyUserAdCredits = payerType === 'USER' ? Number(balanceData.adCredits || 0) : 0;
    const totalAvailableBalance = payerType === 'USER'
      ? currentBalance + legacyUserAdCredits
      : currentBalance;

    if (totalAvailableBalance < connectionCost) {
      throw new Error(`Insufficient ${payerType === 'BUSINESS' ? 'ad credits' : 'wallet balance'} to complete this connection. Need ${connectionCost}.`);
    }

    if (payerType === 'USER' && currentBalance < connectionCost) {
      const remainingDebitFromLegacyCredits = connectionCost - currentBalance;
      transaction.update(payerRef, {
        walletBalance: 0,
        adCredits: FieldValue.increment(-remainingDebitFromLegacyCredits),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      transaction.update(payerRef, {
        [payerBalanceField]: FieldValue.increment(-connectionCost),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

  }

  if (connectionReward > 0 && payerId !== receiverId) {
    transaction.update(receiverRef, {
      [receiverBalanceField]: FieldValue.increment(connectionReward),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const isSubsidized = payerType === 'SPOTLIGHT';

  const ledgerPayload: Record<string, unknown> = {
    transactionId: ledgerRef.id,
    type: 'CONNECTION',
    amount: connectionCost,
    rewardAmount: connectionReward,
    payerId,
    payerType,
    receiverId,
    receiverType,
    followerId,
    followerType,
    followingId,
    followingType,
    connectionId,
    timestamp: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
    description: isSubsidized
      ? 'Spotlight subsidized high-value connection. IOU Issued.'
      : 'Manual connection recorded (no charge).',
    isIOU: isSubsidized,
    iouDisclaimer: isSubsidized ? 'We will only be able to honor what we can afford. Subject to available funds.' : null,
  };

  ledgerPayload.signature = createLedgerSignature({
    type: 'CONNECTION',
    amount: connectionCost,
    rewardAmount: connectionReward,
    payerId,
    receiverId,
    isIOU: isSubsidized,
  });

  transaction.set(ledgerRef, ledgerPayload);

  return { payerType, amount: connectionCost };
}

/**
 * Handles the logic for sponsoring an item (post, plan, tribe).
 * Deducts credits from the actor and marks the item as sponsored.
 */
export async function sponsorItem(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  targetCollection: string,
  targetId: string
): Promise<{ success: boolean; message: string }> {
  const db = await getAdminFirestore();
  const actorRef = db.collection(actorType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS).doc(actorId);
  const targetRef = db.collection(targetCollection).doc(targetId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();

  let cost = ECONOMICS_CONFIG.sponsorPostCost;
  if (targetCollection === COLLECTIONS.PUBLIC_PLANS) cost = ECONOMICS_CONFIG.sponsorPlanCost;
  if (targetCollection === COLLECTIONS.TRIBES) cost = ECONOMICS_CONFIG.sponsorTribeCost;

  try {
    return await db.runTransaction(async (transaction) => {
      const [actorSnap, targetSnap] = await Promise.all([
        transaction.get(actorRef),
        transaction.get(targetRef)
      ]);

      if (!actorSnap.exists) throw new Error('Actor not found.');
      if (!targetSnap.exists) throw new Error('Target item not found.');

      const actorData = actorSnap.data()!;
      const balanceField = actorType === 'BUSINESS' ? 'adCredits' : 'walletBalance';
      const currentBalance = actorData[balanceField];

      if (currentBalance === undefined || typeof currentBalance !== 'number') {
        throw new Error(`Invalid balance: ${balanceField} is missing or corrupted. Please contact support.`);
      }

      if (currentBalance < cost) {
        throw new Error(`Insufficient balance. Need ${cost} credits, have ${currentBalance}.`);
      }

      // Deduct balance
      transaction.update(actorRef, {
        [balanceField]: FieldValue.increment(-cost)
      });

      // Mark as sponsored
      transaction.update(targetRef, {
        isSponsored: true,
        sponsoredAt: FieldValue.serverTimestamp(),
        sponsoredBy: actorId
      });

      // Ledger Entry
      const ledgerPayload: Record<string, unknown> = {
        transactionId: ledgerRef.id,
        type: 'SPONSORSHIP',
        amount: cost,
        payerId: actorId,
        payerType: actorType,
        targetCollection,
        targetId,
        timestamp: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        description: `Sponsored ${targetCollection} item ${targetId}.`
      };

      const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
      const dataToSign = JSON.stringify({
        type: ledgerPayload.type,
        amount: ledgerPayload.amount,
        payerId: ledgerPayload.payerId,
        targetId: ledgerPayload.targetId
      });
      ledgerPayload.signature = crypto.createHmac('sha256', ledgerKey).update(dataToSign).digest('hex');

      transaction.set(ledgerRef, ledgerPayload);

      return { success: true, message: `Successfully sponsored! ${cost} credits deducted.` };
    });
  } catch (error) {
    console.error('Sponsorship error:', error);
    return { success: false, message: error instanceof Error ? error.message : 'An error occurred during sponsorship.' };
  }
}

/**
 * Evaluates the "Smart Tab" logic and processes the microtransaction for a connection.
 * - Determines who pays (Spotlight, Sender, or Receiver).
 * - Distributes rewards to make connections profitable for the receiver.
 * - Issues an IOU if Spotlight foots the bill.
 * - Deducts balance, adds reward, and writes to the hack-resistant ledger.
 */
export async function processConnectionTransaction(
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
): Promise<{ payerType: string; amount: number }> {
  const db = await getAdminFirestore();

  const followerRef = db.collection(followerType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS).doc(followerId);
  const followingRef = db.collection(followingType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS).doc(followingId);
  const connectionId = `${followerType}_${followerId}_${followingType}_${followingId}`;

  return await db.runTransaction(async (transaction) => {
    const [followerSnap, followingSnap] = await Promise.all([
      transaction.get(followerRef),
      transaction.get(followingRef)
    ]);

    if (!followerSnap.exists || !followingSnap.exists) {
      throw new Error('One or both actors not found.');
    }

    return await applyConnectionEconomicsInTransaction({
      db,
      transaction,
      connectionId,
      followerId,
      followerType,
      followingId,
      followingType,
      followerRef,
      followingRef,
      followerData: followerSnap.data()!,
      followingData: followingSnap.data()!,
    });
  });
}

/**
 * Claims the one-time PWA installation reward (100 credits).
 */
export async function claimPwaInstallReward(userId: string): Promise<{ success: boolean; message: string }> {
  const db = await getAdminFirestore();
  const userRef = db.collection(COLLECTIONS.USERS).doc(userId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();

  try {
    return await db.runTransaction(async (transaction) => {
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists) {
        throw new Error('User not found.');
      }

      const userData = userSnap.data()!;
      if (userData.hasClaimedPwaReward) {
        return { success: false, message: 'You have already claimed your PWA installation reward.' };
      }

      if (userData.walletBalance === undefined) {
        console.warn(`[claimPwaInstallReward] walletBalance missing for user ${userId}. Using set with merge to safely initialize.`);
      }

      // Grant credits
      transaction.set(userRef, {
        walletBalance: FieldValue.increment(ECONOMICS_CONFIG.pwaInstallReward),
        hasClaimedPwaReward: true,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      // Ledger Entry
      const ledgerPayload: Record<string, unknown> = {
        transactionId: ledgerRef.id,
        type: 'PWA_INSTALL_REWARD',
        amount: ECONOMICS_CONFIG.pwaInstallReward,
        receiverId: userId,
        receiverType: 'USER',
        timestamp: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        description: 'One-time PWA installation reward of 100 credits.'
      };

      const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
      const dataToSign = JSON.stringify({
        type: ledgerPayload.type,
        amount: ledgerPayload.amount,
        receiverId: ledgerPayload.receiverId
      });
      ledgerPayload.signature = crypto.createHmac('sha256', ledgerKey).update(dataToSign).digest('hex');

      transaction.set(ledgerRef, ledgerPayload);

      return { success: true, message: `Successfully claimed ${ECONOMICS_CONFIG.pwaInstallReward} credits!` };
    });
  } catch (error) {
    console.error('Failed to claim PWA reward:', error);
    return { success: false, message: 'An error occurred while claiming your reward.' };
  }
}

