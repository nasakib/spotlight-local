'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useUser, useFirestore } from '@/shared/providers/firebase';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { isAdminUsername } from '@/lib/admin';
import { normalizeManagedBusinessIds } from '@/shared/business/profile';

/**
 * Represents the type of actor interacting with the Spotlight Local platform.
 * An actor can be either a regular user or a business entity.
 */
export type ActorType = 'USER' | 'BUSINESS';

/**
 * Represents an entity (User or Business) that can take actions within the platform.
 * Spotlight Local supports a dual-profile system where a single account can act as a user
 * or seamlessly switch to a business profile to manage offerings, ads, or posts.
 */
export interface Actor {
  /**
   * The unique identifier for the actor (e.g., Firebase Auth UID or Business ID).
   */
  id: string;
  /**
   * The type of the actor ('USER' or 'BUSINESS').
   */
  type: ActorType;
  /**
   * The display name of the actor (e.g., User's full name or Business's name).
   */
  name: string;
  /**
   * Optional URL to the actor's profile image or business logo.
   */
  image?: string;
  /**
   * Optional brief description of the actor. Typically used for business profiles.
   */
  description?: string;
  /**
   * The actor's financial or credit balance.
   * For users, this could be wallet balance. For businesses, it represents ad credits.
   */
  balance?: number;
}

/**
 * Defines the shape of the context provided by the ActorProvider.
 * This context manages the state of the currently active actor and the list of actors
 * available to the currently logged-in user.
 */
interface ActorContextType {
  /**
   * The actor currently selected and active in the session.
   * Actions taken in the app will be attributed to this actor.
   */
  activeActor: Actor | null;
  /**
   * The list of all actors the current user has access to.
   * Typically contains the user's personal actor and any business actors they own/manage.
   */
  availableActors: Actor[];
  /**
   * Function to switch the currently active actor.
   * @param actor - The actor to set as active.
   */
  setActiveActor: (actor: Actor) => void;
  /**
   * Indicates whether the actor context is currently loading data from the backend.
   */
  isLoading: boolean;
  /**
   * Indicates whether the current user has admin privileges.
   */
  isAdmin: boolean;
}

/**
 * React Context for managing the current actor state.
 * Should not be used directly; use the `useActor` or `useOptionalActor` hooks instead.
 */
export const ActorContext = createContext<ActorContextType | undefined>(undefined);

/**
 * Provides the ActorContext to the component tree.
 * Initializes the available actors by fetching user and business profiles from Firestore,
 * and manages switching between them. Restores the previously selected actor from local storage.
 *
 * @param props - Component props
 * @param props.children - The child components that will consume the context.
 */
