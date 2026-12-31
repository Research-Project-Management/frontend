import { describe, it, expect, beforeEach, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config/storage-keys';
import {
  resolveCanonicalSpaceId,
  buildSpaceApiPath,
  isProjectSpaceId,
} from '@/shared/lib/space-scope';
import { normalizeSpaceId } from '@/features/library/sdk/query-keys';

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

  it('resolves the personal space from the authenticated user identity', () => {
    const userId = '0195a000-1234-7000-8000-000000000001';
    mockGetAuthToken.mockReturnValue(makeJwt({ sub: userId }));

    expect(resolveCanonicalSpaceId(undefined)).toBe(userId);
    expect(resolveCanonicalSpaceId()).toBe(userId);
    expect(resolveCanonicalSpaceId(userId)).toBe(userId);
    expect(resolveCanonicalSpaceId('personal')).toBe(userId);
    expect(buildSpaceApiPath(undefined, '/library/items')).toBe(`/api/v1/spaces/${userId}/library/items`);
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

  it('does not classify the canonical personal UUID as a project space', () => {
    const userId = '0195a000-1234-7000-8000-000000000001';
    mockGetAuthToken.mockReturnValue(makeJwt({ sub: userId }));

    expect(isProjectSpaceId(userId)).toBe(false);
    expect(isProjectSpaceId('0195a000-9999-7000-8000-000000000099')).toBe(true);
    expect(normalizeSpaceId(userId)).toBe(userId);
  });

  it('falls back to persisted ownerUserId when JWT is absent', () => {
    const userId = '0195a000-1234-7000-8000-000000000002';
    window.localStorage.setItem(
      STORAGE_KEYS.ACTIVE_SPACE,
      JSON.stringify({ state: { ownerUserId: userId } }),
    );

    expect(resolveCanonicalSpaceId()).toBe(userId);
  });
});
