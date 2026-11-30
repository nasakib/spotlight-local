'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { FieldValue } from 'firebase-admin/firestore';
import { getDistanceInMeters } from '@/services/server/geohash';
import { batchGetUsers, type UserProfileData } from '@/services/server/social/users';
import {
  getDefaultTribeModerationPolicy,
  normalizeTribeModerationPolicy,
  type TribeModerationPolicy,
} from './moderation-policy';

// =================================================================
// TYPES
// =================================================================

export interface TribeData {
  id: string;
  name: string;
  description?: string;
  tags?: string[];
  rules?: string;
  isAnonymous?: boolean;
  allowedRadius?: number; // Distance in miles
  location?: { lat: number; lng: number }; // Center location
  bannedIds?: string[]; // Array of user IDs banned from this tribe
  creatorId: string;
  memberCount: number;
  postCount: number;
  memberIds: string[];
  isSponsored: boolean;
  sponsorshipGoal: number;
  sponsorshipRaised: number;
  sponsors: Record<string, number>; // userId -> amount contributed
  coCreatorIds?: string[];
  isAiEnabled?: boolean;
  isHidden?: boolean;
  moderationPolicy: TribeModerationPolicy;
  createdAt?: string;
}

export interface TribeInvite {
  id: string;
  tribeId: string;
  code: string;
  creatorId: string;
  createdAt: string;
  expiresAt?: string;
  uses: number;
  maxUses?: number;
}

export interface JoinRequest {
  id: string;
  tribeId: string;
  userId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  tribeId: string;
  reporterId: string;
  targetId: string; // The ID of the post or comment
  targetType: 'post' | 'comment';
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
}

export type TribeDirectiveKey = 'isHidden' | 'isAiEnabled';
export type TribeDirectiveStatus = 'pending' | 'applied' | 'vetoed';

export interface TribeGovernanceUser {
  id: string;
  name: string;
  username?: string;
  photoURL?: string;
}

export interface TribeDirectiveVote {
  userId: string;
  votedAt: string;
  name: string;
  username?: string;
  photoURL?: string;
}

export interface TribeDirectiveProposal {
  directive: TribeDirectiveKey;
  proposedValue: boolean;
  proposerId: string;
  proposerName: string;
  voterIds: string[];
  requiredVotes: number;
  remainingVotes: number;
  status: TribeDirectiveStatus;
  createdAt: string;
  updatedAt: string;
  appliedAt?: string;
  vetoedBy?: string;
  vetoedAt?: string;
  votes: TribeDirectiveVote[];
}

export interface TribeDirectiveBoardItem {
  directive: TribeDirectiveKey;
  label: string;
  description: string;
  effectiveValue: boolean;
  proposal?: TribeDirectiveProposal;
}

export interface TribeControlBoardData {
  tribeId: string;
  creator: TribeGovernanceUser;
  coCreators: TribeGovernanceUser[];
  coCreatorIds: string[];
  requiredVotes: number;
  directives: TribeDirectiveBoardItem[];
}

interface TribeDirectiveDoc {
  directive: TribeDirectiveKey;
  proposedValue: boolean;
  proposerId: string;
  voterIds: string[];
  voteLog?: Record<string, string>;
  status: TribeDirectiveStatus;
  createdAt: string;
  updatedAt: string;
  requiredVotes: number;
  remainingVotes: number;
  appliedAt?: string;
  vetoedBy?: string;
  vetoedAt?: string;
}

const TRIBE_DIRECTIVE_META: Record<TribeDirectiveKey, { label: string; description: string }> = {
  isHidden: {
    label: 'Visibility Directive',
    description: 'Controls whether this tribe is hidden from public discovery surfaces.',
  },
  isAiEnabled: {
    label: 'AI Directive',
    description: 'Controls whether AI copilot support is enabled for this tribe.',
  },
};

const TRIBE_DIRECTIVE_KEYS = Object.keys(TRIBE_DIRECTIVE_META) as TribeDirectiveKey[];

function normalizeCoCreatorIds(rawIds: unknown, creatorId: string): string[] {
  if (!Array.isArray(rawIds)) return [];
  const deduped = new Set<string>();
  for (const id of rawIds) {
    if (typeof id !== 'string') continue;
    const trimmed = id.trim();
    if (!trimmed || trimmed === creatorId) continue;
    deduped.add(trimmed);
  }
  return Array.from(deduped);
}

