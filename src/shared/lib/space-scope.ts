import { STORAGE_KEYS } from '@/config/storage-keys';
import { getAuthToken } from '@/shared/lib/token-storage';
import { getTokenSubject } from '@/shared/utils/auth-token.util';

export function isPersonalSpaceId(value?: string | null): boolean {
  const normalized = value?.trim().toLowerCase();
  return !normalized || normalized === 'user' || normalized === 'me' || normalized === 'personal';
}

export function isProjectSpaceId(value?: string | null): value is string {
  if (isPersonalSpaceId(value)) return false;

  // The canonical personal API scope is the authenticated user's UUID. Treat it
  // as personal here as well; otherwise attachment/file helpers can accidentally
  // classify personal data as project data when they receive a mapped item.
  const canonicalPersonalId = getCanonicalPersonalSpaceId();
  return !canonicalPersonalId || value?.trim() !== canonicalPersonalId;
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

let hydratedPersonalSpaceId: string | null = null;

export function setCanonicalPersonalSpaceId(userId: string | null | undefined): void {
  const trimmed = typeof userId === 'string' ? userId.trim() : '';
  hydratedPersonalSpaceId = trimmed || null;
}

/**
 * Resolves the canonical personal space ID (= authenticated userId)
 * without depending on feature-level stores.
 */
export function getCanonicalPersonalSpaceId(): string | null {
  if (hydratedPersonalSpaceId) return hydratedPersonalSpaceId;

  const tokenSub = getTokenSubject(getAuthToken());
  if (tokenSub) return tokenSub;

  const raw = readPersistedSpaceRaw();
  if (!raw) return null;

  const parsed = parsePersistedSpace(raw);
  const candidate = parsed?.state?.ownerUserId ?? parsed?.ownerUserId;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

export function getCanonicalActiveSpaceId(): string | null {
  const raw = readPersistedSpaceRaw();
  if (raw) {
    const parsed = parsePersistedSpace(raw) as {
      state?: { activeSpace?: { type?: unknown; spaceId?: unknown } };
    } | null;
    const activeSpace = parsed?.state?.activeSpace;
    if (
      activeSpace?.type === 'project' &&
      typeof activeSpace.spaceId === 'string' &&
      activeSpace.spaceId.trim() &&
      !isPersonalSpaceId(activeSpace.spaceId)
    ) {
      return activeSpace.spaceId.trim();
    }
  }
  return getCanonicalPersonalSpaceId();
}

/**
 * Resolves a spaceId to its canonical backend identifier:
 * - A supplied Space ID is returned as-is (trimmed).
 * - Personal scope is resolved from the authenticated user identity.
 */
export function resolveCanonicalSpaceId(spaceId?: string | null): string {
  if (spaceId?.trim() && !isPersonalSpaceId(spaceId)) {
    return spaceId.trim();
  }
  const personalSpaceId = getCanonicalPersonalSpaceId();
  if (!personalSpaceId) {
    // Keep unauthenticated SDK/unit-test calls deterministic. Authenticated
    // application requests always resolve the personal scope to the JWT user ID.
    return spaceId?.trim() || 'user';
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
