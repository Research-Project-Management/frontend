import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attemptChunkLoadRecovery,
  isChunkLoadFailure,
} from '@/shared/lib/chunk-reload';

describe('chunk-reload recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('identifies Next.js / Webpack / ESM chunk load failures accurately', () => {
    const webpackErr = new Error(
      'Loading chunk app/(app)/layout failed.\n(missing: http://localhost:18295/_next/static/chunks/app/(app)/layout.js)',
    );
    expect(isChunkLoadFailure(webpackErr)).toBe(true);

    const namedErr = new Error('Chunk timeout');
    namedErr.name = 'ChunkLoadError';
    expect(isChunkLoadFailure(namedErr)).toBe(true);

    const esmErr = new Error('Failed to fetch dynamically imported module');
    expect(isChunkLoadFailure(esmErr)).toBe(true);

    expect(isChunkLoadFailure(new Error('Cannot read properties of null'))).toBe(false);
  });

  it('reloads at most once within the 15s cooldown window for the same pathname', () => {
    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { pathname: '/experiments', reload: reloadSpy },
    });

    const err = new Error('Loading chunk app/(app)/layout failed.');
    attemptChunkLoadRecovery(err);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Immediate second crash within 15s must NOT trigger an infinite reload loop
    attemptChunkLoadRecovery(err);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});