function mapTribeData(id: string, raw: Record<string, unknown>): TribeData {
  const creatorId = typeof raw.creatorId === 'string' ? raw.creatorId : '';
  return {
    id,
    name: (raw.name as string) || 'Tribe',
    description: raw.description as string | undefined,
    tags: (raw.tags as string[]) || [],
    rules: (raw.rules as string) || undefined,
    isAnonymous: (raw.isAnonymous as boolean) || false,
    allowedRadius: raw.allowedRadius as number | undefined,
    location: raw.location as { lat: number; lng: number } | undefined,
    bannedIds: (raw.bannedIds as string[]) || [],
    creatorId,
    memberCount: (raw.memberCount as number) || 0,
    postCount: (raw.postCount as number) || 0,
    memberIds: (raw.memberIds as string[]) || [],
    isSponsored: (raw.isSponsored as boolean) || false,
    sponsorshipGoal: (raw.sponsorshipGoal as number) || 50,
    sponsorshipRaised: (raw.sponsorshipRaised as number) || 0,
    sponsors: (raw.sponsors as Record<string, number>) || {},
    coCreatorIds: normalizeCoCreatorIds(raw.coCreatorIds, creatorId),
    isAiEnabled: (raw.isAiEnabled as boolean) ?? true,
    isHidden: (raw.isHidden as boolean) ?? false,
    moderationPolicy: normalizeTribeModerationPolicy(raw.moderationPolicy as Partial<TribeModerationPolicy> | undefined),
    createdAt: serializeTimestamp(raw.createdAt) || undefined,
  };
}

function calculateRequiredVotes(coCreatorIds: string[]): number {
  if (coCreatorIds.length === 0) return 0;
  return Math.floor(coCreatorIds.length / 2) + 1;
}

function ensureDirectiveValue(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback;
}

// =================================================================
// CREATE TRIBE
// =================================================================

/**
 * Create a new tribe.
 */
export async function createTribe(
  name: string,
  description: string,
  creatorId: string,
  isAiEnabled: boolean = true,
  isHidden: boolean = false,
  tags: string[] = [],
  rules: string = '',
  isAnonymous: boolean = false,
  allowedRadius?: number,
  location?: { lat: number; lng: number }
): Promise<TribeData> {
  const db = await getAdminFirestore();
  if (!name?.trim()) throw new Error('Tribe name is required.');
  if (!creatorId) throw new Error('Creator ID is required.');

  const tribeData = sanitizeForFirestore({
    name: name.trim(),
    description: description?.trim() || null,
    tags,
    rules: rules?.trim() || null,
    isAnonymous,
    allowedRadius: allowedRadius || null,
    location: location || null,
    bannedIds: [],
    creatorId,
    memberCount: 1,
    postCount: 0,
    memberIds: [creatorId],
    isSponsored: false,
    sponsorshipGoal: 50,
    sponsorshipRaised: 0,
    sponsors: {},
    coCreatorIds: [],
    isAiEnabled,
    isHidden,
    moderationPolicy: getDefaultTribeModerationPolicy(),
    createdAt: FieldValue.serverTimestamp(),
  });

  const docRef = await db.collection(COLLECTIONS.TRIBES).add(tribeData);

  // Add creator as a member
  await db.collection(COLLECTIONS.TRIBES).doc(docRef.id).collection(SUBCOLLECTIONS.MEMBERS).doc(creatorId).set({
    userId: creatorId,
    role: 'ADMIN',
    isAnonymous,
    joinedAt: FieldValue.serverTimestamp(),
  });

  return {
    id: docRef.id,
    name: name.trim(),
    description: description?.trim(),
    tags,
    rules: rules?.trim() || undefined,
    isAnonymous,
    allowedRadius,
    location,
    bannedIds: [],
    creatorId,
    memberCount: 1,
    postCount: 0,
    memberIds: [creatorId],
    isSponsored: false,
    sponsorshipGoal: 50,
    sponsorshipRaised: 0,
    sponsors: {},
    coCreatorIds: [],
    isAiEnabled,
    isHidden,
    moderationPolicy: getDefaultTribeModerationPolicy(),
    createdAt: new Date().toISOString(),
  };
}

// =================================================================
// LIST TRIBES
// =================================================================

/**
 * Get all tribes.
 */
export async function getTribes(): Promise<TribeData[]> {
  const db = await getAdminFirestore();

  const snap = await db.collection(COLLECTIONS.TRIBES).orderBy('createdAt', 'desc').get();

  return snap.docs.map((doc) => mapTribeData(doc.id, doc.data()));
}

// =================================================================
// JOIN / LEAVE
// =================================================================

/**
 * Join a tribe.
 */
