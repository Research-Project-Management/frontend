'use client';

import React, { Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useOnboardingPreferences } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import EditorSkeleton from '@/features/editor/shell/EditorSkeleton';

const StickyDock = dynamic(() => import('@/features/shell/components/StickyDock'), {
  ssr: false,
});

const subscribeNoop = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const mounted = React.useSyncExternalStore(subscribeNoop, getClientMounted, getServerMounted);
  const {
    data: settingsEnvelope,
    isLoading: isSettingsLoading,
    isSuccess: isSettingsSuccess,
    isOnboardingCompleted,
  } = useOnboardingPreferences(Boolean(mounted && user));

  useEffect(() => {
    if (mounted && !isLoading && !user) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const fullPath = pathname ? `${pathname}${search}` : '';
      const redirectUrl =
        fullPath && pathname !== '/' && !pathname.startsWith('/login')
          ? `/login?redirect=${encodeURIComponent(fullPath)}`
          : '/login';
      router.replace(redirectUrl);
      return;
    }
    if (mounted && !isLoading && user) {
      try {
        sessionStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT);
      } catch (_err) {
        // Ignore sessionStorage cleanup errors in restricted browsing modes
      }
    }
    if (
      mounted &&
      !isLoading &&
      user &&
      !isSettingsLoading &&
      isSettingsSuccess &&
      settingsEnvelope &&
      !isOnboardingCompleted
    ) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const fullPath = pathname ? `${pathname}${search}` : '';
      const onboardingUrl =
        fullPath && pathname !== '/home' && !pathname.startsWith('/onboarding')
          ? `/onboarding?redirect=${encodeURIComponent(fullPath)}`
          : '/onboarding';
      router.replace(onboardingUrl);
    }
  }, [
    mounted,
    isLoading,
    user,
    isSettingsLoading,
    isSettingsSuccess,
    settingsEnvelope,
    isOnboardingCompleted,
    router,
    pathname,
  ]);

  // Before mount or while verifying session, render consistent skeleton matching SSR
  if (!mounted || isLoading || !user) {
    return <EditorSkeleton />;
  }

  return (
    <ErrorBoundary
      variant="full"
      featureName="Document Editor"
      description="An issue occurred while rendering the document editor."
    >
      <div className="h-dvh max-h-dvh w-full flex flex-row" suppressHydrationWarning>
        <div className="flex-1 min-w-0 h-full flex flex-col">
          <Suspense fallback={<EditorSkeleton />}>
            {children}
          </Suspense>
        </div>
        <ErrorBoundary fallback={null} featureName="Quick Tools Hub">
          <StickyDock mode="floating" hideAi />
        </ErrorBoundary>
      </div>
    </ErrorBoundary>
  );
}
