import { apiGet } from '@/shared/lib/api';
import type { ResearchDomainOption } from '../../../shell/types/research.types';

export function fetchResearchDomainOptions(spaceId: string) {
  return apiGet<ResearchDomainOption[]>(
    `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiments/domains`,
  );
}