export async function joinTribe(
  tribeId: string, 
  userId: string, 
  isAnonymous: boolean = false,
  userLocation?: { lat: number; lng: number }
): Promise<void> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId) throw new Error('Tribe ID and User ID are required.');

  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const tribeSnap = await tribeRef.get();
  
  if (!tribeSnap.exists) {
    throw new Error('Tribe not found.');
  }

  const tribeData = tribeSnap.data()!;

  // Check if user is banned
  if (tribeData.bannedIds?.includes(userId)) {
    throw new Error('You are banned from this tribe.');
  }

  // Check distance constraints
  if (tribeData.allowedRadius && tribeData.location) {
    if (!userLocation) {
      throw new Error('This tribe requires your location to verify you are within its allowed radius.');
    }
    const distanceMeters = getDistanceInMeters(
      userLocation.lat, userLocation.lng,
      tribeData.location.lat, tribeData.location.lng
    );
    const distanceMiles = distanceMeters / 1609.34;
    
    if (distanceMiles > tribeData.allowedRadius) {
      throw new Error(`You must be within ${tribeData.allowedRadius} miles of this tribe to join.`);
    }
  }

  const memberRef = tribeRef.collection(SUBCOLLECTIONS.MEMBERS).doc(userId);
  const memberSnap = await memberRef.get();

  if (memberSnap.exists) {
    throw new Error('You are already a member of this tribe.');
  }

  const batch = db.batch();
  batch.set(memberRef, {
    userId,
    role: 'MEMBER',
    isAnonymous,
    joinedAt: FieldValue.serverTimestamp(),
  });
  batch.update(tribeRef, {
    memberCount: FieldValue.increment(1),
    memberIds: FieldValue.arrayUnion(userId),
  });
  await batch.commit();
}

/**
 * Leave a tribe.
 */
export async function leaveTribe(tribeId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId) throw new Error('Tribe ID and User ID are required.');

  const memberRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(userId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) return;

  const batch = db.batch();
  batch.delete(memberRef);
  batch.update(db.collection(COLLECTIONS.TRIBES).doc(tribeId), {
    memberCount: FieldValue.increment(-1),
    memberIds: FieldValue.arrayRemove(userId),
    coCreatorIds: FieldValue.arrayRemove(userId),
  });
  batch.update(db.collection(COLLECTIONS.CHAT_THREADS).doc(`tribe_${tribeId}`), {
    participantIds: FieldValue.arrayRemove(userId),
  });
  await batch.commit();
}

// =================================================================
// MEMBERSHIP CHECK
// =================================================================

/**
 * Check if a user is a member of a tribe.
 */
export async function isTribeMember(tribeId: string, userId: string): Promise<boolean> {
  const db = await getAdminFirestore();
  const memberRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(userId);
  const snap = await memberRef.get();
  return snap.exists;
}

// =================================================================
// SPONSORSHIP & VISIBILITY QUERIES
// =================================================================

/**
 * Get tribes the user is a member of.
 */
export async function getUserTribes(userId: string): Promise<TribeData[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.TRIBES)
    .where('memberIds', 'array-contains', userId)
    .orderBy('createdAt', 'desc');

  let snap;
  try {
    snap = await q.get();
  } catch {
    // If index doesn't exist yet, fall back to unordered query
    snap = await db.collection(COLLECTIONS.TRIBES)
      .where('memberIds', 'array-contains', userId)
      .get();
  }

  const tribes = snap.docs.map((doc) => mapTribeData(doc.id, doc.data()));

  // Sort in memory in case we hit the fallback query
  tribes.sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });

  return tribes;
}

/**
 * Get all sponsored tribes for the public page.
 */
export async function getSponsoredTribes(): Promise<TribeData[]> {
  const db = await getAdminFirestore();
  const snap = await db.collection(COLLECTIONS.TRIBES)
    .where('isSponsored', '==', true)
    .orderBy('createdAt', 'desc')
    .get();

  return snap.docs.map((doc) => mapTribeData(doc.id, doc.data()));
}

/**
 * Contribute to a tribe's sponsorship goal.
 */
export async function contributeToTribeSponsorship(tribeId: string, userId: string, amount: number): Promise<void> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId || amount <= 0) throw new Error('Invalid contribution data.');

  const docRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  
  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(docRef);
    if (!doc.exists) throw new Error('Tribe not found.');
    
    const d = doc.data()!;
    const newRaised = (d.sponsorshipRaised || 0) + amount;
    const goal = d.sponsorshipGoal || 50;
    const isSponsored = newRaised >= goal;
    
    const currentSponsors = d.sponsors || {};
    const newSponsors = {
        ...currentSponsors,
        [userId]: (currentSponsors[userId] || 0) + amount
    };

    transaction.update(docRef, {
        sponsorshipRaised: newRaised,
        sponsors: newSponsors,
        isSponsored: isSponsored
    });
  });
}

/**
 * Contribute to a tribe exactly once for a Stripe checkout session.
 */
