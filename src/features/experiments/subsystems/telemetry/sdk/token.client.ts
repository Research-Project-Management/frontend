import { apiGet } from '@/shared/lib/api';
import { contractDeletePath, contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import type { IngestionTokenItem, IssuedTokenResponse } from '../types/token.types';

export const tokenClient = {
  list(spaceId: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/tokens', { spaceId } as never) as Promise<IngestionTokenItem[]>;
  },
  issue(spaceId: string, name: string) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/tokens', { spaceId } as never, { name } as never) as Promise<IssuedTokenResponse>;
  },
  revoke(spaceId: string, id: string) {
    return contractDeletePath('/api/v1/spaces/{spaceId}/experiment-governance/tokens/{id}', { spaceId, id } as never) as Promise<{ revoked: boolean }>;
  },
  testConnection(token: string) {
    return apiGet<{ connected: boolean }>('/api/v1/experiments/ingest/connection', {
      headers: { 'x-experiment-token': token },
      skipAuth: true,
    });
  },
};
