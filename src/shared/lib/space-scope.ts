import { STORAGE_KEYS } from '@/config/storage-keys';
import { getAuthToken } from '@/shared/lib/token-storage';
import { getTokenSubject } from '@/shared/utils/auth-token.util';

export function isPersonalSpaceId(value?: string | null): boolean {
  return !value?.trim();
}

export function isProjectSpaceId(value?: string | null): value is string {
  return !isPersonalSpaceId(value);
}

function readPersistedSpaceRaw(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEYS.ACTIVE_SPACE);
  } catch (_err) {
    // Ignore restricted browser storage access
    return null;
  }
}

function parsePersistedSpace(
  raw: string,
): { state?: { ownerUserId?: unknown }; ownerUserId?: unknown } | null {
  try {
    return JSON.parse(raw) as {
      state?: { ownerUserId?: unknown };
      ownerUserId?: unknown;
    } | null;
  } catch (_err) {
    // Ignore malformed persisted space JSON
    return null;
  }
}

/**
 * Resolves the canonical personal space ID (= authenticated userId)
 * without depending on feature-level stores.
 */
export function getCanonicalPersonalSpaceId(): string | null {
  const tokenSub = getTokenSubject(getAuthToken());
  if (tokenSub) return tokenSub;

  const raw = readPersistedSpaceRaw();
  if (!raw) return null;

  const parsed = parsePersistedSpace(raw);
  const candidate = parsed?.state?.ownerUserId ?? parsed?.ownerUserId;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

/**
 * Resolves a spaceId to its canonical backend identifier:
 * - A supplied Space ID is returned as-is (trimmed).
 * - Personal scope is resolved from the authenticated user identity.
 */
export function resolveCanonicalSpaceId(spaceId?: string | null): string {
  if (spaceId?.trim()) {
    return spaceId.trim();
  }
  const personalSpaceId = getCanonicalPersonalSpaceId();
  if (!personalSpaceId) {
    throw new Error('A canonical Space ID requires an authenticated user');
  }
  return personalSpaceId;
}

/**
 * Builds a canonical `/api/v1/spaces/:spaceId/...` API path.
 */
export function buildSpaceApiPath(
  spaceId: string | null | undefined,
  resourcePath: string,
): string {
  const canonicalSpaceId = resolveCanonicalSpaceId(spaceId);
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  return `/api/v1/spaces/${encodeURIComponent(canonicalSpaceId)}${cleanResource}`;
}