export async function contributeToTribeSponsorshipForSession(
  tribeId: string,
  userId: string,
  amount: number,
  sessionId: string
): Promise<void> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId || amount <= 0 || !sessionId) {
    throw new Error('Invalid contribution data.');
  }

  const docRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);

  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(docRef);
    if (!doc.exists) throw new Error('Tribe not found.');

    const d = doc.data()!;
    const processedSessions = (d.processedSponsorshipSessions as string[] | undefined) || [];
    if (processedSessions.includes(sessionId)) {
      return;
    }

    const newRaised = (d.sponsorshipRaised || 0) + amount;
    const goal = d.sponsorshipGoal || 50;
    const isSponsored = newRaised >= goal;
    const currentSponsors = d.sponsors || {};
    const newSponsors = {
      ...currentSponsors,
      [userId]: (currentSponsors[userId] || 0) + amount,
    };

    transaction.update(docRef, {
      sponsorshipRaised: newRaised,
      sponsors: newSponsors,
      isSponsored,
      processedSponsorshipSessions: FieldValue.arrayUnion(sessionId),
    });
  });
}

// =================================================================
// AI TOGGLE
// =================================================================

/**
 * Toggle AI enabled/disabled for a tribe. Any member can do this.
 */
export async function toggleTribeAi(
  tribeId: string,
  userId: string,
  enabled: boolean
): Promise<void> {
  const db = await getAdminFirestore();
  const docRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const doc = await docRef.get();
  
  if (!doc.exists) throw new Error('Tribe not found.');
  const d = doc.data()!;
  if (!d.memberIds?.includes(userId)) throw new Error('Only tribe members can toggle AI.');
  
  await docRef.update({ isAiEnabled: enabled });
}

/**
 * Get a single tribe by ID.
 */
export async function getTribeById(tribeId: string): Promise<TribeData | null> {
  const db = await getAdminFirestore();
  const doc = await db.collection(COLLECTIONS.TRIBES).doc(tribeId).get();
  if (!doc.exists) return null;

  return mapTribeData(doc.id, doc.data()!);
}

// =================================================================
// CO-CREATORS & GOVERNANCE
// =================================================================

function asGovernanceUser(
  userId: string,
  usersMap: Map<string, UserProfileData>
): TribeGovernanceUser {
  const user = usersMap.get(userId);
  return {
    id: userId,
    name: user?.name || user?.username || 'Unknown User',
    username: user?.username,
    photoURL: user?.photoURL,
  };
}

export async function getTribeControlBoard(tribeId: string): Promise<TribeControlBoardData> {
  const db = await getAdminFirestore();
  if (!tribeId) throw new Error('Tribe ID is required.');

  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const tribeSnap = await tribeRef.get();
  if (!tribeSnap.exists) throw new Error('Tribe not found.');

  const tribe = mapTribeData(tribeSnap.id, tribeSnap.data()!);
  const coCreatorIds = normalizeCoCreatorIds(tribe.coCreatorIds, tribe.creatorId);
  const requiredVotes = calculateRequiredVotes(coCreatorIds);

  const userIds = Array.from(new Set([tribe.creatorId, ...coCreatorIds]));
  const usersMap = await batchGetUsers(db, userIds);

  const creator = asGovernanceUser(tribe.creatorId, usersMap);
  const coCreators = coCreatorIds.map((id) => asGovernanceUser(id, usersMap));

  const directivesSnap = await tribeRef.collection(SUBCOLLECTIONS.DIRECTIVES).get();
  const directiveDocs = new Map<TribeDirectiveKey, TribeDirectiveDoc>();

  directivesSnap.docs.forEach((doc) => {
    if (!TRIBE_DIRECTIVE_KEYS.includes(doc.id as TribeDirectiveKey)) return;
    const raw = doc.data() as Partial<TribeDirectiveDoc>;
    const directive = doc.id as TribeDirectiveKey;
    directiveDocs.set(directive, {
      directive,
      proposedValue: ensureDirectiveValue(raw.proposedValue, false),
      proposerId: typeof raw.proposerId === 'string' ? raw.proposerId : tribe.creatorId,
      voterIds: Array.isArray(raw.voterIds) ? raw.voterIds.filter((id): id is string => typeof id === 'string') : [],
      voteLog: raw.voteLog && typeof raw.voteLog === 'object' ? raw.voteLog : {},
      status: raw.status === 'applied' || raw.status === 'vetoed' ? raw.status : 'pending',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      requiredVotes: typeof raw.requiredVotes === 'number' ? raw.requiredVotes : requiredVotes,
      remainingVotes: typeof raw.remainingVotes === 'number' ? raw.remainingVotes : requiredVotes,
      appliedAt: typeof raw.appliedAt === 'string' ? raw.appliedAt : undefined,
      vetoedBy: typeof raw.vetoedBy === 'string' ? raw.vetoedBy : undefined,
      vetoedAt: typeof raw.vetoedAt === 'string' ? raw.vetoedAt : undefined,
    });
  });

  const directives: TribeDirectiveBoardItem[] = TRIBE_DIRECTIVE_KEYS.map((directive) => {
    const meta = TRIBE_DIRECTIVE_META[directive];
    const effectiveValue = directive === 'isAiEnabled'
      ? ensureDirectiveValue(tribe.isAiEnabled, true)
      : ensureDirectiveValue(tribe.isHidden, false);
    const proposalDoc = directiveDocs.get(directive);

    if (!proposalDoc) {
      return {
        directive,
        label: meta.label,
        description: meta.description,
        effectiveValue,
      };
    }

    const voteLog = proposalDoc.voteLog || {};
    const voterIds = proposalDoc.voterIds;
    const computedRequiredVotes = proposalDoc.requiredVotes ?? requiredVotes;
    const remainingVotes = Math.max(computedRequiredVotes - voterIds.length, 0);

    const votes: TribeDirectiveVote[] = voterIds.map((voterId) => {
      const voter = usersMap.get(voterId);
      return {
        userId: voterId,
        votedAt: voteLog[voterId] || proposalDoc.updatedAt,
        name: voter?.name || voter?.username || 'Tribe Member',
        username: voter?.username,
        photoURL: voter?.photoURL,
      };
    }).sort((a, b) => new Date(a.votedAt).getTime() - new Date(b.votedAt).getTime());

    const proposer = usersMap.get(proposalDoc.proposerId);

    return {
      directive,
      label: meta.label,
      description: meta.description,
      effectiveValue,
      proposal: {
        directive,
        proposedValue: proposalDoc.proposedValue,
        proposerId: proposalDoc.proposerId,
        proposerName: proposer?.name || proposer?.username || 'Tribe Member',
        voterIds,
        requiredVotes: computedRequiredVotes,
        remainingVotes,
        status: proposalDoc.status,
        createdAt: proposalDoc.createdAt,
        updatedAt: proposalDoc.updatedAt,
        appliedAt: proposalDoc.appliedAt,
        vetoedBy: proposalDoc.vetoedBy,
        vetoedAt: proposalDoc.vetoedAt,
        votes,
      },
    };
  });

  return {
    tribeId: tribe.id,
    creator,
    coCreators,
    coCreatorIds,
    requiredVotes,
    directives,
  };
}

