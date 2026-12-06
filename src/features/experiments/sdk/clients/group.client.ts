import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  CreateGroupPayload,
  ExperimentItem,
  UpdateGroupPayload,
} from '../../types/group.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiments`;

export const groupClient = {
  list(spaceId: string) {
    return apiGet<ExperimentItem[]>(basePath(spaceId));
  },
  create(spaceId: string, body: CreateGroupPayload) {
    return apiPost<ExperimentItem>(basePath(spaceId), body);
  },
  update(spaceId: string, id: string, body: UpdateGroupPayload) {
    return apiPatch<ExperimentItem>(`${basePath(spaceId)}/${encodeURIComponent(id)}`, body);
  },
  remove(spaceId: string, id: string) {
    return apiDelete<{ deleted: boolean }>(`${basePath(spaceId)}/${encodeURIComponent(id)}`);
  },
  restore(spaceId: string, id: string) {
    return apiPost<ExperimentItem>(`${basePath(spaceId)}/${encodeURIComponent(id)}/restore`);
  },
};
