'use server';

import { headers } from 'next/headers';

import { authedAction } from '@/lib/authed-action';
import { friendlyError } from '@/shared/utils/friendly-error';
import {
  getTribes,
  createTribe,
  joinTribe,
  leaveTribe,
  isTribeMember,
  toggleTribeAi,
  deleteTribe,
  generateTribeInvite,
  requestToJoinTribe,
  approveJoinRequest,
  banUserFromTribe,
  reportContent,
  getTribeControlBoard,
  addTribeCoCreator,
  voteOnTribeDirective,
  vetoTribeDirective,
} from '@/services/server/social';
import type {
  TribeData,
  TribeInvite,
  JoinRequest,
  ModerationReport,
  TribeControlBoardData,
  TribeDirectiveKey,
} from '@/services/server/social';

function assertActorMatch(authUserId: string, expectedUserId: string) {
  if (!expectedUserId || authUserId !== expectedUserId) {
    throw new Error('Unauthorized access attempt.');
  }
}

export const createTribeSponsorshipCheckoutAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string,
    amount: number
  ): Promise<{ url?: string; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      const { stripe } = await import('@/lib/stripe');
      const origin = (await headers()).get('origin') || process.env.NEXT_PUBLIC_URL || 'http://localhost:3000';

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Tribe Sponsorship Contribution',
                description: 'Help sponsor your tribe to be featured on the Spotlight Local platform.',
              },
              unit_amount: Math.round(amount * 100),
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        invoice_creation: { enabled: true },
        success_url: `${origin}/tribes?success=true&tribeId=${tribeId}`,
        cancel_url: `${origin}/tribes?canceled=true`,
        metadata: {
          tribeId,
          userId,
          type: 'tribe_sponsorship',
        },
      });

      if (!session.url) {
        return { error: 'Stripe did not return a checkout URL.' };
      }

      return { url: session.url };
    } catch (e: unknown) {
      console.error('Stripe session creation error:', e);
      return { error: friendlyError(e, 'Failed to create checkout session. Please try again.') };
    }
  }
);

export async function getTribesAction(): Promise<{ tribes?: TribeData[]; error?: string }> {
  try {
    const tribes = await getTribes();
    return JSON.parse(JSON.stringify({ tribes }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load tribes.') };
  }
}

export async function getUserTribesAction(userId: string): Promise<{ tribes?: TribeData[]; error?: string }> {
  try {
    const { getUserTribes } = await import('@/features/tribes/server/db');
    const tribes = await getUserTribes(userId);
    return JSON.parse(JSON.stringify({ tribes }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load your tribes.') };
  }
}

export async function getSponsoredTribesAction(): Promise<{ tribes?: TribeData[]; error?: string }> {
  try {
    const { getSponsoredTribes } = await import('@/features/tribes/server/db');
    const tribes = await getSponsoredTribes();
    return JSON.parse(JSON.stringify({ tribes }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load featured tribes.') };
  }
}

export const createTribeAction = authedAction(
  async (
    authUserId: string,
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
  ): Promise<{ tribe?: TribeData; error?: string }> => {
    try {
      assertActorMatch(authUserId, creatorId);
      const tribe = await createTribe(name, description, creatorId, isAiEnabled, isHidden, tags, rules, isAnonymous, allowedRadius, location);
      return JSON.parse(JSON.stringify({ tribe }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to create tribe. Please check your inputs.') };
    }
  }
);

export const joinTribeAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string,
    isAnonymous: boolean = false,
    userLocation?: { lat: number; lng: number }
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      await joinTribe(tribeId, userId, isAnonymous, userLocation);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to join tribe.') };
    }
  }
);

export const leaveTribeAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      await leaveTribe(tribeId, userId);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to leave tribe.') };
    }
  }
);

export const deleteTribeAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      await deleteTribe(tribeId, userId);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to delete tribe.') };
    }
  }
);

export const generateTribeInviteAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string,
    maxUses?: number
  ): Promise<{ invite?: TribeInvite; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      const invite = await generateTribeInvite(tribeId, userId, maxUses);
      return JSON.parse(JSON.stringify({ invite }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to generate invite link.') };
    }
  }
);

export const requestToJoinTribeAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string,
    code: string,
    userLocation?: { lat: number; lng: number }
  ): Promise<{ request?: JoinRequest; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      const request = await requestToJoinTribe(tribeId, userId, code, userLocation);
      return JSON.parse(JSON.stringify({ request }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to submit your join request.') };
    }
  }
);

export const approveJoinRequestAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    adminId: string,
    requestUserId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, adminId);
      await approveJoinRequest(tribeId, adminId, requestUserId);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to approve request.') };
    }
  }
);

export const banUserFromTribeAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    adminId: string,
    userIdToBan: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, adminId);
      await banUserFromTribe(tribeId, adminId, userIdToBan);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to ban user.') };
    }
  }
);

export const reportContentAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    reporterId: string,
    targetId: string,
    targetType: 'post' | 'comment',
    reason: string
  ): Promise<{ report?: ModerationReport; error?: string }> => {
    try {
      assertActorMatch(authUserId, reporterId);
      const report = await reportContent(tribeId, reporterId, targetId, targetType, reason);
      return JSON.parse(JSON.stringify({ report }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to submit report. Please try again.') };
    }
  }
);

export async function isTribeMemberAction(
  tribeId: string,
  userId: string
): Promise<{ isMember?: boolean; error?: string }> {
  try {
    const isMember = await isTribeMember(tribeId, userId);
    return { isMember };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to check membership status.') };
  }
}

export const toggleTribeAiAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    userId: string,
    enabled: boolean
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      await toggleTribeAi(tribeId, userId, enabled);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to toggle AI assistant.') };
    }
  }
);

export async function getTribeControlBoardAction(
  tribeId: string
): Promise<{ board?: TribeControlBoardData; error?: string }> {
  try {
    const board = await getTribeControlBoard(tribeId);
    return JSON.parse(JSON.stringify({ board }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load control board.') };
  }
}

export const addTribeCoCreatorAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    creatorId: string,
    coCreatorUserId: string
  ): Promise<{ board?: TribeControlBoardData; error?: string }> => {
    try {
      assertActorMatch(authUserId, creatorId);
      const board = await addTribeCoCreator(tribeId, creatorId, coCreatorUserId);
      return JSON.parse(JSON.stringify({ board }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to add co-creator.') };
    }
  }
);

export const voteOnTribeDirectiveAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    actorId: string,
    directive: TribeDirectiveKey,
    proposedValue: boolean
  ): Promise<{ board?: TribeControlBoardData; error?: string }> => {
    try {
      assertActorMatch(authUserId, actorId);
      const board = await voteOnTribeDirective(tribeId, actorId, directive, proposedValue);
      return JSON.parse(JSON.stringify({ board }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to submit your vote.') };
    }
  }
);

export const vetoTribeDirectiveAction = authedAction(
  async (
    authUserId: string,
    tribeId: string,
    creatorId: string,
    directive: TribeDirectiveKey
  ): Promise<{ board?: TribeControlBoardData; error?: string }> => {
    try {
      assertActorMatch(authUserId, creatorId);
      const board = await vetoTribeDirective(tribeId, creatorId, directive);
      return JSON.parse(JSON.stringify({ board }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to veto directive.') };
    }
  }
);
