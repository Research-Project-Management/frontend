/**
 * Utility functions for validating JWT tokens and sanitizing redirect URLs.
 * Edge-runtime & browser compatible (no heavy dependencies).
 */

/**
 * Checks if a token is a non-empty, structural JWT that is not expired.
 * Validates base64 payload and exp claim (with clock skew tolerance).
 */
export function isTokenValid(
  token: string | null | undefined,
  minValiditySeconds = 0,
): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (
    !trimmed ||
    trimmed === 'undefined' ||
    trimmed === 'null' ||
    trimmed === '[object Object]'
  ) {
    return false;
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;

  try {
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (payloadBase64.length % 4)) % 4;
    const padded = payloadBase64 + '='.repeat(padLength);

    const decodedStr =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
          ? Buffer.from(padded, 'base64').toString('utf-8')
          : null;

    if (!decodedStr) return false;

    const payload = JSON.parse(decodedStr) as { exp?: unknown } | null;
    if (!payload || typeof payload !== 'object') return false;

    const exp = payload.exp;
    if (typeof exp === 'number') {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const threshold = minValiditySeconds > 0 ? nowSeconds + minValiditySeconds : nowSeconds - 10;
      if (exp <= threshold) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts the authenticated user ID (`sub` or `id`) from a JWT payload.
 * Returns null if the token is missing, malformed, or lacks a string subject.
 */
export function getTokenSubject(token: string | null | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) return null;

  try {
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (payloadBase64.length % 4)) % 4;
    const padded = payloadBase64 + '='.repeat(padLength);

    const decodedStr =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
          ? Buffer.from(padded, 'base64').toString('utf-8')
          : null;

    if (!decodedStr) return null;
    const payload = JSON.parse(decodedStr) as { sub?: unknown; id?: unknown } | null;
    if (!payload || typeof payload !== 'object') return null;

    const candidate =
      typeof payload.sub === 'string' && payload.sub.trim()
        ? payload.sub.trim()
        : typeof payload.id === 'string' && payload.id.trim()
          ? payload.id.trim()
          : null;
    return candidate;
  } catch (_err) {
    // Malformed JWT payload — treat as no subject
    return null;
  }
}

/**
 * Validates and sanitizes internal redirect URLs.
 * Rejects external URLs, protocol-relative URLs (//), and auth entry loop paths.
 */
export function getSafeRedirectUrl(
  param: string | null | undefined,
  fallback: string = '/home',
): string {
  if (!param) return fallback;
  const trimmed = param.trim();

  // Must start with '/' and must not be protocol-relative ('//')
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }

  // Prevent self-redirect loop back to auth pages
  const normalized = trimmed.toLowerCase();
  if (
    normalized === '/login' ||
    normalized.startsWith('/login?') ||
    normalized.startsWith('/login/') ||
    normalized === '/register' ||
    normalized.startsWith('/register?') ||
    normalized.startsWith('/register/')
  ) {
    return fallback;
  }

  return trimmed;
}


function decodeBase64Payload(value: string): string {
  try {
    return typeof atob === 'function'
      ? atob(value)
      : typeof Buffer !== 'undefined'
        ? Buffer.from(value, 'base64').toString('utf-8')
        : '';
  } catch (_err) {
    // Malformed token payloads fall back to the token suffix namespace.
    return '';
  }
}

function parseTokenPayload(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch (_err) {
    // Non-JSON JWT payloads are handled by the stable token fallback.
    return null;
  }
}

/**
 * Extracts a stable user namespace from an authentication token (e.g. JWT `sub` / `userId`).
 */
export function extractStableUserNamespace(token?: string | null): string {
  if (!token || typeof token !== 'string') return 'anon';
  const trimmed = token.trim();
  if (!trimmed) return 'anon';

  const parts = trimmed.split('.');
  if (parts.length === 3 && parts[1]) {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonStr = decodeBase64Payload(padded);
    if (jsonStr) {
      const parsed = parseTokenPayload(jsonStr);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        const rawUserId = rec.sub ?? rec.userId ?? rec.user_id ?? rec.id;
        if (
          (typeof rawUserId === 'string' || typeof rawUserId === 'number') &&
          String(rawUserId).trim().length > 0
        ) {
          return `usr_${String(rawUserId).trim()}`;
        }
      }
    }
  }

  return `tok_${trimmed.slice(-16)}`;
}
