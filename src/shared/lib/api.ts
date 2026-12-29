/**
 * Centralized HTTP Client built on native Fetch API.
 * Features:
 * - Clean Architecture separation: Network transport decoupled from UI routing
 * - Automatic JSON serialization / deserialization
 * - Bearer Token synchronization and single-flight 401 refresh mutex
 * - Decoupled onSessionExpired event subscriber (avoids hard page reloads)
 * - Typed ApiError with field validation details and code classification
 * - Safe query string builder via URLSearchParams
 * - Auth-scoped in-flight request deduplication for concurrent GET calls
 * - Composite AbortSignal and request timeout management
 * - Safe envelope unwrapping without prototype corruption
 * - Structured telemetry via logger
 * - Safe fetch via Result<T, ApiError>
 */

import { API_BASE_URL, REALTIME_BASE_URL } from '@/config/env';
import { STORAGE_KEYS as APP_STORAGE_KEYS } from '@/config/storage-keys';
import { ApiError, isApiError, type RequestOptions } from '@/shared/types/api.types';
import { tryCatch, type Result } from '@/shared/utils/error.util';
import { logger } from '@/shared/lib/logger';
import { isTokenValid } from '@/shared/utils/auth-token.util';
import { canonicalizeSpaceApiUrl } from '@/shared/lib/space-scope';
import { multiTabBus, withWebLock, uuidv7 } from '@/shared/lib/multi-tab';
import {
  tokenStorage,
  getAuthToken,
  setAuthToken,
  setTokens,
  removeAuthToken,
  hasAuthToken,
} from '@/shared/lib/token-storage';

export {
  tokenStorage,
  getAuthToken,
  setAuthToken,
  setTokens,
  removeAuthToken,
  hasAuthToken,
};

// ─── 1. Base URL Resolution (Secured against Production Storage Tampering) ───

export function getEffectiveBaseUrl(): string {
  // Allow local development override only in non-production environments
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
    let override: string | null = null;
    try {
      override = window.localStorage.getItem(APP_STORAGE_KEYS.API_BASE_URL_OVERRIDE);
    } catch (_err) {
      // Ignore security errors in restricted browser contexts
    }
    if (override && override.trim()) return override.trim().replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    if (
      !API_BASE_URL ||
      (window.location.protocol === 'https:' && /^http:\/\//i.test(API_BASE_URL)) ||
      /\.sslip\.io(\b|:|\/|$)/i.test(API_BASE_URL)
    ) {
      return '';
    }
  }
  return API_BASE_URL;
}

export function getRealtimeBaseUrl(): string {
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
    let override: string | null = null;
    try {
      override = window.localStorage.getItem(APP_STORAGE_KEYS.REALTIME_BASE_URL_OVERRIDE);
    } catch (_err) {
      // Ignore security errors in restricted browser contexts
    }
    if (override && override.trim()) return override.trim().replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    if (
      !REALTIME_BASE_URL ||
      (window.location.protocol === 'https:' && /^http:\/\//i.test(REALTIME_BASE_URL)) ||
      /\.sslip\.io(\b|:|\/|$)/i.test(REALTIME_BASE_URL)
    ) {
      return '';
    }
  }
  return REALTIME_BASE_URL;
}

// ─── 2. Auth Session Management & Decoupled Event Emitter ─────────────────────

export type SessionExpiredCallback = () => void;
const sessionExpiredListeners = new Set<SessionExpiredCallback>();

/**
 * Register a listener for authentication session expiration (401 refresh failed).
 * Decouples HTTP client from UI router and avoids uncoordinated page reloads.
 */
export function onSessionExpired(callback: SessionExpiredCallback): () => void {
  sessionExpiredListeners.add(callback);
  return () => {
    sessionExpiredListeners.delete(callback);
  };
}

function handleSessionExpired(options?: { broadcast?: boolean }): void {
  removeAuthToken();

  if (options?.broadcast !== false) {
    multiTabBus.publish({ type: 'AUTH_LOGOUT', reason: 'session_expired' });
  }

  if (sessionExpiredListeners.size > 0) {
    sessionExpiredListeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        logger.error('Error executing onSessionExpired listener', err);
      }
    });
    return;
  }

  // Graceful fallback if no UI subscriber is attached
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
      window.location.href = '/login';
    }
  }
}

