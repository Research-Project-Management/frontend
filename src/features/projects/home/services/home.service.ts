import { contractGetPath } from '@/shared/lib/contract-api';

import type { RecentItem } from '../types/home.types';

export const getRecentItems = async (
  spaceId?: string,
  signal?: AbortSignal,
): Promise<RecentItem[]> => {
  const res = await contractGetPath<
    '/api/v1/activities/recent',
    RecentItem[] | { activities?: RecentItem[]; items?: RecentItem[]; data?: RecentItem[] }
  >('/api/v1/activities/recent', {}, {
    params: spaceId ? { spaceId } : undefined,
    signal,
  });
  if (Array.isArray(res)) return res;
  return res?.activities ?? res?.items ?? res?.data ?? [];
};

export { getStickies, createSticky } from '@/features/projects/stickies/services/sticky.service';
