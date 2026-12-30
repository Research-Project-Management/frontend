import { STORAGE_KEYS } from '@/config/storage-keys';
import { getAuthToken } from '@/shared/lib/token-storage';
import { getTokenSubject } from '@/shared/utils/auth-token.util';

export function isPersonalSpaceId(value?: string | null): boolean {
  const normalized = value?.trim().toLowerCase();
  const canonicalSpaceId = getCanonicalSpaceId()?.trim().toLowerCase();
  return (
    !normalized ||
    (Boolean(canonicalSpaceId) && normalized === canonicalSpaceId)
  );
}

export function isProjectSpaceId(value?: string | null): value is string {
  if (isPersonalSpaceId(value)) return false;

  // The canonical personal API scope is the authenticated user's UUID. Treat it
  // as personal here as well; otherwise attachment/file helpers can accidentally
  // classify personal data as project data when they receive a mapped item.
  const canonicalPersonalId = getCanonicalSpaceId();
  return (
    !canonicalPersonalId ||
    value?.trim().toLowerCase() !== canonicalPersonalId.trim().toLowerCase()
  );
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

let hydratedSpaceId: string | null = null;

export function setCanonicalSpaceId(spaceId: string | null | undefined): void {
  const trimmed = typeof spaceId === 'string' ? spaceId.trim() : '';
  hydratedSpaceId = trimmed || null;
}

/**
 * Resolves the canonical personal space ID (= authenticated userId)
 * without depending on feature-level stores.
 */
export function getCanonicalSpaceId(): string | null {
  if (hydratedSpaceId) return hydratedSpaceId;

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
  return getCanonicalSpaceId();
}

/**
 * Resolves a spaceId to the canonical transport identifier:
 * - Project Space IDs are returned as-is (trimmed).
 * - Personal scope uses the authenticated Space ID; `spaceType: 'personal'`
 *   carries the semantic distinction and is never encoded in the ID.
 */
export function resolveCanonicalSpaceId(spaceId?: string | null): string {
  const resolved = typeof spaceId === 'string' ? spaceId.trim() : '';
  const isPersonalAlias = resolved === '' || resolved.toLowerCase() === 'user' || resolved.toLowerCase() === 'personal';
  // Keep the explicit alias when identity hydration has not completed yet. An
  // empty path (`/spaces//`) is never a safe transport fallback; authenticated
  // requests will replace `personal` with the canonical userId once available.
  return (isPersonalAlias ? getCanonicalSpaceId() : resolved) || (isPersonalAlias ? 'personal' : '');
}

/**
 * Canonical cache scope. Query/cache layers must use the same key for the
 * canonical Space ID.
 */
export function normalizeCanonicalSpaceId(spaceId?: string | null): string {
  return resolveCanonicalSpaceId(spaceId);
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