export const AUTH_REFRESH_LOCK_NAME = 'flux:auth:refresh';

interface RefreshTokenResult {
  readonly success: boolean;
  readonly accessToken: string | null;
  readonly isSessionInvalid: boolean;
}

let refreshPromise: Promise<RefreshTokenResult> | null = null;

async function silentRefresh(staleTokenAt401?: string | null): Promise<RefreshTokenResult> {
  // Cross-tab double-checked locking via W3C Web Locks API:
  // If Tab 1 and Tab 2 both hit 401 simultaneously, Tab 1 acquires 'flux:auth:refresh',
  // refreshes the token, writes the new token to localStorage, and releases the lock.
  // When Tab 2 acquires the lock, it checks localStorage first and reuses Tab 1's new token
  // without making a duplicate network call or creating redundant sibling sessions.
  const lockedResult = await withWebLock<RefreshTokenResult>(
    AUTH_REFRESH_LOCK_NAME,
    async () => {
      const currentStoredToken = getAuthToken();
      if (
        currentStoredToken &&
        currentStoredToken !== staleTokenAt401 &&
        isTokenValid(currentStoredToken, 5)
      ) {
        return {
          success: true,
          accessToken: currentStoredToken,
          isSessionInvalid: false,
        };
      }

      try {
        const refreshEndpointUrl = `${getEffectiveBaseUrl()}/api/v1/auth/refresh`;

        const refreshResponse = await fetch(refreshEndpointUrl, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });

        if (!refreshResponse.ok) {
          // Before declaring session invalid, check once more if another tab updated the token
          const latestTokenAfterFailure = getAuthToken();
          if (
            latestTokenAfterFailure &&
            latestTokenAfterFailure !== staleTokenAt401 &&
            isTokenValid(latestTokenAfterFailure, 5)
          ) {
            return {
              success: true,
              accessToken: latestTokenAfterFailure,
              isSessionInvalid: false,
            };
          }

          const hasValidAccessToken = isTokenValid(getAuthToken(), 5);
          const isSessionInvalid =
            refreshResponse.status === 401 ||
            refreshResponse.status === 403 ||
            (refreshResponse.status === 400 && !hasValidAccessToken);
          return {
            success: false,
            accessToken: null,
            isSessionInvalid,
          };
        }

        const refreshData = (await refreshResponse.json()) as {
          accessToken?: string;
          data?: {
            accessToken?: string;
          };
        };

        const newAccessToken = refreshData?.data?.accessToken ?? refreshData?.accessToken;
        if (newAccessToken) {
          setAuthToken(newAccessToken);
          multiTabBus.publish({
            type: 'AUTH_TOKEN_UPDATED',
            accessToken: newAccessToken,
          });
          return {
            success: true,
            accessToken: newAccessToken,
            isSessionInvalid: false,
          };
        }

        return {
          success: false,
          accessToken: null,
          isSessionInvalid: true,
        };
      } catch (caughtError: unknown) {
        logger.warn('Silent refresh failed with network error', { error: caughtError });
        return {
          success: false,
          accessToken: null,
          isSessionInvalid: false,
        };
      }
    },
    { timeoutMs: 15_000 },
  );

  return (
    lockedResult ?? {
      success: false,
      accessToken: null,
      isSessionInvalid: false,
    }
  );
}

export function tryRefresh(staleTokenAt401?: string | null): Promise<RefreshTokenResult> {
  if (!refreshPromise) {
    refreshPromise = silentRefresh(staleTokenAt401).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// ─── 3. In-Flight Request Deduplicator ────────────────────────────────────────

const inFlightRequests = new Map<string, Promise<unknown>>();

// ─── 4. Query String Builder ──────────────────────────────────────────────────

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const canonicalPath = canonicalizeSpaceApiUrl(path);
  const base = canonicalPath.startsWith('http')
    ? canonicalPath
    : `${getEffectiveBaseUrl()}${canonicalPath}`;
  if (!params) return base;

  const query = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null) {
      query.set(key, String(val));
    }
  }
  const qs = query.toString();
  return qs ? `${base}?${qs}` : base;
}

