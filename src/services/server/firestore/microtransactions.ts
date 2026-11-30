'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import * as crypto from 'crypto';

// =================================================================
// RATE LIMITING
// =================================================================

const MAX_OPERATIONS_PER_MINUTE = 10;

/**
 * Generates a rate-limit window key for the current minute.
 */
function getRateWindowKey(actorId: string): string {
  const now = new Date();
  const minute = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}${String(now.getUTCMinutes()).padStart(2, '0')}`;
  return `${actorId}:minute:${minute}`;
}

/**
 * Checks rate limit within a Firestore transaction.
 * Increments the counter atomically and throws if limit exceeded.
 */
async function checkRateLimit(
  transaction: FirebaseFirestore.Transaction,
  db: FirebaseFirestore.Firestore,
  actorId: string
): Promise<string> {
  const windowKey = getRateWindowKey(actorId);
  const rateLimitRef = db.collection(COLLECTIONS.RATE_LIMITS).doc(windowKey);
  const rateLimitSnap = await transaction.get(rateLimitRef);

  const currentCount = rateLimitSnap.exists ? Number(rateLimitSnap.data()?.count || 0) : 0;

  if (currentCount >= MAX_OPERATIONS_PER_MINUTE) {
    throw new Error('Rate limit exceeded. Please wait a moment before trying again.');
  }

  transaction.set(rateLimitRef, {
    count: FieldValue.increment(1),
    actorId,
    updatedAt: FieldValue.serverTimestamp(),
    // Auto-expire after 2 minutes using a TTL field (requires Firestore TTL policy)
    expiresAt: new Date(Date.now() + 2 * 60 * 1000),
  }, { merge: true });

  return windowKey;
}

// =================================================================
// HMAC SIGNING
// =================================================================

export async function signLedgerEntry(payload: Record<string, unknown>): Promise<string> {
  const ledgerKey = process.env.STRIPE_SECRET_KEY || 'default-ledger-key';
  return crypto.createHmac('sha256', ledgerKey).update(JSON.stringify(payload)).digest('hex');
}

// =================================================================
// ACTOR HELPERS
// =================================================================

type ActorType = 'USER' | 'BUSINESS';

function getActorCollection(actorType: ActorType): string {
  return actorType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS;
}

function getBalanceField(actorType: ActorType): string {
  return actorType === 'BUSINESS' ? 'adCredits' : 'walletBalance';
}

// =================================================================
// CORE OPERATIONS
// =================================================================

export interface DeductCreditsResult {
  actorId: string;
  deducted: number;
  remainingBalance: number;
  ledgerEntryId: string;
}

/**
 * Atomically deducts credits from an actor's balance with ledger entry and rate limiting.
 */
export async function deductCredits(
  actorId: string,
  actorType: ActorType,
  amount: number,
  reason: string
): Promise<DeductCreditsResult> {
  if (!actorId) throw new Error('Actor ID is required.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number.');

  const db = await getAdminFirestore();
  const actorRef = db.collection(getActorCollection(actorType)).doc(actorId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const balanceField = getBalanceField(actorType);

  let result: DeductCreditsResult | null = null;

  await db.runTransaction(async (transaction) => {
    const rateWindowKey = await checkRateLimit(transaction, db, actorId);
    const actorSnap = await transaction.get(actorRef);

    if (!actorSnap.exists) {
      throw new Error('Actor not found.');
    }

    const currentBalance = Number(actorSnap.data()?.[balanceField] || 0);

    if (currentBalance < amount) {
      throw new Error(`Insufficient balance. Need ${amount} credits, have ${currentBalance}.`);
    }

    transaction.update(actorRef, {
      [balanceField]: FieldValue.increment(-amount),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const signaturePayload = { type: 'CREDIT_DEDUCTION', amount, payerId: actorId, reason };
    const signature = await signLedgerEntry(signaturePayload);

    transaction.set(ledgerRef, {
      transactionId: ledgerRef.id,
      type: 'CREDIT_DEDUCTION',
      amount,
      payerId: actorId,
      payerType: actorType,
      reason,
      signature,
      rateWindowKey,
      createdAt: FieldValue.serverTimestamp(),
    });

    result = {
      actorId,
      deducted: amount,
      remainingBalance: currentBalance - amount,
      ledgerEntryId: ledgerRef.id,
    };
  });

  if (!result) throw new Error('Transaction failed unexpectedly.');
  return result;
}

export interface GrantCreditsResult {
  actorId: string;
  granted: number;
  newBalance: number;
  ledgerEntryId: string;
}

/**
 * Atomically grants credits to an actor's balance with ledger entry.
 */
export async function grantCredits(
  actorId: string,
  actorType: ActorType,
  amount: number,
  reason: string
): Promise<GrantCreditsResult> {
  if (!actorId) throw new Error('Actor ID is required.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number.');

  const db = await getAdminFirestore();
  const actorRef = db.collection(getActorCollection(actorType)).doc(actorId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const balanceField = getBalanceField(actorType);

  let result: GrantCreditsResult | null = null;

  await db.runTransaction(async (transaction) => {
    const actorSnap = await transaction.get(actorRef);

    if (!actorSnap.exists) {
      throw new Error('Actor not found.');
    }

    const currentBalance = Number(actorSnap.data()?.[balanceField] || 0);

    transaction.update(actorRef, {
      [balanceField]: FieldValue.increment(amount),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const signaturePayload = { type: 'CREDIT_GRANT', amount, receiverId: actorId, reason };
    const signature = await signLedgerEntry(signaturePayload);

    transaction.set(ledgerRef, {
      transactionId: ledgerRef.id,
      type: 'CREDIT_GRANT',
      amount,
      receiverId: actorId,
      receiverType: actorType,
      reason,
      signature,
      createdAt: FieldValue.serverTimestamp(),
    });

    result = {
      actorId,
      granted: amount,
      newBalance: currentBalance + amount,
      ledgerEntryId: ledgerRef.id,
    };
  });

  if (!result) throw new Error('Transaction failed unexpectedly.');
  return result;
}

export interface TransferCreditsResult {
  fromId: string;
  toId: string;
  transferred: number;
  fromRemainingBalance: number;
  toNewBalance: number;
  ledgerEntryId: string;
}

/**
 * Atomically transfers credits between two actors with rate limiting and ledger entries.
 */
export async function transferCredits(
  fromId: string,
  fromType: ActorType,
  toId: string,
  toType: ActorType,
  amount: number,
  reason: string
): Promise<TransferCreditsResult> {
  if (!fromId || !toId) throw new Error('Both actor IDs are required.');
  if (fromId === toId && fromType === toType) throw new Error('Cannot transfer credits to yourself.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be a positive number.');

  const db = await getAdminFirestore();
  const fromRef = db.collection(getActorCollection(fromType)).doc(fromId);
  const toRef = db.collection(getActorCollection(toType)).doc(toId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const fromBalanceField = getBalanceField(fromType);
  const toBalanceField = getBalanceField(toType);

  let result: TransferCreditsResult | null = null;

  await db.runTransaction(async (transaction) => {
    const rateWindowKey = await checkRateLimit(transaction, db, fromId);
    const [fromSnap, toSnap] = await Promise.all([
      transaction.get(fromRef),
      transaction.get(toRef),
    ]);

    if (!fromSnap.exists) throw new Error('Sender not found.');
    if (!toSnap.exists) throw new Error('Recipient not found.');

    const fromBalance = Number(fromSnap.data()?.[fromBalanceField] || 0);
    const toBalance = Number(toSnap.data()?.[toBalanceField] || 0);

    if (fromBalance < amount) {
      throw new Error(`Insufficient balance. Need ${amount} credits, have ${fromBalance}.`);
    }

    transaction.update(fromRef, {
      [fromBalanceField]: FieldValue.increment(-amount),
      updatedAt: FieldValue.serverTimestamp(),
    });

    transaction.update(toRef, {
      [toBalanceField]: FieldValue.increment(amount),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const signaturePayload = {
      type: 'CREDIT_TRANSFER',
      amount,
      payerId: fromId,
      receiverId: toId,
      reason,
    };
    const signature = await signLedgerEntry(signaturePayload);

    transaction.set(ledgerRef, {
      transactionId: ledgerRef.id,
      type: 'CREDIT_TRANSFER',
      amount,
      payerId: fromId,
      payerType: fromType,
      receiverId: toId,
      receiverType: toType,
      reason,
      signature,
      rateWindowKey,
      createdAt: FieldValue.serverTimestamp(),
    });

    result = {
      fromId,
      toId,
      transferred: amount,
      fromRemainingBalance: fromBalance - amount,
      toNewBalance: toBalance + amount,
      ledgerEntryId: ledgerRef.id,
    };
  });

  if (!result) throw new Error('Transaction failed unexpectedly.');
  return result;
}

// =================================================================
// BALANCE & HISTORY QUERIES
// =================================================================

/**
 * Reads the current credit balance for an actor.
 */
export async function getBalanceForActor(
  actorId: string,
  actorType: ActorType
): Promise<number> {
  if (!actorId) return 0;

  const db = await getAdminFirestore();
  const actorRef = db.collection(getActorCollection(actorType)).doc(actorId);
  const actorSnap = await actorRef.get();

  if (!actorSnap.exists) return 0;

  const balanceField = getBalanceField(actorType);
  return Number(actorSnap.data()?.[balanceField] || 0);
}

export interface LedgerEntry {
  id: string;
  type: string;
  amount: number;
  payerId?: string;
  payerType?: string;
  receiverId?: string;
  receiverType?: string;
  reason?: string;
  description?: string;
  createdAt?: string;
}

/**
 * Returns the most recent ledger entries for an actor (as payer or receiver).
 */
export async function getLedgerHistoryForActor(
  actorId: string,
  limit: number = 50
): Promise<LedgerEntry[]> {
  if (!actorId) return [];

  const db = await getAdminFirestore();
  const ledgerCollection = db.collection(COLLECTIONS.LEDGER);

  // Query as payer
  const payerQuery = ledgerCollection
    .where('payerId', '==', actorId)
    .orderBy('createdAt', 'desc')
    .limit(limit);

  // Query as receiver
  const receiverQuery = ledgerCollection
    .where('receiverId', '==', actorId)
    .orderBy('createdAt', 'desc')
    .limit(limit);

  const [payerSnap, receiverSnap] = await Promise.all([
    payerQuery.get(),
    receiverQuery.get(),
  ]);

  const entriesMap = new Map<string, LedgerEntry>();

  const processDoc = (doc: FirebaseFirestore.QueryDocumentSnapshot) => {
    const data = doc.data();
    const createdAt = data.createdAt?.toDate?.()?.toISOString?.() || data.createdAt || undefined;
    entriesMap.set(doc.id, {
      id: doc.id,
      type: data.type || 'UNKNOWN',
      amount: Number(data.amount || 0),
      payerId: data.payerId,
      payerType: data.payerType,
      receiverId: data.receiverId,
      receiverType: data.receiverType,
      reason: data.reason || data.description,
      description: data.description || data.reason,
      createdAt,
    });
  };

  payerSnap.docs.forEach(processDoc);
  receiverSnap.docs.forEach(processDoc);

  return Array.from(entriesMap.values())
    .sort((a, b) => {
      if (!a.createdAt || !b.createdAt) return 0;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, limit);
}


/**
 * Adds credits to an actor's balance exactly once for a Stripe checkout session.
 */
export async function addCreditsToActorForSession(
  actorId: string,
  actorType: ActorType,
  amount: number,
  sessionId: string
): Promise<void> {
  const db = await getAdminFirestore();
  const actorRef = db.collection(getActorCollection(actorType)).doc(actorId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const balanceField = getBalanceField(actorType);

  await db.runTransaction(async (transaction) => {
    const actorSnap = await transaction.get(actorRef);
    if (!actorSnap.exists) {
      throw new Error('Actor not found.');
    }

    const processedSessions = (actorSnap.data()?.processedCreditPurchaseSessions as string[] | undefined) || [];
    if (processedSessions.includes(sessionId)) {
      return; // Already processed
    }

    transaction.update(actorRef, {
      [balanceField]: FieldValue.increment(amount),
      processedCreditPurchaseSessions: FieldValue.arrayUnion(sessionId),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const signaturePayload = { type: 'CREDIT_PURCHASE', amount, receiverId: actorId, sessionId };
    const signature = await signLedgerEntry(signaturePayload);

    transaction.set(ledgerRef, {
      transactionId: ledgerRef.id,
      type: 'CREDIT_PURCHASE',
      amount,
      receiverId: actorId,
      receiverType: actorType,
      sessionId,
      signature,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
}

