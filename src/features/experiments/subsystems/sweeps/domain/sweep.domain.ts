import type { SweepItem, SweepMethod } from '../types/sweep.types';

export function filterSweeps(
  sweeps: readonly SweepItem[],
  params: { method?: SweepMethod | null; query?: string },
): SweepItem[] {
  const q = params.query?.trim().toLowerCase() ?? '';
  return sweeps.filter((sw) => {
    if (params.method && sw.method !== params.method) return false;
    if (!q) return true;
    return (
      sw.name.toLowerCase().includes(q) ||
      sw.objectiveKey.toLowerCase().includes(q) ||
      sw.method.toLowerCase().includes(q)
    );
  });
}
