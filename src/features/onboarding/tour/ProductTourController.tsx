'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { useAuth } from '@/features/auth/hooks/use-auth';
import {
  USER_SETTINGS_QUERY_KEY,
  useOnboardingPreferences,
} from '../hooks/use-onboarding-preferences';
import {
  isProductTourCompletedLocal,
  isProductTourPending,
  useProductTour,
} from './use-product-tour';

/**
 * Automatically starts the Product Tour once for users right after they
 * finish or skip /onboarding (synced across devices via user settings + localStorage),
 * and listens for manual replay triggers from AccountDropdown or Command Palette.
 */
export function ProductTourController() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;
  const autoStartedForUserRef = useRef<string | null>(null);

  const {
    isLoading: isSettingsLoading,
    isTourPending,
    isTourCompleted,
  } = useOnboardingPreferences(Boolean(userId));

  const handleTourCompleted = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: USER_SETTINGS_QUERY_KEY });
  }, [queryClient]);

  const { startTour } = useProductTour(userId, {
    onCompleted: handleTourCompleted,
  });

  useEffect(() => {
    return onAppEvent(APP_EVENTS.START_PRODUCT_TOUR, () => {
      window.setTimeout(() => {
        startTour();
      }, 150);
    });
  }, [startTour]);

  useEffect(() => {
    if (!userId) return undefined;
    if (autoStartedForUserRef.current === userId) return undefined;
    if (isProductTourCompletedLocal(userId) || isTourCompleted) {
      return undefined;
    }

    const shouldAutoStart =
      isProductTourPending(userId) || (!isSettingsLoading && isTourPending);
    if (!shouldAutoStart) return undefined;

    const timer = window.setTimeout(() => {
      const started = startTour();
      if (started) {
        autoStartedForUserRef.current = userId;
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [userId, isSettingsLoading, isTourPending, isTourCompleted, startTour]);

  return null;
}
