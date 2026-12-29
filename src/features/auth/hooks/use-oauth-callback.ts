'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authKeys } from '../constants/auth.keys';
import { setCachedUser } from '../services/auth.service';
import type { AuthUser } from '../types/auth.types';
import { USER_SETTINGS_QUERY_KEY } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { contractGetPath, contractPostPath } from "@/shared/lib/contract-api";
import { setAuthToken } from "@/shared/lib/api";
import { getErrorMessage } from "@/shared/lib/utils";
import { getSafeRedirectUrl } from "@/shared/utils/auth-token.util";
import { STORAGE_KEYS } from "@/config/storage-keys";

interface OAuthExchangeResponse {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
}

const KNOWN_OAUTH_ERRORS: Record<string, string> = {
  // Codes emitted by backend auth-oauth.helper.ts
  oauth_error: 'Authentication failed. Please try again.',
  google_token_failed: 'Google sign-in failed. Please try again.',
  github_token_failed: 'GitHub sign-in failed. Please try again.',
  no_code: 'No authorization code was received. Please try again.',
  // Standard OAuth 2.0 provider error codes passed through by the backend
  access_denied: 'Sign-in was cancelled or access was denied.',
  server_error: 'The sign-in provider had an error. Please try again.',
  temporarily_unavailable:
    'The sign-in provider is temporarily unavailable. Please try again.',
};

/**
 * Dedicated Hook for OAuthCallbackPage.
 * Securely exchanges single-use authorization code for session tokens
 * via POST body to prevent credential leakage in URL query strings.
 */
export const useOAuthCallback = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    async function handleAuthCallback() {
      if (typeof window === 'undefined') return;

      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get('code');
      const error = urlParams.get('error');

      if (error) {
        sessionStorage.removeItem(STORAGE_KEYS.OAUTH_REDIRECT);
        if (error === 'invalid_csrf_state') {
          toast.error('Security alert: Invalid OAuth CSRF state. Please try logging in again.');
        } else {
          toast.error(
            KNOWN_OAUTH_ERRORS[error] ??
              'Authentication failed. Please try again.',
          );
        }
        router.replace('/login');
        return;
      }

      if (!code) {
        sessionStorage.removeItem(STORAGE_KEYS.OAUTH_REDIRECT);
        toast.error('No authorization code received. Direct token passing via URL is disallowed.');
        router.replace('/login');
        return;
      }

      try {
        // Exchange single-use code via POST body (HttpOnly refresh cookie is set automatically)
        const exchangeData = await contractPostPath('/api/v1/auth/oauth/exchange', {}, { code } as never) as OAuthExchangeResponse;

        setAuthToken(exchangeData.accessToken);
        const authUser = exchangeData.user;
        setCachedUser(authUser);

        // 2. Seed query cache
        queryClient.setQueryData(authKeys.session(), authUser);

        // 3. Clean URL without refreshing page (preserve Next.js App Router history state)
        if (window.history.replaceState) {
          window.history.replaceState(window.history.state, document.title, '/auth/callback');
        }

        // 4. Retrieve preserved redirect or route first-time users to /onboarding
        let targetUrl = '/home';
        let hasPreservedRedirect = false;
        if (typeof window !== 'undefined') {
          const preservedRedirect = sessionStorage.getItem(STORAGE_KEYS.OAUTH_REDIRECT);
          if (preservedRedirect) {
            sessionStorage.removeItem(STORAGE_KEYS.OAUTH_REDIRECT);
            targetUrl = getSafeRedirectUrl(preservedRedirect, '/home');
            hasPreservedRedirect = true;
          }
        }

        if (!hasPreservedRedirect) {
          let settingsRes:
            | { settings?: { preferences?: { onboarding?: { completed?: boolean } } } }
            | undefined;
          try {
            settingsRes = await contractGetPath('/api/v1/users/settings', {}) as {
              settings?: { preferences?: { onboarding?: { completed?: boolean } } };
            };
          } catch (_err) {
            // Non-blocking: fall back to /home if settings lookup fails
          }
          if (settingsRes) {
            queryClient.setQueryData(USER_SETTINGS_QUERY_KEY, settingsRes);
            if (settingsRes.settings?.preferences?.onboarding?.completed !== true) {
              targetUrl = '/onboarding';
            }
          }
        }

        router.replace(targetUrl);
      } catch (err: unknown) {
        sessionStorage.removeItem(STORAGE_KEYS.OAUTH_REDIRECT);
        toast.error(getErrorMessage(err));
        router.replace('/login');
      }
    }

    handleAuthCallback();
  }, [queryClient, router]);
};
