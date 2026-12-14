'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useAuth } from './use-auth';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { formatOAuthErrorMessage } from '../components/auth-primitives';
import { registerUser } from '../services/auth.service';
import { authKeys } from '../constants/auth.keys';
import { registerSchema, type RegisterSchema } from '../schemas/auth.schema';
import { getEffectiveBaseUrl } from '@/shared/lib/api';
import { STORAGE_KEYS } from '@/config/storage-keys';
import type { RegisterPayload } from '../types/auth.types';
import { getSafeRedirectUrl } from '@/shared/utils/auth-token.util';

/**
 * Dedicated Hook for RegisterPage.
 * Encapsulates form state, validation, registration mutation, and routing.
 */
export const useRegister = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const windowParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const redirectParam = searchParams?.get('redirect') ?? windowParams?.get('redirect') ?? null;
  const oauthError = formatOAuthErrorMessage(
    searchParams?.get('error') ?? windowParams?.get('error') ?? null,
  );

  const form = useForm<RegisterSchema>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const registerMutation = useMutation({
    mutationFn: (payload: RegisterPayload) => registerUser(payload),
    onSuccess: (data) => {
      useSpaceStore.getState().setPersonalSpace();
      const registeredUser = data?.user;
      if (registeredUser) {
        queryClient.setQueryData(authKeys.session(), registeredUser);
      }

      const rawRedirect = redirectParam ?? new URLSearchParams(window.location.search).get('redirect');
      const safeRedirect = rawRedirect
        ? getSafeRedirectUrl(rawRedirect, '/onboarding')
        : '/onboarding';
      router.replace(safeRedirect);
    },
  });

  // Redirect if already authenticated (skip when registration just succeeded so /onboarding is not overridden)
  useEffect(() => {
    if (!isAuthLoading && user && !registerMutation.isSuccess) {
      router.replace(getSafeRedirectUrl(redirectParam, '/home'));
    }
  }, [isAuthLoading, user, registerMutation.isSuccess, router, redirectParam]);

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    if (typeof window !== 'undefined') {
      const redirect = redirectParam ?? new URLSearchParams(window.location.search).get('redirect');
      if (redirect) {
        sessionStorage.setItem(STORAGE_KEYS.OAUTH_REDIRECT, redirect);
      }
    }
    window.location.href = `${getEffectiveBaseUrl()}/api/v1/auth/${provider}`;
  };

  const onSubmit = (data: RegisterSchema) => {
    registerMutation.mutate({
      name: data.name.trim(),
      email: data.email.trim(),
      password: data.password,
    });
  };

  return {
    form,
    user,
    isAuthLoading,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    oauthError,
    redirectParam,
    isPending: registerMutation.isPending,
    error: (registerMutation.error as { message?: string })?.message ?? oauthError,
    handleOAuthLogin,
    handleSubmit: form.handleSubmit(onSubmit),
  };
};
