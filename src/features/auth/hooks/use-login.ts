'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import { useAuth } from './use-auth';
import { loginUser } from '../services/auth.service';
import { authKeys } from '../constants/auth.keys';
import { loginSchema, type LoginSchema } from '../schemas/auth.schema';
import { env } from '@/config/env';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { getSafeRedirectUrl, isTokenValid } from '@/shared/utils/auth-token.util';
import { getAuthToken, tokenStorage } from '@/shared/lib/api';
import { getErrorMessage } from '@/shared/lib/utils';
import {
  fetchUserOnboardingSettings,
  type UserOnboardingSettingsEnvelope,
} from '@/features/onboarding/services/onboarding.service';
import { USER_SETTINGS_QUERY_KEY } from '@/features/onboarding/hooks/use-onboarding-preferences';

/**
 * Dedicated Hook for LoginPage.
 * Encapsulates form state, validation, OAuth params, mutation, and routing.
 */
export const useLogin = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  const form = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: async (authenticatedUser) => {
      queryClient.setQueryData(authKeys.session(), authenticatedUser);

      const params =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : null;
      const explicitRedirect = params?.get('redirect');
      let targetUrl = getSafeRedirectUrl(explicitRedirect, '/home');

      if (!explicitRedirect) {
        let settingsRes: UserOnboardingSettingsEnvelope | undefined;
        try {
          settingsRes = await fetchUserOnboardingSettings();
        } catch (_err) {
          // Non-blocking: fall back to /home when settings lookup fails
        }
        if (settingsRes) {
          queryClient.setQueryData(USER_SETTINGS_QUERY_KEY, settingsRes);
          if (settingsRes.settings?.preferences?.onboarding?.completed !== true) {
            targetUrl = '/onboarding';
          }
        }
      }

      router.push(targetUrl);
    },
    onError: (err: unknown) => {
      const message = getErrorMessage(err) || 'Login failed. Please try again.';
      toast.error(message, { id: 'auth-error' });
    },
  });

  // Check URL search params for OAuth error messages
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlErr = params.get('error');
      if (urlErr) {
        let errorMsg = `Authentication failed: ${urlErr}`;
        if (urlErr === 'google_token_failed') {
          errorMsg = 'Failed to authenticate with Google. Please try again.';
        } else if (urlErr === 'oauth_error') {
          errorMsg = 'OAuth authentication error occurred. Please try again.';
        }
        setOauthError(errorMsg);
        toast.error(errorMsg, { id: 'auth-error' });
      }
    }
  }, []);

  // Redirect if already authenticated
  useEffect(() => {
    let isMounted = true;
    if (!isAuthLoading) {
      const token = getAuthToken();
      const hasValidToken = isTokenValid(token);

      // If token is missing or expired, clean up stale state and stay on login page
      if (!hasValidToken) {
        if (token) {
          tokenStorage.clearTokens();
        }
        return;
      }

      if (user) {
        const params =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : null;
        if (params?.get('force') === 'true') {
          return;
        }

        const targetUrl = getSafeRedirectUrl(params?.get('redirect'), '/home');

        // Loop breaker: if we just came from targetUrl in this session, don't loop endlessly
        if (typeof window !== 'undefined') {
          const lastRedirect = sessionStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT);
          if (lastRedirect === targetUrl) {
            sessionStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT);
            tokenStorage.clearTokens();
            return;
          }
          sessionStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT, targetUrl);
        }

        router.replace(targetUrl);
      }
    }
    return () => {
      isMounted = false;
    };
  }, [isAuthLoading, user, router]);

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const redirect = params.get('redirect');
      if (redirect) {
        sessionStorage.setItem(STORAGE_KEYS.OAUTH_REDIRECT, redirect);
      }
    }
    window.location.href = `${env.NEXT_PUBLIC_API_URL}/auth/${provider}`;
  };

  const onSubmit = (data: LoginSchema) => {
    loginMutation.mutate({ email: data.email.trim(), password: data.password });
  };

  return {
    form,
    user,
    isAuthLoading,
    showPassword,
    setShowPassword,
    oauthError,
    isPending: loginMutation.isPending,
    error: (loginMutation.error as { message?: string })?.message ?? oauthError,
    handleOAuthLogin,
    handleSubmit: form.handleSubmit(onSubmit),
  };
};
