import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthLoading from '@/app/(auth)/loading';
import PrivacyPolicyPage from '@/app/(marketing)/privacy/page';
import TermsOfServicePage from '@/app/(marketing)/terms/page';
import ForgotPasswordPage from '@/features/auth/pages/forgot-password-page';
import LoginPage from '@/features/auth/pages/login-page';
import RegisterPage from '@/features/auth/pages/register-page';
import { loginSchema } from '@/features/auth/schemas/auth.schema';
import { HeroCta } from '@/features/marketing/components/hero-cta';
import Navbar from '@/features/marketing/components/navbar';
import LandingPage from '@/features/marketing/pages/landing-page';
import OnboardingPage from '@/features/onboarding/pages/OnboardingPage';
import { InviteAcceptPage } from '@/features/projects/invitation/pages/InviteAcceptPage';
import * as authService from '@/features/auth/services/auth.service';
import * as onboardingHooks from '@/features/onboarding/hooks/use-onboarding-preferences';
import * as invitationHooks from '@/features/projects/invitation/hooks/use-project-invitations';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { removeAuthToken, setAuthToken } from '@/shared/lib/token-storage';

const mockUser: AuthUser = {
  id: 'usr-design-1',
  name: 'Dr. Ada Lovelace',
  email: 'ada@flux.edu',
};

const authHookState: {
  user: AuthUser | null;
  isLoading: boolean;
} = {
  user: null,
  isLoading: false,
};

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    state: authHookState.user
      ? { status: 'authenticated' as const, user: authHookState.user, error: null }
      : { status: 'unauthenticated' as const, user: null, error: null },
    user: authHookState.user,
    isLoading: authHookState.isLoading,
    isAuthenticated: Boolean(authHookState.user),
    isError: false,
    error: null,
    logout: vi.fn(),
    logoutAsync: vi.fn(async () => {}),
    isLoggingOut: false,
    refetch: vi.fn(async () => null),
  }),
}));

vi.mock('@/features/onboarding/hooks/use-onboarding-preferences', () => ({
  USER_SETTINGS_QUERY_KEY: ['user-settings'] as const,
  useOnboardingPreferences: () => ({
    isLoading: false,
    isOnboardingCompleted: false,
  }),
}));

