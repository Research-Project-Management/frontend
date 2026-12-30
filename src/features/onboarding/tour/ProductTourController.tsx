'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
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

const MAX_AUTO_START_ATTEMPTS = 6;
const AUTO_START_RETRY_MS = 800;

function isTourAutoStartBlockedRoute(pathname: string | null): boolean {
  if (!pathname) return true;
  if (
    pathname.startsWith('/onboarding') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register')
  ) {
    return true;
  }
  // Editor routes (/writing/:id or /projects/:id/writing/:docId) hide the main shell sidebar.
  if (/^\/writing\/[^/]+/.test(pathname) || /^\/projects\/[^/]+\/writing\/[^/]+/.test(pathname)) {
    return true;
  }
  return false;
}

/**
 * Automatically starts the Product Tour once for users right after they
 * finish or skip /onboarding (synced across devices via user settings + localStorage),
 * and listens for manual replay triggers from AccountDropdown or Command Palette.
 */
export function ProductTourController() {
  const pathname = usePathname();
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
    if (isTourAutoStartBlockedRoute(pathname)) return undefined;
    if (autoStartedForUserRef.current === userId) return undefined;
    if (isProductTourCompletedLocal(userId) || isTourCompleted) {
      return undefined;
    }

    const shouldAutoStart =
      isProductTourPending(userId) || (!isSettingsLoading && isTourPending);
    if (!shouldAutoStart) return undefined;

    // The sidebar may not be mounted yet on first paint; retry a few times
    // instead of silently skipping the tour until the next page load.
    let attempts = 0;
    let timer: number | undefined;
    const tryStart = () => {
      if (startTour()) {
        autoStartedForUserRef.current = userId;
        return;
      }
      attempts += 1;
      if (attempts < MAX_AUTO_START_ATTEMPTS) {
        timer = window.setTimeout(tryStart, AUTO_START_RETRY_MS);
      }
    };
    timer = window.setTimeout(tryStart, 600);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [userId, pathname, isSettingsLoading, isTourPending, isTourCompleted, startTour]);

  return null;
}
