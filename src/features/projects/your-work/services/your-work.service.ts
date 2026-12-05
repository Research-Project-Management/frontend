import { apiGet } from "@/shared/lib/api";
import type { YourWorkSummaryResponse } from '../schemas/your-work.schema';

/**
 * Calls backend YourWorkController.getYourWork
 * Endpoint: GET /api/v1/analytics/your-work
 */
export const getYourWork = (spaceId?: string, signal?: AbortSignal): Promise<YourWorkSummaryResponse> => {
  const query = spaceId ? `?projectId=${encodeURIComponent(spaceId)}` : '';
  return apiGet(`/api/v1/analytics/your-work${query}`, { signal });
};