export async function addTribeCoCreator(
  tribeId: string,
  creatorId: string,
  coCreatorUserId: string
): Promise<TribeControlBoardData> {
  const db = await getAdminFirestore();
  if (!tribeId || !creatorId || !coCreatorUserId) {
    throw new Error('Tribe ID, creator ID, and co-creator user ID are required.');
  }
  if (creatorId === coCreatorUserId) {
    throw new Error('The creator is already the owner and cannot be added as a co-creator.');
  }

  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  await db.runTransaction(async (transaction) => {
    const tribeSnap = await transaction.get(tribeRef);
    if (!tribeSnap.exists) throw new Error('Tribe not found.');

    const data = tribeSnap.data()!;
    if (data.creatorId !== creatorId) throw new Error('Only the creator can add co-creators.');
    if (Array.isArray(data.bannedIds) && data.bannedIds.includes(coCreatorUserId)) {
      throw new Error('Banned users cannot be promoted to co-creator.');
    }

    const memberRef = tribeRef.collection(SUBCOLLECTIONS.MEMBERS).doc(coCreatorUserId);
    const memberSnap = await transaction.get(memberRef);
    if (!memberSnap.exists) {
      throw new Error('User must join the tribe before being promoted to co-creator.');
    }

    transaction.update(tribeRef, {
      coCreatorIds: FieldValue.arrayUnion(coCreatorUserId),
      memberIds: FieldValue.arrayUnion(coCreatorUserId),
    });

    transaction.set(memberRef, {
      userId: coCreatorUserId,
      role: 'MODERATOR',
      promotedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });

  return getTribeControlBoard(tribeId);
}

export async function voteOnTribeDirective(
  tribeId: string,
  actorId: string,
  directive: TribeDirectiveKey,
  proposedValue: boolean
): Promise<TribeControlBoardData> {
  const db = await getAdminFirestore();
  if (!tribeId || !actorId) throw new Error('Tribe ID and actor ID are required.');
  if (!TRIBE_DIRECTIVE_KEYS.includes(directive)) throw new Error('Unsupported directive.');

  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const directiveRef = tribeRef.collection(SUBCOLLECTIONS.DIRECTIVES).doc(directive);

  await db.runTransaction(async (transaction) => {
    const tribeSnap = await transaction.get(tribeRef);
    if (!tribeSnap.exists) throw new Error('Tribe not found.');

    const tribeData = tribeSnap.data()!;
    const creatorId = tribeData.creatorId as string;
    const coCreatorIds = normalizeCoCreatorIds(tribeData.coCreatorIds, creatorId);
    const isCreator = actorId === creatorId;
    const isCoCreator = coCreatorIds.includes(actorId);

    if (!isCreator && !isCoCreator) {
      throw new Error('Only the creator and co-creators can open directives.');
    }

    const requiredVotes = calculateRequiredVotes(coCreatorIds);
    const now = new Date().toISOString();

    if (requiredVotes === 0) {
      if (!isCreator) {
        throw new Error('Only the creator can apply directives when no co-creators are set.');
      }

      const appliedDoc: TribeDirectiveDoc = {
        directive,
        proposedValue,
        proposerId: actorId,
        voterIds: [],
        voteLog: {},
        status: 'applied',
        createdAt: now,
        updatedAt: now,
        requiredVotes: 0,
        remainingVotes: 0,
        appliedAt: now,
      };

      transaction.update(tribeRef, { [directive]: proposedValue });
      transaction.set(directiveRef, sanitizeForFirestore(appliedDoc));
      return;
    }

    const directiveSnap = await transaction.get(directiveRef);
    const existing = directiveSnap.exists ? directiveSnap.data() as Partial<TribeDirectiveDoc> : null;

    let proposal: TribeDirectiveDoc;
    if (
      existing &&
      existing.status === 'pending' &&
      typeof existing.proposedValue === 'boolean' &&
      existing.proposedValue === proposedValue
    ) {
      proposal = {
        directive,
        proposedValue,
        proposerId: typeof existing.proposerId === 'string' ? existing.proposerId : actorId,
        voterIds: Array.isArray(existing.voterIds)
          ? existing.voterIds.filter((id): id is string => typeof id === 'string' && coCreatorIds.includes(id))
          : [],
        voteLog: existing.voteLog && typeof existing.voteLog === 'object' ? existing.voteLog : {},
        status: 'pending',
        createdAt: typeof existing.createdAt === 'string' ? existing.createdAt : now,
        updatedAt: now,
        requiredVotes,
        remainingVotes: requiredVotes,
      };
    } else {
      proposal = {
        directive,
        proposedValue,
        proposerId: actorId,
        voterIds: [],
        voteLog: {},
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        requiredVotes,
        remainingVotes: requiredVotes,
      };
    }

    const voterIds = [...proposal.voterIds];
    const voteLog = { ...(proposal.voteLog || {}) };
    if (isCoCreator) {
      if (voterIds.includes(actorId)) {
        throw new Error('You already voted on this directive proposal.');
      }
      voterIds.push(actorId);
      voteLog[actorId] = now;
    }

    proposal.voterIds = voterIds;
    proposal.voteLog = voteLog;
    proposal.requiredVotes = requiredVotes;
    proposal.remainingVotes = Math.max(requiredVotes - voterIds.length, 0);
    proposal.updatedAt = now;

    if (proposal.remainingVotes === 0) {
      proposal.status = 'applied';
      proposal.appliedAt = now;
      transaction.update(tribeRef, { [directive]: proposedValue });
    }

    transaction.set(directiveRef, sanitizeForFirestore(proposal));
  });

  return getTribeControlBoard(tribeId);
}

export async function vetoTribeDirective(
  tribeId: string,
  creatorId: string,
  directive: TribeDirectiveKey
): Promise<TribeControlBoardData> {
  const db = await getAdminFirestore();
  if (!tribeId || !creatorId) throw new Error('Tribe ID and creator ID are required.');
  if (!TRIBE_DIRECTIVE_KEYS.includes(directive)) throw new Error('Unsupported directive.');

  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const directiveRef = tribeRef.collection(SUBCOLLECTIONS.DIRECTIVES).doc(directive);

  await db.runTransaction(async (transaction) => {
    const tribeSnap = await transaction.get(tribeRef);
    if (!tribeSnap.exists) throw new Error('Tribe not found.');

    const data = tribeSnap.data()!;
    if (data.creatorId !== creatorId) throw new Error('Only the creator can veto directives.');

    const directiveSnap = await transaction.get(directiveRef);
    if (!directiveSnap.exists) throw new Error('No proposal exists for this directive.');

    const existing = directiveSnap.data() as Partial<TribeDirectiveDoc>;
    if (existing.status !== 'pending') {
      throw new Error('Only pending directives can be vetoed.');
    }

    const now = new Date().toISOString();
    const updated: TribeDirectiveDoc = {
      directive,
      proposedValue: ensureDirectiveValue(existing.proposedValue, false),
      proposerId: typeof existing.proposerId === 'string' ? existing.proposerId : creatorId,
      voterIds: Array.isArray(existing.voterIds) ? existing.voterIds.filter((id): id is string => typeof id === 'string') : [],
      voteLog: existing.voteLog && typeof existing.voteLog === 'object' ? existing.voteLog : {},
      status: 'vetoed',
      createdAt: typeof existing.createdAt === 'string' ? existing.createdAt : now,
      updatedAt: now,
      requiredVotes: typeof existing.requiredVotes === 'number' ? existing.requiredVotes : 0,
      remainingVotes: typeof existing.requiredVotes === 'number'
        ? Math.max(existing.requiredVotes - (Array.isArray(existing.voterIds) ? existing.voterIds.length : 0), 0)
        : 0,
      vetoedBy: creatorId,
      vetoedAt: now,
      appliedAt: typeof existing.appliedAt === 'string' ? existing.appliedAt : undefined,
    };

    transaction.set(directiveRef, sanitizeForFirestore(updated));
  });

  return getTribeControlBoard(tribeId);
}

// =================================================================
// DELETE TRIBE
// =================================================================

/**
 * Delete a tribe. Only the creator can perform this action.
 */
export async function deleteTribe(tribeId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId) throw new Error('Tribe ID and User ID are required.');

  const docRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const docSnap = await docRef.get();
  
  if (!docSnap.exists) {
    throw new Error('Tribe not found.');
  }

  const data = docSnap.data()!;
  if (data.creatorId !== userId) {
    throw new Error('Only the creator can delete this tribe.');
  }

  // Find and delete the tribe chat thread if it exists
  const chatThreadsSnap = await db.collection(COLLECTIONS.CHAT_THREADS)
    .where('type', '==', 'TRIBE')
    .where('tribeId', '==', tribeId)
    .get();

  const batch = db.batch();

  for (const threadDoc of chatThreadsSnap.docs) {
    batch.delete(threadDoc.ref);
  }

  batch.delete(docRef);
  await batch.commit();
}

// =================================================================
// MODERATION & INVITES
// =================================================================

/**
 * Generate a new tribe invite link. Requires ADMIN or MODERATOR role.
 */
export async function generateTribeInvite(tribeId: string, userId: string, maxUses?: number): Promise<TribeInvite> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId) throw new Error('Tribe ID and User ID are required.');

  const memberRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(userId);
  const memberSnap = await memberRef.get();
  
  if (!memberSnap.exists) throw new Error('You are not a member of this tribe.');
  const role = memberSnap.data()?.role;
  if (role !== 'ADMIN' && role !== 'MODERATOR') {
    throw new Error('Only Admins and Moderators can generate invite links.');
  }

  // Generate a random 8-character code
  const { randomBytes } = await import('crypto');
  const code = randomBytes(4).toString('hex');
  const inviteData = sanitizeForFirestore({
    tribeId,
    code,
    creatorId: userId,
    createdAt: FieldValue.serverTimestamp(),
    uses: 0,
    maxUses: maxUses || null,
  });

  const inviteRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.INVITES).doc(code);
  await inviteRef.set(inviteData);

  return {
    id: inviteRef.id,
    tribeId,
    code,
    creatorId: userId,
    createdAt: new Date().toISOString(),
    uses: 0,
    maxUses,
  };
}

