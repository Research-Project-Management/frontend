import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthLayout from '@/app/(auth)/layout';
import RegisterPage from '@/features/auth/pages/register-page';
import LoginPage from '@/features/auth/pages/login-page';
import ResetPasswordPage from '@/features/auth/pages/reset-password-page';
import { getCachedUser, registerUser } from '@/features/auth/services/auth.service';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { proxy } from '@/proxy';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { getAuthToken, removeAuthToken, setAuthToken } from '@/shared/lib/token-storage';
import { contractPost } from '@/shared/lib/contract-api';

let mockSearchParams = new URLSearchParams();
let mockPathname = '/login';
let mockAuthState: {
  user: AuthUser | null;
  isLoading: boolean;
} = {
  user: null,
  isLoading: false,
};
let useRealSessionUser = false;

vi.mock('next/navigation', () => ({
  useRouter: () => globalThis.__globalNavigation.router,
  usePathname: () => mockPathname,
  useParams: () => globalThis.__globalNavigation.params,
  useSearchParams: () => mockSearchParams,
}));

vi.mock('@/shared/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/api')>();
  return {
    ...actual,
    apiPost: vi.fn(),
  };
});

vi.mock('@/shared/lib/contract-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/contract-api')>();
  return {
    ...actual,
    contractPost: vi.fn(),
  };
});

vi.mock('@/features/auth/hooks/use-auth', async () => {
  const rq = await import('@tanstack/react-query');
  const { authKeys } = await import('@/features/auth/constants/auth.keys');
  return {
    useAuth: () => {
      const qc = rq.useQueryClient();
      const cached = useRealSessionUser
        ? (qc.getQueryData<AuthUser>(authKeys.session()) ?? null)
        : mockAuthState.user;
      return {
        state: cached
          ? { status: 'authenticated' as const, user: cached, error: null }
          : { status: 'unauthenticated' as const, user: null, error: null },
        user: cached,
        isLoading: useRealSessionUser ? false : mockAuthState.isLoading,
        isAuthenticated: Boolean(cached),
        isError: false,
        error: null,
        logout: vi.fn(),
        logoutAsync: vi.fn(async () => {}),
        isLoggingOut: false,
        refetch: vi.fn(async () => null),
      };
    },
  };
});

function createFutureJwt(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({ sub: 'usr-1', exp: Math.floor(Date.now() / 1000) + 3600 }),
  );
  return `${header}.${payload}.sig`;
}

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}

