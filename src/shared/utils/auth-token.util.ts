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
