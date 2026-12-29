import { contractGetPath } from '@/shared/lib/contract-api';
import type { ResearchDomainOption } from '../../../../projects/shell/types/research.types';

export function fetchResearchDomainOptions(spaceId: string) {
  return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/domains', ResearchDomainOption[]>(
    '/api/v1/spaces/{spaceId}/experiments/domains',
    { spaceId },
  );
}