/**
 * Validate and get tribe invite details.
 */
export async function getTribeInvite(tribeId: string, code: string): Promise<TribeInvite | null> {
  const db = await getAdminFirestore();
  if (!tribeId || !code) return null;

  const inviteRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.INVITES).doc(code);
  const snap = await inviteRef.get();
  if (!snap.exists) return null;

  const d = snap.data()!;
  if (d.maxUses && d.uses >= d.maxUses) return null; // Expired

  return {
    id: snap.id,
    tribeId,
    code,
    creatorId: d.creatorId,
    createdAt: serializeTimestamp(d.createdAt) || new Date().toISOString(),
    expiresAt: serializeTimestamp(d.expiresAt) || undefined,
    uses: d.uses || 0,
    maxUses: d.maxUses || undefined,
  };
}

/**
 * Submit a request to join an anonymous tribe.
 */
export async function requestToJoinTribe(
  tribeId: string, 
  userId: string, 
  code: string,
  userLocation?: { lat: number; lng: number }
): Promise<JoinRequest> {
  const db = await getAdminFirestore();
  if (!tribeId || !userId || !code) throw new Error('Invalid request data.');

  // Validate the invite
  const invite = await getTribeInvite(tribeId, code);
  if (!invite) throw new Error('Invalid or expired invite code.');

  // Validate distance
  const tribeRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId);
  const tribeSnap = await tribeRef.get();
  if (!tribeSnap.exists) throw new Error('Tribe not found.');
  
  const tribeData = tribeSnap.data()!;
  if (tribeData.bannedIds?.includes(userId)) throw new Error('You are banned from this tribe.');

  if (tribeData.allowedRadius && tribeData.location) {
    if (!userLocation) throw new Error('This tribe requires your location to verify you are within its allowed radius.');
    const distanceMeters = getDistanceInMeters(
      userLocation.lat, userLocation.lng,
      tribeData.location.lat, tribeData.location.lng
    );
    const distanceMiles = distanceMeters / 1609.34;
    if (distanceMiles > tribeData.allowedRadius) {
      throw new Error(`You must be within ${tribeData.allowedRadius} miles of this tribe to join.`);
    }
  }

  // Create the request
  const requestRef = tribeRef.collection(SUBCOLLECTIONS.JOIN_REQUESTS).doc(userId);
  const requestData = sanitizeForFirestore({
    userId,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
    inviteCodeUsed: code,
  });
  await requestRef.set(requestData);

  return {
    id: requestRef.id,
    tribeId,
    userId,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

/**
 * Approve a join request.
 */
export async function approveJoinRequest(tribeId: string, adminId: string, requestUserId: string): Promise<void> {
  const db = await getAdminFirestore();
  const adminRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(adminId);
  const adminSnap = await adminRef.get();
  
  if (!adminSnap.exists || (adminSnap.data()?.role !== 'ADMIN' && adminSnap.data()?.role !== 'MODERATOR')) {
    throw new Error('Unauthorized.');
  }

  const requestRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.JOIN_REQUESTS).doc(requestUserId);
  const requestSnap = await requestRef.get();
  if (!requestSnap.exists || requestSnap.data()?.status !== 'pending') {
    throw new Error('Request not found or already processed.');
  }

  const inviteCodeUsed = requestSnap.data()?.inviteCodeUsed;

  const batch = db.batch();
  batch.update(requestRef, { status: 'approved' });
  
  // Create member
  const memberRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(requestUserId);
  batch.set(memberRef, {
    userId: requestUserId,
    role: 'MEMBER',
    isAnonymous: true, // Anonymous tribes default to anonymous membership
    joinedAt: FieldValue.serverTimestamp(),
  });

  batch.update(db.collection(COLLECTIONS.TRIBES).doc(tribeId), {
    memberCount: FieldValue.increment(1),
    memberIds: FieldValue.arrayUnion(requestUserId),
  });

  // Increment invite uses
  if (inviteCodeUsed) {
    const inviteRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.INVITES).doc(inviteCodeUsed);
    batch.update(inviteRef, { uses: FieldValue.increment(1) });
  }

  // Add to chat thread
  batch.set(db.collection(COLLECTIONS.CHAT_THREADS).doc(`tribe_${tribeId}`), {
    participantIds: FieldValue.arrayUnion(requestUserId),
  }, { merge: true });

  await batch.commit();
}

