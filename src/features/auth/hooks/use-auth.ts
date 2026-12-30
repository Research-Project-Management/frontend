'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { isApiError } from '@/shared/types/api.types';
import { hasAuthToken, getAuthToken, onSessionExpired } from '@/shared/lib/api';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { multiTabBus } from '@/shared/lib/multi-tab';
import { isTokenValid } from '@/shared/utils/auth-token.util';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { setCanonicalPersonalSpaceId } from '@/shared/lib/space-scope';
import { getCachedUser, getUser, logoutUser, setCachedUser } from '../services/auth.service';
import { authKeys } from '../constants/auth.keys';
import type { AuthState, AuthUser } from '../types/auth.types';
import { isAuth } from '../types/auth.types';

export interface UseAuthReturn {
  // ── Session State (Discriminated Union) ──────────────────────────
  readonly state: AuthState;
  readonly user: AuthUser | null;
  readonly isLoading: boolean;
  readonly isAuthenticated: boolean;
  readonly isError: boolean;
  readonly error: string | null;

  // ── Session Actions ───────────────────────────────────────────────
  readonly logout: () => void;
  readonly logoutAsync: () => Promise<void>;
  readonly isLoggingOut: boolean;
  readonly refetch: () => Promise<unknown>;
}

/**
 * Lightweight session hook that subscribes only to the active user session query.
 *
 * @example
 * ```tsx
 * const { state, user, isAuthenticated, logout } = useAuth();
 * if (state.status === 'loading') return <Spinner />;
 * ```
 */
function getCachedUserFallback(): AuthUser | undefined {
  if (typeof window === 'undefined') return undefined;
  if (!hasAuthToken() || !isTokenValid(getAuthToken())) return undefined;
  return getCachedUser() ?? undefined;
}

let hasClientMountedAuth = false;

export const useAuth = (): UseAuthReturn => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isHydrated, setIsHydrated] = useState(() => hasClientMountedAuth);

  useEffect(() => {
    hasClientMountedAuth = true;
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    const handleRemoteLogout = () => {
      useSpaceStore.getState().setPersonalSpace();
      setCachedUser(null);
      void memoryGovernor.reclaim('logout');
      queryClient.setQueryData(authKeys.session(), null);
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] !== authKeys.session()[0] ||
          query.queryKey[1] !== authKeys.session()[1],
      });
      if (typeof window !== 'undefined') {
        const publicPaths = [
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/auth/callback',
          '/privacy',
          '/terms',
          '/',
        ];
        const isPublicPath = publicPaths.some(
          (publicPath) =>
            window.location.pathname === publicPath ||
            window.location.pathname.startsWith(publicPath + '/'),
        );
        if (!isPublicPath) {
          router.replace('/login');
        }
      }
    };

    const unsubscribeSessionExpired = onSessionExpired(handleRemoteLogout);
    const unsubscribeBus = multiTabBus.subscribe((event) => {
      if (event.type === 'AUTH_LOGOUT') {
        handleRemoteLogout();
      } else if (event.type === 'AUTH_TOKEN_UPDATED') {
        void queryClient.invalidateQueries({ queryKey: authKeys.session() });
      }
    });

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'accessToken') {
        if (!e.newValue) {
          handleRemoteLogout();
        } else if (e.newValue !== e.oldValue) {
          void queryClient.invalidateQueries({ queryKey: authKeys.session() });
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageEvent);
    }

    return () => {
      unsubscribeSessionExpired();
      unsubscribeBus();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
      }
    };
  }, [queryClient, router]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: authKeys.session(),
    queryFn: getUser,
    placeholderData: () => (hasClientMountedAuth ? getCachedUserFallback() : undefined),
    staleTime: 5 * 60 * 1_000, // 5 minutes
    refetchOnWindowFocus: false,
    retry: (failureCount, err) => {
      // Do not retry explicit 400/401/403 authorization rejections
      if (
        isApiError(err) &&
        (err.statusCode === 400 || err.statusCode === 401 || err.statusCode === 403)
      ) {
        return false;
      }
      return failureCount < 3;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000),
  });

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      useSpaceStore.getState().setPersonalSpace();
      queryClient.clear();
      router.replace('/login');
    },
    onError: () => {
      useSpaceStore.getState().setPersonalSpace();
      queryClient.clear();
      router.replace('/login');
      toast.error('Something went wrong. Please try again.');
    },
  });

  const cachedFallback = isHydrated ? getCachedUserFallback() : undefined;

  let state: AuthState;
  if (isLoading && !cachedFallback) {
    state = { status: 'loading', user: null, error: null };
  } else if (data || cachedFallback) {
    state = { status: 'authenticated', user: (data ?? cachedFallback)!, error: null };
  } else if (hasAuthToken() && isTokenValid(getAuthToken())) {
    // Session query might have encountered transient network glitch while token still exists
    const fallbackUser = getCachedUser();

    if (fallbackUser) {
      state = {
        status: 'authenticated',
        user: fallbackUser,
        error: null,
      };
    } else {
      state = {
        status: 'unauthenticated',
        user: null,
        error: error instanceof Error ? error.message : null,
      };
    }
  } else {
    state = {
      status: 'unauthenticated',
      user: null,
      error: error instanceof Error ? error.message : null,
    };
  }

  const resolvedUserId = state.user?.id ?? null;
  useEffect(() => {
    setCanonicalPersonalSpaceId(resolvedUserId);
    if (resolvedUserId) {
      useSpaceStore.getState().syncOwnerUser(resolvedUserId);
    }
  }, [resolvedUserId]);

  return {
    state,
    user: state.user,
    isLoading: state.status === 'loading',
    isAuthenticated: isAuth(state),
    isError,
    error: state.error,

    logout: logoutMutation.mutate,
    logoutAsync: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
    refetch,
  };
};
