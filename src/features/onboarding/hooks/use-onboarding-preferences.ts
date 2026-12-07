'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchUserOnboardingSettings } from '../services/onboarding.service';
import type { OnboardingPreferences } from '../types/onboarding.types';

export const USER_SETTINGS_QUERY_KEY = ['user-settings'] as const;

export function useOnboardingPreferences(enabled = true) {
  const query = useQuery({
    queryKey: USER_SETTINGS_QUERY_KEY,
    queryFn: fetchUserOnboardingSettings,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const onboarding: OnboardingPreferences | undefined =
    query.data?.settings?.preferences?.onboarding;

  return {
    ...query,
    onboarding,
    isOnboardingCompleted: onboarding?.completed === true,
    isTourCompleted: onboarding?.tourCompleted === true,
    isTourPending:
      onboarding?.tourPending === true ||
      (onboarding?.completed === true && onboarding?.tourCompleted !== true),
  };
}