/**
 * Ban a user from the tribe.
 */
export async function banUserFromTribe(tribeId: string, adminId: string, userIdToBan: string): Promise<void> {
  const db = await getAdminFirestore();
  const adminRef = db.collection(COLLECTIONS.TRIBES).doc(tribeId).collection(SUBCOLLECTIONS.MEMBERS).doc(adminId);
  const adminSnap = await adminRef.get();
  
  if (!adminSnap.exists || (adminSnap.data()?.role !== 'ADMIN' && adminSnap.data()?.role !== 'MODERATOR')) {
    throw new Error('Unauthorized.');
  }

  // They cannot ban themselves or the creator
  const commSnap = await db.collection(COLLECTIONS.TRIBES).doc(tribeId).get();
  if (commSnap.data()?.creatorId === userIdToBan || adminId === userIdToBan) {
    throw new Error('Cannot ban this user.');
  }

  const batch = db.batch();

  // Add to bannedIds
  batch.update(commSnap.ref, {
    bannedIds: FieldValue.arrayUnion(userIdToBan)
  });

  // Remove from members
  const memberRef = commSnap.ref.collection(SUBCOLLECTIONS.MEMBERS).doc(userIdToBan);
  const memberSnap = await memberRef.get();
  if (memberSnap.exists) {
    batch.delete(memberRef);
    batch.update(commSnap.ref, {
      memberCount: FieldValue.increment(-1),
      memberIds: FieldValue.arrayRemove(userIdToBan),
      coCreatorIds: FieldValue.arrayRemove(userIdToBan),
    });
    batch.update(db.collection(COLLECTIONS.CHAT_THREADS).doc(`tribe_${tribeId}`), {
      participantIds: FieldValue.arrayRemove(userIdToBan),
    });
  }

  await batch.commit();
}

/**
 * Report tribe content.
 */
export async function reportContent(
  tribeId: string, 
  reporterId: string, 
  targetId: string, 
  targetType: 'post' | 'comment', 
  reason: string
): Promise<ModerationReport> {
  const db = await getAdminFirestore();
  if (!tribeId || !reporterId || !targetId || !reason?.trim()) {
    throw new Error('Invalid report data.');
  }

  const reportData = sanitizeForFirestore({
    reporterId,
    targetId,
    targetType,
    reason: reason.trim(),
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });

  const reportRef = await db.collection(COLLECTIONS.TRIBES).doc(tribeId)
    .collection(SUBCOLLECTIONS.REPORTS).add(reportData);

  return {
    id: reportRef.id,
    tribeId,
    reporterId,
    targetId,
    targetType,
    reason: reason.trim(),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

