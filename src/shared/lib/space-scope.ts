import { STORAGE_KEYS } from '@/config/storage-keys';
import { getAuthToken } from '@/shared/lib/token-storage';
import { getTokenSubject } from '@/shared/utils/auth-token.util';

export const PERSONAL_SPACE_ALIASES: ReadonlySet<string> = new Set([
  'personal',
  'me',
  'user',
  'default',
  'global',
  '__personal__',
]);

const SPACE_ALIAS_URL_REGEX =
  /(\/spaces\/)(personal|me|user|default|global|__personal__)(?=\/|\?|$)/i;

export function isPersonalSpaceId(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PERSONAL_SPACE_ALIASES.has(trimmed.toLowerCase());
}

export function isProjectSpaceId(value?: string | null): value is string {
  return !isPersonalSpaceId(value);
}

/** @deprecated Use `isPersonalSpaceId` */
export const isPersonalSpaceAlias = isPersonalSpaceId;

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
 * - Project UUID/ID -> returned as-is (trimmed)
 * - Personal alias ('user', 'personal', 'me', empty, null) -> canonical userId
 * Falls back to 'user' only when unauthenticated (e.g., SSR/test without token).
 */
export function resolveCanonicalSpaceId(spaceId?: string | null): string {
  if (spaceId && !isPersonalSpaceAlias(spaceId)) {
    return spaceId.trim();
  }
  return getCanonicalPersonalSpaceId() ?? 'user';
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

/**
 * Safety-net normalizer for transport layer (`api.ts`):
 * Rewrites any legacy `/api/v1/spaces/(user|personal|me|...)/...` segment
 * to the authenticated user's canonical personal space ID.
 */
export function canonicalizeSpaceApiUrl(url: string): string {
  if (!SPACE_ALIAS_URL_REGEX.test(url)) return url;
  const personalSpaceId = getCanonicalPersonalSpaceId();
  if (!personalSpaceId) return url;
  return url.replace(
    SPACE_ALIAS_URL_REGEX,
    (_match, prefix: string) => `${prefix}${encodeURIComponent(personalSpaceId)}`,
  );
}
