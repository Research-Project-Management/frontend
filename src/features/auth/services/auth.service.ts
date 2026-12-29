import { setAuthToken, removeAuthToken } from '@/shared/lib/token-storage';
import {
  contractGet,
  contractPostPath,
  contractPost,
  contractPut,
} from '@/shared/lib/contract-api';
import { multiTabBus } from "@/shared/lib/multi-tab";
import { isApiError } from "@/shared/types/api.types";
import { fixMojibake } from "@/shared/lib/utils";
import { STORAGE_KEYS } from "@/config/storage-keys";
import { memoryGovernor } from "@/shared/lib/memory-governor";
import type {
  AuthUser,
  AuthnResponse,
  AuthMessageResponse,
  LoginPayload,
  RegisterPayload,
  RegisterResponse,
  ChangePasswordPayload,
  ChangePasswordResponse,
} from '../types/auth.types';

function toAuthUser(raw: AuthnResponse['user'] | AuthUser): AuthUser {
  const name = raw.name ? fixMojibake(raw.name) : raw.name;
  return {
    id: raw.id,
    name,
    email: raw.email ?? '',
    avatar: raw.avatar,
    isVerified: raw.isVerified,
    ...('role' in raw && raw.role !== undefined ? { role: raw.role } : {}),
  };
}

/**
 * Authenticates user credentials, stores access token, and returns user profile.
 */
export const loginUser = async (payload: LoginPayload): Promise<AuthUser> => {
  const res = await contractPost('/api/v1/auth/login', payload);

  if (res.accessToken) {
    setAuthToken(res.accessToken);
    multiTabBus.publish({
      type: 'AUTH_TOKEN_UPDATED',
      accessToken: res.accessToken,
    });
  }

  const user = toAuthUser(res.user);
  setCachedUser(user);
  return user;
};

export function getCachedUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.CACHED_USER);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: AuthUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(STORAGE_KEYS.CACHED_USER, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.CACHED_USER);
    }
  } catch (_err) {
    // Ignore quota or security errors
  }
}

/**
 * Retrieves the current authenticated user's profile from the session endpoint.
 * Resilient against transient backend reboots and gateway 502/503 errors.
 */
export const getUser = async (): Promise<AuthUser | null> => {
  try {
    const data = await contractGet('/api/v1/users/me', {
      silent: true,
    });
    if (data?.user?.id) {
      const user = toAuthUser(data.user);
      setCachedUser(user);
      return user;
    }
    removeAuthToken();
    setCachedUser(null);
    return null;
  } catch (err: unknown) {
    // ONLY purge credentials if the server explicitly rejects authentication (401 / 403)
    const isExplicitAuthFailure =
      isApiError(err) && (err.statusCode === 401 || err.statusCode === 403);

    if (isExplicitAuthFailure) {
      removeAuthToken();
      setCachedUser(null);
      return null;
    }

    // Transient failure (backend rebooting, 502 Bad Gateway, network timeout):
    // Fall back to cached user profile to prevent disruptive logout loops!
    const cached = getCachedUser();
    if (cached) {
      return cached;
    }

    // If no cache exists, throw so caller / React Query knows it's a network error rather than unauthenticated
    throw err;
  }
};

/**
 * Registers a new user account with credentials and optionally auto-persists tokens.
 */
export const registerUser = async (
  payload: RegisterPayload,
): Promise<RegisterResponse> => {
  const res = await contractPost('/api/v1/auth/register', payload);

  if (res.accessToken) {
    setAuthToken(res.accessToken);
    multiTabBus.publish({
      type: 'AUTH_TOKEN_UPDATED',
      accessToken: res.accessToken,
    });
  }

  const user = toAuthUser(res.user);
  setCachedUser(user);
  return {
    user,
    ...(res.accessToken ? { accessToken: res.accessToken } : {}),
    ...(res.refreshToken ? { refreshToken: res.refreshToken } : {}),
  };
};

import { socketPool } from '@/shared/realtime/socket-pool';

/**
 * Revokes the server-side refresh token and clears all local credentials.
 */
export const logoutUser = async (): Promise<void> => {
  try {
    await contractPostPath('/api/v1/auth/logout', {}, {});
  } catch (_err) {
    // Graceful swallow of network/auth failures during client logout
  } finally {
    socketPool.disconnectAll();
    removeAuthToken();
    setCachedUser(null);
    void memoryGovernor.reclaim('logout');
    multiTabBus.publish({ type: 'AUTH_LOGOUT', reason: 'user_logout' });
  }
};

/**
 * Dispatches a password reset request email to the specified address.
 */
export const forgotPassword = async (email: string): Promise<void> => {
  await contractPost('/api/v1/auth/forgot-password', { email });
};

/**
 * Updates the user password after verifying current credentials.
 */
export const changePassword = async (
  payload: ChangePasswordPayload,
): Promise<ChangePasswordResponse> => {
  return contractPut('/api/v1/users/change-password', payload);
};

/**
 * Confirms password reset using cryptographic token from email.
 */
export const resetPassword = async (
  token: string,
  newPassword: string,
): Promise<AuthMessageResponse> => {
  return contractPost('/api/v1/auth/reset-password', {
    token,
    newPassword,
  });
};

