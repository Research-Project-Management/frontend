import { contractGet } from '@/shared/lib/contract-api';
import type { YourWorkSummaryResponse } from '../schemas/your-work.schema';

/**
 * Calls backend YourWorkController.getYourWork
 * Endpoint: GET /api/v1/analytics/your-work
 */
export const getYourWork = (spaceId?: string, signal?: AbortSignal): Promise<YourWorkSummaryResponse> => {
  return contractGet<'/api/v1/analytics/your-work', YourWorkSummaryResponse>(
    '/api/v1/analytics/your-work',
    { params: { spaceId }, signal },
  );
};

