import { describe, expect, it } from 'vitest';
import {
  COMPILATION_TIMEOUTS_MS,
  resolveCompileTimeoutMs,
} from '@/features/editor/subsystems/compiler/model/compile-policy';

describe('compile timeout policy', () => {
  it('matches the backend execution tiers instead of the legacy 60s full cap', () => {
    expect(COMPILATION_TIMEOUTS_MS).toEqual({
      auto: 30_000,
      draft: 45_000,
      full: 90_000,
    });
  });

  it('bounds auto, draft, and full compilation independently', () => {
    expect(resolveCompileTimeoutMs({ priority: 'auto' })).toBe(COMPILATION_TIMEOUTS_MS.auto);
    expect(resolveCompileTimeoutMs({ mode: 'draft' })).toBe(COMPILATION_TIMEOUTS_MS.draft);
    expect(resolveCompileTimeoutMs({ mode: 'full', priority: 'manual' })).toBe(COMPILATION_TIMEOUTS_MS.full);
  });

  it('prioritizes auto-compile protection over the selected mode', () => {
    expect(resolveCompileTimeoutMs({ mode: 'full', priority: 'auto' })).toBe(COMPILATION_TIMEOUTS_MS.auto);
  });
});
