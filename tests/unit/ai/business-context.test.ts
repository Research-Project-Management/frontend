import { describe, expect, it } from 'vitest';
import { readActiveBusinessModule } from '@/features/ai/context/business';

describe('AI business context', () => {
  it.each([
    ['/spaces/p-1/work-items', 'projects'],
    ['/spaces/p-1/milestones', 'projects'],
    ['/library', 'library'],
    ['/library/papers/paper-1', 'library'],
    ['/experiments', 'experiments'],
    ['/spaces/p-1/experiments/runs', 'experiments'],
    ['/spaces/p-1/writing', 'writing'],
    ['/spaces/p-1/pages/page-1', 'writing'],
  ])('maps %s to %s', (pathname, expected) => {
    expect(readActiveBusinessModule(pathname)).toBe(expected);
  });

  it('does not invent business context for the generic AI route', () => {
    expect(readActiveBusinessModule('/ai')).toBeUndefined();
  });
});
