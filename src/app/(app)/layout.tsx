'use client';

import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import React, { Suspense, useEffect } from 'react';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { useOnboardingPreferences } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import { isProjectExperimentsPathname } from '@/shared/lib/experiments-routes';
import { STORAGE_KEYS } from '@/config/storage-keys';
import AppLoading from './loading';

import Topbar from '@/features/shell/components/Topbar';
import Sidebar from '@/features/shell/components/Sidebar';
import { GlobalOfflineBanner } from '@/features/shell/components/GlobalOfflineBanner';
import { useWebSpaceShell } from '@/features/shell/hooks/use-web-bff';
import ProjectLayout from '@/features/projects/shell/components/ProjectLayout';

import { useAiCompanionStore } from '@/features/ai/engine/shell';

const StickyDock = dynamic(() => import('@/features/shell/components/StickyDock'), {
  ssr: false,
  loading: () => null,
});

const GlobalCommandPalette = dynamic(
  () =>
    import('@/features/shell/components/GlobalCommandPalette').then(
      (m) => m.GlobalCommandPalette,
    ),
  { ssr: false, loading: () => null },
);

const ProductTourController = dynamic(
  () =>
    import('@/features/onboarding/tour/ProductTourController').then(
      (m) => m.ProductTourController,
    ),
  { ssr: false, loading: () => null },
);

const CompanionDrawer = dynamic(
  () =>
    import('@/features/ai/ui/companion/CompanionDrawer').then(
      (m) => m.CompanionDrawer,
    ),
  { ssr: false, loading: () => null },
);

const QuickCreateWorkItemHost = dynamic(
  () =>
    import('@/features/projects/project-id/work-items/components/modals/QuickCreateWorkItemHost').then(
      (m) => m.QuickCreateWorkItemHost,
    ),
  { ssr: false, loading: () => null },
);

const PROJECT_SHELL_PREFIXES = [
  '/home',
  '/spaces',
  '/drafts',
  '/stickies',
  '/your-work',
  '/work-items',
  '/milestones',
];

function usesProjectShell(pathname: string): boolean {
  if (
    /^\/spaces\/[^/]+\/writing(\/|$)/.test(pathname) ||
    isProjectExperimentsPathname(pathname) ||
    /^\/spaces\/[^/]+\/settings(\/|$)/.test(pathname)
  ) {
    return false;
  }
  return PROJECT_SHELL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function AiCompanionSlot() {
  const isOpen = useAiCompanionStore((s) => s.isOpen);
  if (!isOpen) return null;
  return <CompanionDrawer />;
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const {
    data: settingsEnvelope,
    isLoading: isSettingsLoading,
    isSuccess: isSettingsSuccess,
    isOnboardingCompleted,
  } = useOnboardingPreferences(Boolean(user));
  useWebSpaceShell(Boolean(user));
  const isPaperReader = pathname.includes('/library/papers/');
  const showProjectShell = usesProjectShell(pathname);

  useEffect(() => {
    if (!isLoading && !user) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const fullPath = pathname ? `${pathname}${search}` : '';
      const redirectUrl =
        fullPath && pathname !== '/' && !pathname.startsWith('/login')
          ? `/login?redirect=${encodeURIComponent(fullPath)}`
          : '/login';
      router.replace(redirectUrl);
      return;
    }
    if (!isLoading && user) {
      try {
        sessionStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT);
      } catch (_err) {
        // Ignore sessionStorage cleanup errors in restricted browsing modes
      }
    }
    if (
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
    isLoading,
    user,
    isSettingsLoading,
    isSettingsSuccess,
    settingsEnvelope,
    isOnboardingCompleted,
    router,
    pathname,
  ]);

  // If unauthenticated, prevent rendering app shell and redirect to login
  if (!isLoading && !user) {
    return null;
  }

  if (isPaperReader) {
    return (
      <div className='fixed inset-0 flex flex-row overflow-hidden bg-background' suppressHydrationWarning>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-foreground focus:border focus:border-border focus:shadow-md"
        >
          Skip to main content
        </a>
        <div
          id="main-content"
          tabIndex={-1}
          className='flex-1 min-w-0 h-full flex flex-col overflow-hidden relative focus:outline-hidden'
        >
          <ErrorBoundary fallback={null} featureName="Network Status">
            <GlobalOfflineBanner />
          </ErrorBoundary>
          <ErrorBoundary resetKeys={[pathname]} variant="full" featureName="Document Reader">
            <Suspense fallback={<AppLoading />}>
              {children}
            </Suspense>
          </ErrorBoundary>
        </div>
        <ErrorBoundary fallback={null} featureName="Quick Tools Hub">
          <StickyDock mode="floating" />
        </ErrorBoundary>
        <ErrorBoundary fallback={null} featureName="Command Palette">
          <GlobalCommandPalette />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className='fixed inset-0 flex flex-col bg-muted overflow-hidden' suppressHydrationWarning>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-foreground focus:border focus:border-border focus:shadow-md"
      >
        Skip to main content
      </a>
      <ErrorBoundary fallback={null} featureName="Toolbar">
        <Suspense fallback={null}>
          <Topbar />
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary fallback={null} featureName="Network Status">
        <GlobalOfflineBanner />
      </ErrorBoundary>
      <div className='flex w-full flex-1 min-h-0 flex-col md:flex-row relative'>
        <ErrorBoundary fallback={null} featureName="Sidebar">
          <Suspense fallback={null}>
            <Sidebar />
          </Suspense>
        </ErrorBoundary>
        <div
          id="main-content"
          tabIndex={-1}
          className='order-1 flex-1 min-w-0 rounded-md border border-border bg-background md:order-2 md:my-2 md:mr-2 flex flex-col relative min-h-0 overflow-hidden focus:outline-hidden'
        >
          {showProjectShell ? (
            <ProjectLayout>
              <ErrorBoundary resetKeys={[pathname]} variant="full" featureName="Page Content">
                <Suspense fallback={<AppLoading />}>
                  {children}
                </Suspense>
              </ErrorBoundary>
            </ProjectLayout>
          ) : (
            <ErrorBoundary resetKeys={[pathname]} variant="full" featureName="Page Content">
              <Suspense fallback={<AppLoading />}>
                {children}
              </Suspense>
            </ErrorBoundary>
          )}
        </div>
        {!pathname.startsWith('/ai') && (
          <ErrorBoundary fallback={null} featureName="AI Companion">
            <Suspense fallback={null}>
              <AiCompanionSlot />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
      <ErrorBoundary fallback={null} featureName="Quick Tools Hub">
        <StickyDock mode="floating" />
      </ErrorBoundary>
      <ErrorBoundary fallback={null} featureName="Command Palette">
        <GlobalCommandPalette />
      </ErrorBoundary>
      <ErrorBoundary fallback={null} featureName="Quick Create Work Item">
        <QuickCreateWorkItemHost />
      </ErrorBoundary>
      <ErrorBoundary fallback={null} featureName="Product Tour">
        <ProductTourController />
      </ErrorBoundary>
    </div>
  );
}
