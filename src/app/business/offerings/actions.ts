'use server';

import { authedAction } from '@/lib/authed-action';
import {
    castVote,
    getVoteCount,
    getUserVoteStatus,
    getOfferingsBySeller as getOfferingsFromDb,
    createOffering as createOfferingInDb,
    getBusinessProfileByBusinessId,
} from '@/services/server/firestore';
import type { Offering } from '@/lib/types';

export const submitVote = authedAction(
  async (userId: string, offeringId: string) => {
    if (!userId) throw new Error('User required to vote');
    await castVote(userId, offeringId);
  }
);

export async function getOfferingVotes(userId: string, offeringId: string) {
    const [count, hasVoted] = await Promise.all([
        getVoteCount(offeringId),
        userId ? getUserVoteStatus(userId, offeringId) : Promise.resolve(false)
    ]);
    return { count, hasVoted };
}

export async function getOfferingsBySeller(sellerId: string): Promise<Offering[]> {
    if (!sellerId) return [];
    return getOfferingsFromDb(sellerId);
}

export const createOfferingForBusiness = authedAction(
  async (
    userId: string,
    businessId: string,
    data: { title: string, description: string, price: number, imageUrl?: string }
  ) => {
    if (!userId) throw new Error('User required');
    if (!businessId) throw new Error('Business required');
    
    // Check if the selected business has a profile and valid location.
    const profile = await getBusinessProfileByBusinessId(businessId);
    if (!profile || !profile.latitude || !profile.longitude) {
        throw new Error('Business profile with a valid location is required to create offerings.');
    }
    if (profile.ownerId !== userId) {
        throw new Error('You can only create offerings for your own business.');
    }

    const offeringData: Omit<Offering, 'id' | 'geohash' | 'createdAt' | 'updatedAt'> = {
        sellerId: businessId,
        sellerType: 'business',
        title: data.title,
        description: data.description,
        price: data.price,
        imageUrl: data.imageUrl,
        location: {
            latitude: profile.latitude,
            longitude: profile.longitude,
        },
        tags: [],
        isActive: true,
    };

    return createOfferingInDb(offeringData);
  }
);