export function ActorProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const [activeActor, setActiveActorState] = useState<Actor | null>(null);
  const [availableActors, setAvailableActors] = useState<Actor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (userLoading) return;

    if (!user || user.isAnonymous) {
      setActiveActorState(null);
      setAvailableActors([]);
      setIsAdmin(false);
      setIsLoading(false);
      return;
    }

    const savedActorId = localStorage.getItem('activeActorId');
    const savedActorType = localStorage.getItem('activeActorType') as ActorType | null;

    let latestUserData: Record<string, unknown> | null = null;
    let latestBusinessDataById: Record<string, Record<string, unknown>> = {};
    let hasResolvedUser = false;
    let hasResolvedBusiness = !firestore;
    let activeBusinessKey = '';
    let businessUnsubscribers: Array<() => void> = [];

    const cleanupBusinessSubscriptions = () => {
      businessUnsubscribers.forEach((unsubscribe) => {
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
      });
      businessUnsubscribers = [];
    };

    const subscribeToBusinesses = (businessIds: string[]) => {
      if (!firestore) {
        hasResolvedBusiness = true;
        latestBusinessDataById = {};
        syncActors();
        return;
      }

      const normalizedIds = Array.from(new Set(businessIds.filter(Boolean)));
      const key = normalizedIds.slice().sort().join('|');

      if (key === activeBusinessKey) {
        return;
      }

      activeBusinessKey = key;
      cleanupBusinessSubscriptions();
      latestBusinessDataById = {};

      if (normalizedIds.length === 0) {
        hasResolvedBusiness = true;
        syncActors();
        return;
      }

      hasResolvedBusiness = false;
      const initialized = new Set<string>();

      normalizedIds.forEach((businessId) => {
        const businessRef = doc(firestore, 'businesses', businessId);
        const unsubscribe = onSnapshot(
          businessRef,
          (snapshot) => {
            if (snapshot.exists()) {
              latestBusinessDataById[businessId] = snapshot.data() as Record<string, unknown>;
            } else {
              delete latestBusinessDataById[businessId];
            }

            if (!initialized.has(businessId)) {
              initialized.add(businessId);
              if (initialized.size === normalizedIds.length) {
                hasResolvedBusiness = true;
              }
            }

            syncActors();
          },
          () => {
            delete latestBusinessDataById[businessId];

            if (!initialized.has(businessId)) {
              initialized.add(businessId);
              if (initialized.size === normalizedIds.length) {
                hasResolvedBusiness = true;
              }
            }

            syncActors();
          }
        );

        businessUnsubscribers.push(unsubscribe);
      });
    };

    const syncActors = () => {
      const userWalletBalance = Number(latestUserData?.walletBalance || 0);
      const userLegacyAdCredits = Number(latestUserData?.adCredits || 0);

      const userActor: Actor = {
        id: user.uid,
        type: 'USER',
        name: (typeof latestUserData?.name === 'string' && latestUserData.name) || user.displayName || 'User',
        image: (typeof latestUserData?.photoURL === 'string' && latestUserData.photoURL) || user.photoURL || undefined,
        balance: userWalletBalance + userLegacyAdCredits,
      };

      const businessActors: Actor[] = Object.entries(latestBusinessDataById).map(([businessId, businessData]) => ({
        id: businessId,
        type: 'BUSINESS',
        name: (typeof businessData.name === 'string' && businessData.name) || 'My Business',
        image: (typeof businessData.logoURL === 'string' && businessData.logoURL) || undefined,
        description: (typeof businessData.description === 'string' && businessData.description) || undefined,
        balance: Number(businessData.adCredits || 0),
      }));

      const allActors: Actor[] = [userActor, ...businessActors];

      setAvailableActors(allActors);
      setActiveActorState((current) => {
        const preferredId = current?.id || savedActorId;
        const preferredType = current?.type || savedActorType;

        if (preferredId && preferredType) {
          const found = allActors.find((actor) => actor.id === preferredId && actor.type === preferredType);
          if (found) return found;
        }
        return allActors[0] || null;
      });

      if (hasResolvedUser && hasResolvedBusiness) {
        setIsLoading(false);
      }
    };

    setIsLoading(true);
    setIsAdmin(false);
    syncActors();

    if (!firestore) {
      hasResolvedUser = true;
      hasResolvedBusiness = true;
      syncActors();
      return;
    }

    const userRef = doc(firestore, 'users', user.uid);

    // Fallback owned-business discovery: even when `managedBusinessIds` has
    // not yet been written (write race after creating a brand-new business),
    // listen for any business doc whose `ownerId` matches this user and pulse
    // those IDs into `subscribeToBusinesses`. Errors fall back silently.
    let latestOwnedIdsFromQuery: string[] = [];
    let latestManagedIds: string[] = [];

    const refreshBusinessSubscriptions = () => {
      const merged = Array.from(
        new Set([...latestManagedIds, ...latestOwnedIdsFromQuery].filter(Boolean)),
      );
      subscribeToBusinesses(merged.length > 0 ? merged : [user.uid]);
    };

    const ownedQuery = query(
      collection(firestore, 'businesses'),
      where('ownerId', '==', user.uid),
    );
    const unsubscribeOwnedQuery = onSnapshot(
      ownedQuery,
      (snapshot) => {
        latestOwnedIdsFromQuery = snapshot.docs.map((docSnap) => docSnap.id);
        refreshBusinessSubscriptions();
        syncActors();
      },
      () => {
        // Non-fatal: if list is denied or unavailable, fall back to managed
        // ids only. Do NOT throw — the imperative dashboard loader and
        // managedBusinessIds path still work.
        latestOwnedIdsFromQuery = [];
        refreshBusinessSubscriptions();
      },
    );

    const unsubscribeUser = onSnapshot(
      userRef,
      (snapshot) => {
        hasResolvedUser = true;
        latestUserData = snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null;
        const username = typeof latestUserData?.username === 'string' ? latestUserData.username : '';
        setIsAdmin(isAdminUsername(username));
        latestManagedIds = normalizeManagedBusinessIds(latestUserData?.managedBusinessIds);
        refreshBusinessSubscriptions();
        syncActors();
      },
      () => {
        hasResolvedUser = true;
        latestUserData = null;
        setIsAdmin(false);
        latestManagedIds = [];
        refreshBusinessSubscriptions();
        syncActors();
      }
    );

    return () => {
      if (typeof unsubscribeUser === 'function') {
        unsubscribeUser();
      }
      if (typeof unsubscribeOwnedQuery === 'function') {
        unsubscribeOwnedQuery();
      }
      cleanupBusinessSubscriptions();
    };
  }, [user, userLoading, firestore]);
  const setActiveActor = (actor: Actor) => {
    setActiveActorState(actor);
    localStorage.setItem('activeActorId', actor.id);
    localStorage.setItem('activeActorType', actor.type);
  };

  return (
    <ActorContext.Provider value={{ activeActor, availableActors, setActiveActor, isLoading, isAdmin }}>
      {children}
    </ActorContext.Provider>
  );
}

/**
 * Custom hook to consume the ActorContext.
 * Use this hook to get the currently active actor, available actors, and functions to switch actors.
 *
 * @throws {Error} If called outside of an ActorProvider.
 * @returns {ActorContextType} The current actor context value.
 */
export function useActor() {
  const context = useContext(ActorContext);
  if (context === undefined) {
    throw new Error('useActor must be used within an ActorProvider');
  }
  return context;
}

/**
 * Custom hook to optionally consume the ActorContext.
 * Use this hook in components that can exist outside the ActorProvider tree,
 * or where actor context is not strictly required.
 *
 * @returns {ActorContextType | undefined} The current actor context value, or undefined if outside a provider.
 */
export function useOptionalActor() {
  return useContext(ActorContext);
}

