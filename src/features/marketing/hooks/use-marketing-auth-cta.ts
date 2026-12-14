'use client';

import { useSyncExternalStore } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getAuthToken, hasAuthToken } from '@/shared/lib/token-storage';
import { isTokenValid } from '@/shared/utils/auth-token.util';

const emptySubscribe = () => () => {};
const getClientHasValidToken = () =>
  hasAuthToken() && isTokenValid(getAuthToken());

/**
 * Hydration-safe authentication status helper for marketing CTAs.
 * Always resolves `false` during SSR so statically exported marketing pages match client hydration.
 */
export function useMarketingAuthCta(): { isAuthenticated: boolean } {
  const { user } = useAuth();
  const hasValidToken = useSyncExternalStore(
    emptySubscribe,
    getClientHasValidToken,
    () => false,
  );
  return { isAuthenticated: Boolean(user || hasValidToken) };
}