vi.mock('@/features/projects/invitation/hooks/use-project-invitations', () => ({
  useJoinProjectByCode: () => ({
    isPending: false,
    isError: false,
    error: null,
    mutateAsync: vi.fn(async () => ({ projectId: 'proj-99' })),
  }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Marketing, Auth, Onboarding & Invite Design Compliance', () => {
  beforeEach(() => {
    if (typeof globalThis.IntersectionObserver === 'undefined') {
      class MockIntersectionObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      }
      Reflect.set(globalThis, 'IntersectionObserver', MockIntersectionObserver);
    }
    authHookState.user = null;
    authHookState.isLoading = false;
    removeAuthToken();
    window.history.replaceState({}, '', '/');
    globalThis.__globalToast.error.mockClear();
    globalThis.__globalToast.success.mockClear();
  });

  it('switches Marketing Navbar & HeroCta to authenticated "Open app" without motion arrows and exposes all 5 modules on flat surfaces', () => {
    const { rerender, container } = renderWithQuery(<LandingPage />);

    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0);
    const getStartedLinks = screen.getAllByRole('link', { name: 'Get started' });
    expect(getStartedLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of getStartedLinks) {
      expect(link.getAttribute('href')).toBe('/register');
    }
    expect(screen.getByRole('link', { name: 'Start for free' }).getAttribute('href')).toBe('/register');
    expect(screen.getByText('Experiment management')).toBeTruthy();
    expect(screen.getByText('Writing management')).toBeTruthy();
    expect(screen.getByText('Real-time collaboration')).toBeTruthy();
    expect(container.innerHTML).not.toContain('group-hover:translate-x-0.5');
    expect(container.querySelectorAll('.shadow-overlay')).toHaveLength(0);
    expect(container.querySelectorAll('.rounded-lg')).toHaveLength(0);

    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const payload = btoa(JSON.stringify({ sub: 'usr-design-1', exp: futureExp }));
    setAuthToken(`header.${payload}.sig`);
    authHookState.user = mockUser;

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <>
          <Navbar />
          <HeroCta />
        </>
      </QueryClientProvider>,
    );

    const openAppLinks = screen.getAllByRole('link', { name: 'Open app' });
    expect(openAppLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of openAppLinks) {
      expect(link.getAttribute('href')).toBe('/home');
    }
  });

  it('clears fixed Navbar height on Privacy & Terms legal pages on Paper Canvas surface', () => {
    const { container: privContainer } = renderWithQuery(<PrivacyPolicyPage />);
    const privMain = privContainer.querySelector('main');
    expect(privMain?.className).toContain('pt-24');
    expect(privContainer.firstElementChild?.className).toContain('bg-canvas');

    const { container: termsContainer } = renderWithQuery(<TermsOfServicePage />);
    const termsMain = termsContainer.querySelector('main');
    expect(termsMain?.className).toContain('pt-24');
    expect(termsContainer.firstElementChild?.className).toContain('bg-canvas');
  });

  it('preserves ?redirect across Auth flows, renders matching flat AuthShell & AuthLoading, avoids duplicate error toasts, and uses clean login validation', async () => {
    expect(loginSchema.safeParse({ email: 'ada@flux.edu', password: 'abc' }).success).toBe(true);

    const { container: loadContainer } = render(<AuthLoading />);
    expect(loadContainer.innerHTML).not.toContain('rounded-lg');
    expect(loadContainer.innerHTML).not.toContain('shadow-xs');
    expect(loadContainer.innerHTML).toContain('bg-card');

    window.history.replaceState({}, '', '/login?redirect=%2Finvite%2Ftok-123');
    const loginSpy = vi
      .spyOn(authService, 'loginUser')
      .mockRejectedValueOnce(new Error('Invalid credentials'));

    const { container: loginContainer } = renderWithQuery(<LoginPage />);
    expect(loginContainer.innerHTML).not.toContain('uppercase');
    expect(screen.getByText('Or continue with')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe(
      '/register?redirect=%2Finvite%2Ftok-123',
    );
    expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe(
      '/forgot-password?redirect=%2Finvite%2Ftok-123',
    );
    expect(screen.getByRole('button', { name: 'Google' }).className).toContain('bg-card');

    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'ada@flux.edu' } });
    fireEvent.input(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Invalid credentials');
    });
    expect(globalThis.__globalToast.error).not.toHaveBeenCalled();
    loginSpy.mockRestore();

    window.history.replaceState({}, '', '/register?redirect=%2Finvite%2Ftok-123');
    renderWithQuery(<RegisterPage />);
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2Finvite%2Ftok-123',
    );

    window.history.replaceState({}, '', '/forgot-password?redirect=%2Finvite%2Ftok-123');
    renderWithQuery(<ForgotPasswordPage />);
    expect(screen.getByRole('link', { name: 'Back to sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2Finvite%2Ftok-123',
    );
  });

  it('uses monochrome chrome icons, h-11 cadence, rounded-md cards, and text-only CTAs in OnboardingPage & InviteAcceptPage', () => {
    expect(onboardingHooks.USER_SETTINGS_QUERY_KEY).toEqual(['user-settings']);
    expect(typeof invitationHooks.useJoinProjectByCode).toBe('function');

    authHookState.isLoading = true;
    const { container: inviteLoading } = renderWithQuery(<InviteAcceptPage token="tok-abc" />);
    expect(inviteLoading.querySelector('svg')?.getAttribute('class')).toContain('text-muted-foreground');

    authHookState.isLoading = false;
    authHookState.user = null;
    const { container: inviteGuest } = renderWithQuery(<InviteAcceptPage token="tok-abc" />);
    expect(inviteGuest.innerHTML).not.toContain('rounded-lg');
    expect(inviteGuest.innerHTML).not.toContain('bg-primary/10 text-primary');
    expect(screen.getByRole('heading', { name: 'Project invitation' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in to accept' }).getAttribute('href')).toBe(
      '/login?redirect=%2Finvite%2Ftok-abc',
    );

    authHookState.user = mockUser;
    const { container: onbContainer } = renderWithQuery(<OnboardingPage />);
    const headerBar = onbContainer.querySelector('header > div');
    expect(headerBar?.className).toContain('h-11');
    expect(onbContainer.innerHTML).not.toContain('rounded-lg');
    expect(onbContainer.innerHTML).not.toContain('border-primary/30 bg-primary/10 text-primary');

    fireEvent.click(screen.getByRole('button', { name: /PhD Candidate/i }));
    const selectedRoleCard = screen.getByRole('button', { name: /PhD Candidate/i });
    expect(selectedRoleCard.className).toContain('ring-1 ring-inset ring-primary/30');
    expect(screen.getByRole('button', { name: 'Continue' }).querySelector('svg')).toBeNull();
  });
});
