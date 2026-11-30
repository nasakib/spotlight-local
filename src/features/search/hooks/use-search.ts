'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  Establishment,
  AIResult,
  SearchAndSelectBestEstablishmentInput,
} from '@/lib/types';
import { findPlacesOnlyAction, selectBestFromListAction } from '@/features/search/server/actions';
import { useToast } from '@/shared/hooks/use-toast';
import { User } from 'firebase/auth';
import { updateUserPreferences } from '@/app/auth/server-actions';
import { getUserProfile } from '@/services/server/firestore';


interface SearchState {
  bestResult: AIResult | null;
  otherResults: Establishment[];
  isLoading: boolean;
  isAILoading: boolean;
  error: string | null;
  noResults: boolean;
  showSignInPrompt: boolean;
  showNewFeatureAlert: boolean;
}

export function useSearch(user: User | null) {
  const [state, setState] = useState<SearchState>({
    bestResult: null,
    otherResults: [],
    isLoading: false,
    isAILoading: false,
    error: null,
    noResults: false,
    showSignInPrompt: false,
    showNewFeatureAlert: false,
  });

  const { toast } = useToast();
  const checkedUidRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const checkAlertState = async () => {
      const uid = user?.uid;
      if (checkedUidRef.current === uid) return;
      checkedUidRef.current = uid;

      if (user) {
        const profile = await getUserProfile(user.uid);
        const prefs = (profile as { preferences?: { hasSeenNewFeatureAlert_202407?: boolean } })?.preferences;
        if (prefs && !prefs.hasSeenNewFeatureAlert_202407) {
          setState((s) => ({ ...s, showNewFeatureAlert: true }));
        }
      } else {
        const hasSeenAlert = localStorage.getItem('hasSeenNewFeatureAlert_202407');
        if (!hasSeenAlert) {
          setState((s) => ({ ...s, showNewFeatureAlert: true }));
        }
      }
    };
    checkAlertState();
  }, [user, user?.uid]);

  const handleSearch = useCallback(
    async (searchInput: SearchAndSelectBestEstablishmentInput) => {
      setState((s) => ({
        ...s,
        isLoading: true,
        isAILoading: false,
        error: null,
        noResults: false,
        bestResult: null,
        otherResults: [],
        showSignInPrompt: false,
      }));

      try {
        // Step 1: Fast search for places only
        const placesResponse = await findPlacesOnlyAction({ ...searchInput, userId: user?.uid });

        if (placesResponse.error) {
          throw new Error(placesResponse.error);
        }

        const establishments = placesResponse.establishments || [];
        
        if (establishments.length === 0) {
          setState((s) => ({ ...s, isLoading: false, noResults: true }));
          return;
        }

        // Show results immediately
        setState((s) => ({
          ...s,
          otherResults: establishments,
          isLoading: false,
          isAILoading: true, // Start AI loader for the best pick
        }));

        // Step 2: Background AI selection for the Best Pick
        const aiResponse = await selectBestFromListAction({
          establishments,
          preferences: searchInput.preferences,
          budget: searchInput.budget,
          userId: user?.uid,
        });

        if (aiResponse.bestResult) {
          setState((s) => ({
            ...s,
            bestResult: aiResponse.bestResult as AIResult,
            otherResults: aiResponse.otherResults || establishments.filter(e => e.placeId !== aiResponse.bestResult?.placeId),
            isAILoading: false,
            showSignInPrompt: !user,
          }));
        } else {
          setState((s) => ({ ...s, isAILoading: false }));
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'An unknown error occurred.';
        setState((s) => ({ ...s, error: message, isLoading: false, isAILoading: false }));
        toast({
          title: 'Unable to load results',
          description: message,
          variant: 'destructive',
        });
      }
    },
    [toast, user]
  );

  const handleCopyError = useCallback(() => {
    if (!state.error) return;
    navigator.clipboard.writeText(state.error).then(
      () => {
        toast({
          title: 'Error Copied!',
          description: 'The error message has been copied to your clipboard.',
        });
      },
      () => {
        toast({
          title: 'Copy Failed',
          description: 'Could not copy the error message.',
          variant: 'destructive',
        });
      }
    );
  }, [state.error, toast]);

  const dismissNewFeatureAlert = useCallback(async () => {
    setState((s) => ({ ...s, showNewFeatureAlert: false }));
    if (user) {
      const idToken = await user.getIdToken();
      await updateUserPreferences(idToken, user.uid, {
        hasSeenNewFeatureAlert_202407: true,
      });
    } else {
      localStorage.setItem('hasSeenNewFeatureAlert_202407', 'true');
    }
  }, [user]);


  return {
    state,
    handleSearch,
    handleCopyError,
    dismissNewFeatureAlert,
  };
}

