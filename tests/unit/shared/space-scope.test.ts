import { describe, it, expect, beforeEach, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config/storage-keys';
import {
  isPersonalSpaceAlias,
  resolveCanonicalSpaceId,
  buildSpaceApiPath,
  canonicalizeSpaceApiUrl,
} from '@/shared/lib/space-scope';

const mockGetAuthToken = vi.fn<() => string | null>(() => null);

vi.mock('@/shared/lib/token-storage', () => ({
  getAuthToken: () => mockGetAuthToken(),
}));

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('space-scope canonicalization', () => {
  beforeEach(() => {
    mockGetAuthToken.mockReset();
    mockGetAuthToken.mockReturnValue(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEYS.ACTIVE_SPACE);
    }
  });

  it('recognizes all legacy personal space aliases', () => {
    expect(isPersonalSpaceAlias(undefined)).toBe(true);
    expect(isPersonalSpaceAlias(null)).toBe(true);
    expect(isPersonalSpaceAlias('')).toBe(true);
    expect(isPersonalSpaceAlias('user')).toBe(true);
    expect(isPersonalSpaceAlias('personal')).toBe(true);
    expect(isPersonalSpaceAlias('me')).toBe(true);
    expect(isPersonalSpaceAlias('0195a000-1234-7000-8000-000000000001')).toBe(false);
  });

  it('resolves personal aliases to JWT sub userId', () => {
    const userId = '0195a000-1234-7000-8000-000000000001';
    mockGetAuthToken.mockReturnValue(makeJwt({ sub: userId }));

    expect(resolveCanonicalSpaceId(undefined)).toBe(userId);
    expect(resolveCanonicalSpaceId('user')).toBe(userId);
    expect(resolveCanonicalSpaceId('personal')).toBe(userId);
    expect(buildSpaceApiPath('user', '/library/items')).toBe(
      `/api/v1/spaces/${userId}/library/items`,
    );
  });

  it('preserves project space IDs untouched', () => {
    const userId = '0195a000-1234-7000-8000-000000000001';
    const projectId = '0195a000-9999-7000-8000-000000000099';
    mockGetAuthToken.mockReturnValue(makeJwt({ sub: userId }));

    expect(resolveCanonicalSpaceId(projectId)).toBe(projectId);
    expect(buildSpaceApiPath(projectId, '/library/items')).toBe(
      `/api/v1/spaces/${projectId}/library/items`,
    );
  });

  it('rewrites legacy personal space segments in API URLs', () => {
    const userId = '0195a000-1234-7000-8000-000000000001';
    mockGetAuthToken.mockReturnValue(makeJwt({ sub: userId }));

    expect(canonicalizeSpaceApiUrl('/api/v1/spaces/user/library/items?limit=200')).toBe(
      `/api/v1/spaces/${userId}/library/items?limit=200`,
    );
    expect(canonicalizeSpaceApiUrl('/api/v1/spaces/personal/labels')).toBe(
      `/api/v1/spaces/${userId}/labels`,
    );
    expect(
      canonicalizeSpaceApiUrl(
        'http://127.0.0.1:18300/api/v1/spaces/user/library/collections',
      ),
    ).toBe(`http://127.0.0.1:18300/api/v1/spaces/${userId}/library/collections`);
  });

  it('falls back to persisted ownerUserId when JWT is absent', () => {
    const userId = '0195a000-1234-7000-8000-000000000002';
    window.localStorage.setItem(
      STORAGE_KEYS.ACTIVE_SPACE,
      JSON.stringify({ state: { ownerUserId: userId } }),
    );

    expect(resolveCanonicalSpaceId('user')).toBe(userId);
  });
});