function coerceResponsePayload<T>(value: Blob | ArrayBuffer | string): T;
function coerceResponsePayload(value: Blob | ArrayBuffer | string): unknown {
  return value;
}

// ─── 5. Core Fetch Implementation ─────────────────────────────────────────────

export async function rawFetch(
  path: string,
  method: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<Response> {
  const {
    params,
    headers: extraHeaders,
    signal,
    timeout: customTimeout,
    idempotencyKey,
    skipAuth = false,
    ...rest
  } = options;

  // Heavy compilation, ingestion, upload, and export operations require sufficient time (120s)
  const isHeavyOperation =
    path.includes('/compile') ||
    path.includes('/export') ||
    path.includes('/synctex') ||
    path.includes('/import') ||
    path.includes('/ingestion') ||
    path.includes('/upload') ||
    path.includes('/files') ||
    path.includes('/word-count');
  const timeout = customTimeout ?? (isHeavyOperation ? 120000 : 15000);

  const url = buildUrl(path, params);
  const token = !skipAuth ? getAuthToken() : null;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(extraHeaders as Record<string, string>),
  };
  if (isFormData) {
    delete headers['Content-Type'];
    delete headers['content-type'];
  }
  const isRelative = !url.startsWith('http://') && !url.startsWith('https://');
  const isSameOrigin = typeof window !== 'undefined' && url.startsWith(window.location.origin);
  const effectiveBaseUrl = getEffectiveBaseUrl();
  const isApiOrigin = Boolean(effectiveBaseUrl) && url.startsWith(effectiveBaseUrl);
  const isTrustedApiTarget = isRelative || isSameOrigin || isApiOrigin;

  if (isTrustedApiTarget && !headers['x-request-id'] && !headers['X-Request-Id']) {
    headers['x-request-id'] = uuidv7();
  }
  if (token && isTrustedApiTarget) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  // Composite Timeout & Signal Controller
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let finalSignal: AbortSignal | undefined = (signal || undefined);

  if (timeout > 0) {
    const timeoutController = new AbortController();
    timeoutId = setTimeout(() => {
      try {
        timeoutController.abort(new DOMException(`Request timed out after ${timeout}ms`, 'TimeoutError'));
      } catch {
        timeoutController.abort();
      }
    }, timeout);

    if (signal) {
      const abortSignalAny = Reflect.get(AbortSignal, 'any');
      if (typeof abortSignalAny === 'function') {
        finalSignal = (abortSignalAny as (signals: AbortSignal[]) => AbortSignal).call(
          AbortSignal,
          [signal, timeoutController.signal],
        );
      } else {
        if (signal.aborted) {
          timeoutController.abort(signal.reason);
        } else {
          signal.addEventListener('abort', () => timeoutController.abort(signal.reason), { once: true });
        }
        finalSignal = timeoutController.signal;
      }
    } else {
      finalSignal = timeoutController.signal;
    }
  }

  try {
    return await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? (isFormData ? (body as BodyInit) : JSON.stringify(body)) : undefined,
      signal: finalSignal,
      ...rest,
    });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      (err.name === 'AbortError' || err.name === 'TimeoutError' || err.message?.includes('aborted') || err.message?.includes('timed out'))
    ) {
      if (timeoutId && (err.name === 'TimeoutError' || err.message?.includes('timed out'))) {
        throw new ApiError({
          message: `Request timed out after ${timeout}ms. Please ensure backend server is running.`,
          statusCode: 408,
          code: 'TIMEOUT',
        });
      }
    }
    if (err instanceof TypeError && err.message?.includes('Failed to fetch')) {
      throw new ApiError({
        message: 'Cannot connect to backend server. Please ensure backend is running.',
        statusCode: 503,
        code: 'NETWORK_ERROR',
      });
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function apiFetch<T>(
  path: string,
  method: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const normalizedMethod = method.toUpperCase();
  const isGet = normalizedMethod === 'GET';

  // Auth-scoped request deduplication key to prevent cross-identity cache leaks
  const token = !options.skipAuth ? getAuthToken() : null;
  const tokenScope = token ? token.slice(-8) : 'anon';
  const requestKey =
    isGet && !options.signal?.aborted
      ? `${tokenScope}:${normalizedMethod}:${buildUrl(path, options.params)}`
      : null;

  if (requestKey && inFlightRequests.has(requestKey)) {
    const sharedPromise = inFlightRequests.get(requestKey) as Promise<T>;
    return sharedPromise.catch((err: unknown) => {
      const isAborted =
        (err as Error)?.name === 'AbortError' ||
        (err as Error)?.message?.toLowerCase().includes('aborted');
      if (isAborted && !options.signal?.aborted) {
        return apiFetch<T>(path, method, body, options);
      }
      throw err;
    });
  }

  const executionPromise = (async () => {
    let response: Response;
    try {
      response = await rawFetch(path, normalizedMethod, body, options);
    } catch (err: unknown) {
      const isAborted =
        (err as Error)?.name === 'AbortError' ||
        (err as Error)?.message?.toLowerCase().includes('aborted') ||
        Boolean(options?.signal?.aborted);

      if (isAborted) {
        throw err;
      }
      const apiError = isApiError(err)
        ? err
        : new ApiError({
            message: err instanceof Error ? err.message : 'Network error: Failed to fetch',
            statusCode: 0,
            code: 'NETWORK_ERROR',
          });
      logger.error(`Network Error: [${normalizedMethod}] ${path}`, apiError);
      throw apiError;
    }

    // Auto-refresh on 401 for all protected endpoints
    const isUnauthenticatedAuthEndpoint =
      path.includes('/auth/refresh') ||
      path.includes('/auth/login') ||
      path.includes('/auth/register') ||
      path.includes('/auth/forgot-password') ||
      path.includes('/auth/oauth/exchange');

    if (!response) {
      return {} as T;
    }

    if (response.status === 401 && !options.skipAuth && !isUnauthenticatedAuthEndpoint) {
      const refreshResult = await tryRefresh(token);

      if (refreshResult.success && refreshResult.accessToken) {
        try {
          response = await rawFetch(path, normalizedMethod, body, options);
        } catch (caughtRetryError: unknown) {
          if ((caughtRetryError as Error)?.name === 'AbortError') {
            throw caughtRetryError;
          }
          const apiError = new ApiError({
            message:
              caughtRetryError instanceof Error
                ? caughtRetryError.message
                : 'Network error: Failed to fetch',
            statusCode: 0,
            code: 'NETWORK_ERROR',
          });
          logger.error(`Network Error on retry: [${normalizedMethod}] ${path}`, apiError);
          throw apiError;
        }
      } else if (refreshResult.isSessionInvalid) {
        handleSessionExpired();
      }
    }

    if (!response.ok) {
      let payload: {
        message?: string;
        errors?: Record<string, string[]> | unknown;
        details?: unknown;
        code?: string;
        error?: { message?: string; code?: string; details?: unknown };
      } = {};

      try {
        payload = (await response.json()) as typeof payload;
      } catch (_err) {
        // Non-JSON error body fallback
      }

      if (!payload || typeof payload !== 'object') {
        payload = {};
      }

      const errorMessage =
        payload?.error?.message ||
        payload?.message ||
        response.statusText ||
        'Request failed';
      const errorCode = payload?.error?.code || payload?.code;
      const errorDetails = payload?.error?.details || payload?.errors || payload?.details;
      const responseRequestId =
        response.headers.get('x-request-id') ||
        (payload as { requestId?: string })?.requestId ||
        undefined;

      const error = new ApiError({
        message: errorMessage,
        statusCode: response.status,
        errors: errorDetails,
        details: errorDetails,
        code: errorCode,
        requestId: responseRequestId,
      });

      if (options?.silent) {
        logger.debug(`API Request rejected (silent): [${normalizedMethod}] ${path}`, {
          statusCode: response.status,
          message: errorMessage,
          requestId: responseRequestId,
        });
      } else if (response.status === 404) {
        logger.warn(`Resource not found (404): [${normalizedMethod}] ${path}`, {
          statusCode: response.status,
          message: errorMessage,
          requestId: responseRequestId,
        });
      } else if (response.status === 401) {
        logger.warn(`Authentication required: [${normalizedMethod}] ${path}`, {
          statusCode: response.status,
          message: errorMessage,
          requestId: responseRequestId,
        });
      } else if (response.status === 403) {
        logger.warn(`Permission denied (403): [${normalizedMethod}] ${path}`, {
          statusCode: response.status,
          message: errorMessage,
          requestId: responseRequestId,
        });
      } else {
        logger.error(`API Error: [${normalizedMethod}] ${path}`, error, {
          statusCode: response.status,
          errors: errorDetails,
          requestId: responseRequestId,
        });
      }

      throw error;
    }

    if (response.status === 204) return undefined as T;

    if (options.responseType === 'blob') {
      return coerceResponsePayload<T>(await response.blob());
    }
    if (options.responseType === 'arrayBuffer') {
      return coerceResponsePayload<T>(await response.arrayBuffer());
    }
    if (options.responseType === 'text') {
      return coerceResponsePayload<T>(await response.text());
    }

    const json = await response.json();

    // If caller explicitly requested the raw backend envelope, return directly
    if (options.rawEnvelope) {
      return json as T;
    }

    // Transparently unpack backend ApiResponseEnvelope<T> if wrapped
    if (
      json !== null &&
      typeof json === 'object' &&
      'success' in json &&
      (json as Record<string, unknown>).success === true &&
      'data' in json
    ) {
      const data = (json as Record<string, unknown>).data;
      const pagination = (json as Record<string, unknown>).pagination;

      if (pagination && Array.isArray(data)) {
        // Assign standard enumerable metadata properties without breaking V8 optimization
        const pagObj = pagination as Record<string, unknown>;
        const totalCount =
          (pagObj.totalCount as number | undefined) ??
          (pagObj.total as number | undefined) ??
          data.length;
        try {
          Object.assign(data, { pagination, meta: pagination, total: totalCount });
        } catch (_err) {
          // Fallback if data is frozen
        }
      } else if (pagination && typeof data === 'object' && data !== null) {
        const dataObj = data as Record<string, unknown>;
        if (!('pagination' in dataObj)) {
          dataObj.pagination = pagination;
        }
        if (!('meta' in dataObj)) {
          dataObj.meta = pagination;
        }
      }
      return data as T;
    }

    return json as T;
  })();

  if (requestKey) {
    inFlightRequests.set(requestKey, executionPromise);
    executionPromise
      .catch(() => {})
      .finally(() => {
        inFlightRequests.delete(requestKey);
      });
  }

  return executionPromise;
}

// ─── 6. Method Helpers ────────────────────────────────────────────────────────

export const apiGet = <T>(path: string, options?: RequestOptions) =>
  apiFetch<T>(path, 'GET', undefined, options);

export const apiPost = <T>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<T>(path, 'POST', body, options);

export const apiPut = <T>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<T>(path, 'PUT', body, options);

export const apiPatch = <T>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<T>(path, 'PATCH', body, options);

export const apiDelete = <T>(path: string, options?: RequestOptions) =>
  apiFetch<T>(path, 'DELETE', undefined, options);

// ─── 7. Safe Fetch (Error as Value Result Pattern) ─────────────────────────────

export const safeApiFetch = <T>(
  path: string,
  method = 'GET',
  body?: unknown,
  options?: RequestOptions,
): Promise<Result<T, ApiError>> => {
  return tryCatch(
    apiFetch<T>(path, method, body, options),
    (err) =>
      isApiError(err)
        ? err
        : new ApiError({
            message: err instanceof Error ? err.message : 'Unknown Network Error',
            statusCode: 0,
            code: 'NETWORK_ERROR',
          }),
  );
};

export { ApiError, isApiError, rawFetch as apiRawFetch };
