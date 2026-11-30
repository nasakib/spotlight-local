
'use server';

import { getPublicPlanById, joinPublicPlan as joinPlanInDb } from '@/services/server/firestore';
import { addPlanView, getPlanViews } from '@/services/server/firestore/public-plans';
import { getDistanceInMeters } from '@/services/server/geohash';
import type { PublicPlan, PublicPlanParticipant, PlanView } from '@/lib/types';
import { z } from 'zod';
import { headers } from 'next/headers';

const PlanIdSchema = z.string().min(1, { message: "Plan ID is required." });

export async function getPlanDetails(planId: string): Promise<{ error?: string, plan?: PublicPlan | null }> {
    try {
        const validatedPlanId = PlanIdSchema.parse(planId);
        const plan = await getPublicPlanById(validatedPlanId);
        if (!plan) {
            return { error: 'The requested plan could not be found.' };
        }
        return { plan };
    } catch(e: unknown) {
        if (e instanceof z.ZodError) {
            return { error: e.errors.map(err => err.message).join(', ') };
        }
        console.error("Error in getPlanDetails action:", e);
        return { error: e instanceof Error ? e.message : "Failed to fetch plan details." };
    }
}

const JoinPlanSchema = z.object({
    planId: PlanIdSchema,
    participant: z.custom<PublicPlanParticipant>()
});

export async function joinPublicPlan(planId: string, participant: PublicPlanParticipant): Promise<{ error?: string, success?: boolean }> {
    try {
        const validated = JoinPlanSchema.parse({ planId, participant });
        await joinPlanInDb(validated.planId, participant);
        return { success: true };
    } catch(e: unknown) {
         if (e instanceof z.ZodError) {
            return { error: e.errors.map(err => err.message).join(', ') };
        }
        return { error: e instanceof Error ? e.message : "Failed to join plan." };
    }
}

const RecordViewSchema = z.object({
  planId: PlanIdSchema,
  isAnonymous: z.boolean(),
  viewerId: z.string().optional(),
  userName: z.string().optional(),
  userPhotoURL: z.string().nullable().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export async function recordPlanViewAction(data: z.infer<typeof RecordViewSchema>): Promise<{ success?: boolean; error?: string }> {
  try {
    const validated = RecordViewSchema.parse(data);
    let finalViewerId = validated.viewerId;
    let finalLat = validated.latitude;
    let finalLng = validated.longitude;

    if (validated.isAnonymous) {
      const headersList = await headers();
      const ip = headersList.get('x-forwarded-for') || 'unknown';
      finalViewerId = `anon_${ip.replace(/[^a-zA-Z0-9]/g, '_')}`;

      // If lat/lng wasn't provided by client, try to get it from IP
      if (!finalLat || !finalLng) {
        try {
          const geoRes = await fetch(`https://get.geojs.io/v1/ip/geo.json?ip=${ip}`);
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            if (geoData.latitude && geoData.longitude) {
              finalLat = parseFloat(geoData.latitude);
              finalLng = parseFloat(geoData.longitude);
            }
          }
        } catch (e) {
          console.error('Failed to fetch geojs data:', e);
        }
      }
    }

    if (!finalViewerId) {
       return { error: "Viewer ID is required." };
    }

    await addPlanView({
      planId: validated.planId,
      viewerId: finalViewerId,
      isAnonymous: validated.isAnonymous,
      userName: validated.userName,
      userPhotoURL: validated.userPhotoURL,
      latitude: finalLat,
      longitude: finalLng,
    });
    return { success: true };
  } catch (e: unknown) {
    console.error("Error in recordPlanViewAction:", e);
    return { error: "Failed to record view." };
  }
}

export async function getPlanAnalyticsAction(planId: string, proposerLat?: number, proposerLng?: number): Promise<{ views?: PlanView[]; error?: string }> {
  try {
    const validatedPlanId = PlanIdSchema.parse(planId);
    let views = await getPlanViews(validatedPlanId);

    // Calculate approximate distance for anonymous users
    if (proposerLat !== undefined && proposerLng !== undefined) {
      views = views.map(view => {
        if (view.isAnonymous && view.latitude && view.longitude) {
          const distanceMeters = getDistanceInMeters(proposerLat, proposerLng, view.latitude, view.longitude);
          // Convert to miles
          view.approxDistanceMiles = Math.round((distanceMeters / 1609.34) * 10) / 10;
        }
        return view;
      });
    }

    return { views };
  } catch (e: unknown) {
    console.error("Error in getPlanAnalyticsAction:", e);
    return { error: "Failed to fetch plan analytics." };
  }
}
