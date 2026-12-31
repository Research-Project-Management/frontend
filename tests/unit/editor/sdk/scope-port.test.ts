import { afterEach, describe, expect, it } from 'vitest';
import { setCanonicalSpaceId } from '@/shared/lib/space-scope';
import {
  registerSdkPageScopeReader,
  resolveSdkSpaceId,
} from '@/features/editor/sdk/pages/scope-port';

describe('Pages SDK scope port', () => {
  afterEach(() => {
    setCanonicalSpaceId(null);
    registerSdkPageScopeReader(() => undefined);
  });

  it('does not manufacture a personal transport sentinel without scope context', () => {
    setCanonicalSpaceId(null);
    registerSdkPageScopeReader(() => undefined);

    expect(resolveSdkSpaceId()).toBe('');
  });

  it('resolves the personal alias through the canonical authenticated space', () => {
    setCanonicalSpaceId('user-space-uuid');

    expect(resolveSdkSpaceId('personal')).toBe('user-space-uuid');
  });
});
