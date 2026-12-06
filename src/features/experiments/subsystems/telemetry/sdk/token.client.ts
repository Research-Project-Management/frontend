import { apiDelete, apiGet, apiPost } from '@/shared/lib/api';
import type { IngestionTokenItem, IssuedTokenResponse } from '../types/token.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-governance/tokens`;

export const tokenClient = {
  list(spaceId: string) {
    return apiGet<IngestionTokenItem[]>(basePath(spaceId));
  },
  issue(spaceId: string, name: string) {
    return apiPost<IssuedTokenResponse>(basePath(spaceId), { name });
  },
  revoke(spaceId: string, id: string) {
    return apiDelete<{ revoked: boolean }>(`${basePath(spaceId)}/${encodeURIComponent(id)}`);
  },
};
