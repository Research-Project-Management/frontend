'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useAuth } from './use-auth';
import { formatOAuthErrorMessage } from '../components/auth-primitives';
import { loginUser } from '../services/auth.service';
import { authKeys } from '../constants/auth.keys';
import { loginSchema, type LoginSchema } from '../schemas/auth.schema';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { getSafeRedirectUrl, isTokenValid } from '@/shared/utils/auth-token.util';
import { getAuthToken, getEffectiveBaseUrl, tokenStorage } from '@/shared/lib/api';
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
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [showPassword, setShowPassword] = useState(false);

  const windowParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const redirectParam = searchParams?.get('redirect') ?? windowParams?.get('redirect') ?? null;
  const oauthError = formatOAuthErrorMessage(
    searchParams?.get('error') ?? windowParams?.get('error') ?? null,
  );

  const form = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: async (authenticatedUser) => {
      // A session query started on the public login page can still be in flight
      // when login succeeds. Cancel it before publishing the new session so a
      // late 401 cannot overwrite the authenticated cache and redirect loop.
      await queryClient.cancelQueries({ queryKey: authKeys.session() });
      queryClient.setQueryData(authKeys.session(), authenticatedUser);

      const explicitRedirect = redirectParam;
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
  });

  useEffect(() => {
    if (loginMutation.isPending || loginMutation.isSuccess) return;
    if (!isAuthLoading) {
      const token = getAuthToken();
      const hasValidToken = isTokenValid(token);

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

        const targetUrl = getSafeRedirectUrl(params?.get('redirect') ?? redirectParam, '/home');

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
  }, [isAuthLoading, user, router, redirectParam, loginMutation.isPending, loginMutation.isSuccess]);

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    if (typeof window !== 'undefined') {
      const redirect = redirectParam ?? new URLSearchParams(window.location.search).get('redirect');
      if (redirect) {
        sessionStorage.setItem(STORAGE_KEYS.OAUTH_REDIRECT, redirect);
      }
    }
    window.location.href = `${getEffectiveBaseUrl()}/api/v1/auth/${provider}`;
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
    redirectParam,
    isPending: loginMutation.isPending,
    error: (loginMutation.error as { message?: string })?.message ?? oauthError,
    handleOAuthLogin,
    handleSubmit: form.handleSubmit(onSubmit),
  };
};