describe('System Entry & Session Edge-Case Flows (E1–E5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    removeAuthToken();
    useSpaceStore.getState().setPersonalSpace();
    mockSearchParams = new URLSearchParams();
    mockPathname = '/login';
    mockAuthState = { user: null, isLoading: false };
    useRealSessionUser = false;
  });

  it('protects /work-items, /milestones, /onboarding in proxy.ts while allowing refresh_token pass-through (E3)', () => {
    for (const protectedPath of ['/work-items', '/milestones', '/onboarding', '/home']) {
      const req = new NextRequest(`http://localhost:3000${protectedPath}`);
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(
        `http://localhost:3000/login?redirect=${encodeURIComponent(protectedPath)}`,
      );
    }

    const withRefreshCookie = new NextRequest('http://localhost:3000/work-items', {
      headers: { cookie: 'refresh_token=valid-refresh-cookie' },
    });
    const refreshRes = proxy(withRefreshCookie);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.headers.get('location')).toBeNull();

    const validJwt = createFutureJwt();
    const loggedInAtLogin = new NextRequest(
      'http://localhost:3000/login?redirect=%2Fspaces%2Fp1%2Foverview',
      { headers: { cookie: `accessToken=${encodeURIComponent(validJwt)}` } },
    );
    const loginRedirectRes = proxy(loggedInAtLogin);
    expect(loginRedirectRes.status).toBe(307);
    expect(loginRedirectRes.headers.get('location')).toBe(
      'http://localhost:3000/spaces/p1/overview',
    );

    const forcedRelogin = new NextRequest('http://localhost:3000/login?force=true', {
      headers: { cookie: `accessToken=${encodeURIComponent(validJwt)}` },
    });
    expect(proxy(forcedRelogin).status).toBe(200);
  });

  it('prevents AuthLayout from hijacking post-registration navigation to /home and persists cached user (E1)', async () => {
    useRealSessionUser = true;
    mockPathname = '/register';
    const jwt = createFutureJwt();
    const contractPostMock = vi.mocked(contractPost);
    contractPostMock.mockResolvedValue({
      accessToken: jwt,
      user: { id: 'usr-new-1', name: 'New Scholar', email: 'new@flux.edu' },
    });

    const regRes = await registerUser({
      name: 'New Scholar',
      email: 'new@flux.edu',
      password: 'Password123!',
    });
    expect(regRes.user?.id).toBe('usr-new-1');
    expect(getCachedUser()?.email).toBe('new@flux.edu');

    vi.clearAllMocks();
    removeAuthToken();
    localStorage.clear();

    contractPostMock.mockResolvedValue({
      accessToken: jwt,
      user: { id: 'usr-new-2', name: 'Second Scholar', email: 'second@flux.edu' },
    });

    renderWithQuery(
      <AuthLayout>
        <RegisterPage />
      </AuthLayout>,
    );

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Second Scholar' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'second@flux.edu' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(globalThis.__globalNavigation.router.replace).toHaveBeenCalledWith('/onboarding');
    });
    expect(globalThis.__globalNavigation.router.replace).not.toHaveBeenCalledWith('/home');
  });

  it('does not falsely wipe session tokens when revisiting /login after AUTH_REDIRECT_ATTEMPT is cleared (E2)', async () => {
    const jwt = createFutureJwt();
    setAuthToken(jwt);
    mockAuthState = {
      user: { id: 'usr-1', name: 'Scholar', email: 'scholar@flux.edu' },
      isLoading: false,
    };

    const { unmount } = renderWithQuery(<LoginPage />);
    await waitFor(() => {
      expect(globalThis.__globalNavigation.router.replace).toHaveBeenCalledWith('/home');
    });
    expect(sessionStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT)).toBe('/home');
    unmount();

    // Entering authenticated shell clears AUTH_REDIRECT_ATTEMPT
    sessionStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT_ATTEMPT);
    vi.mocked(globalThis.__globalNavigation.router.replace).mockClear();

    // Navigating back to /login later in the same tab redirects without wiping accessToken
    renderWithQuery(<LoginPage />);
    await waitFor(() => {
      expect(globalThis.__globalNavigation.router.replace).toHaveBeenCalledWith('/home');
    });
    expect(getAuthToken()).toBe(jwt);
  });

  it('purges persisted space and AI session keys when tokens are cleared without writing legacy projectId key (E4, S3)', () => {
    useSpaceStore.getState().setProjectSpace({
      spaceId: 'proj-user-a',
      name: 'User A Lab',
    });
    expect(localStorage.getItem(STORAGE_KEYS.LEGACY_ACTIVE_PROJECT_ID)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_SPACE)).toContain('proj-user-a');
    localStorage.setItem(STORAGE_KEYS.AI_COMPANION, JSON.stringify({ state: { activeChatBySpace: { __personal__: 'chat-1' } } }));

    removeAuthToken();
    expect(localStorage.getItem(STORAGE_KEYS.LEGACY_ACTIVE_PROJECT_ID)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_SPACE)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.AI_COMPANION)).toBeNull();
  });

  it('preserves ?redirect= across ResetPasswordPage links and post-reset login redirect (E5)', async () => {
    vi.mocked(contractPost).mockResolvedValue({ message: 'Password updated' });
    mockSearchParams = new URLSearchParams('redirect=/invite/tok-99');

    const { rerender } = renderWithQuery(<ResetPasswordPage />);
    expect(screen.getByRole('link', { name: 'Request reset link' })).toHaveAttribute(
      'href',
      '/forgot-password?redirect=%2Finvite%2Ftok-99',
    );
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Finvite%2Ftok-99',
    );

    mockSearchParams = new URLSearchParams('token=reset-tok-1&redirect=/invite/tok-99');
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ResetPasswordPage />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'NewPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'NewPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Set new password' }));

    await waitFor(() => {
      expect(globalThis.__globalNavigation.router.push).toHaveBeenCalledWith(
        '/login?redirect=%2Finvite%2Ftok-99',
      );
    });
    expect(vi.mocked(contractPost)).toHaveBeenCalledWith('/api/v1/auth/reset-password', {
      token: 'reset-tok-1',
      newPassword: 'NewPass123!',
    });
  });
});
