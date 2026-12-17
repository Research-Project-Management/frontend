import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  CreateGroupPayload,
  DeletionImpactInfo,
  ExperimentItem,
  ExperimentPageOption,
  ExperimentWorkItemLink,
  LibraryPaperOption,
  ProjectWorkItemOption,
  UpdateGroupPayload,
} from '../../types/group.types';
import type { AcmDomainSpec } from '../../types/run.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiments`;

export const groupClient = {
  list(spaceId: string, includeDeleted = false, paperRefId?: string) {
    const qs = new URLSearchParams();
    if (includeDeleted) qs.set('includeDeleted', 'true');
    if (paperRefId) qs.set('paperRefId', paperRefId);
    const suffix = qs.toString();
    return apiGet<ExperimentItem[]>(`${basePath(spaceId)}${suffix ? `?${suffix}` : ''}`);
  },
  listDomainSpecs(spaceId: string) {
    return apiGet<AcmDomainSpec[]>(`${basePath(spaceId)}/domains`);
  },
  getById(spaceId: string, id: string) {
    return apiGet<ExperimentItem>(`${basePath(spaceId)}/${encodeURIComponent(id)}`);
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
  hardRemove(spaceId: string, id: string) {
    return apiDelete<{ deleted: boolean; permanent: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}/permanent`,
    );
  },
  getImpact(spaceId: string, id: string) {
    return apiGet<DeletionImpactInfo>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}/impact`,
    );
  },
  listLibraryPapers(spaceId: string, search?: string) {
    const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiGet<LibraryPaperOption[]>(`${basePath(spaceId)}/library-papers${qs}`);
  },
  listWorkItems(spaceId: string, search?: string) {
    const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiGet<ProjectWorkItemOption[]>(`${basePath(spaceId)}/work-items${qs}`);
  },
  listWorkItemLinks(spaceId: string, entityId: string) {
    const qs = `?entityId=${encodeURIComponent(entityId)}`;
    return apiGet<ExperimentWorkItemLink[]>(`${basePath(spaceId)}/work-item-links${qs}`);
  },
  linkWorkItem(
    spaceId: string,
    body: {
      workItemId: string;
      entityId: string;
      experimentId?: string;
      runId?: string;
      title: string;
    },
  ) {
    return apiPost<ExperimentWorkItemLink>(`${basePath(spaceId)}/work-item-links`, body);
  },
  unlinkWorkItem(spaceId: string, workItemId: string, entityId: string) {
    const qs = `?workItemId=${encodeURIComponent(workItemId)}&entityId=${encodeURIComponent(entityId)}`;
    return apiDelete<{ unlinked: boolean }>(`${basePath(spaceId)}/work-item-links${qs}`);
  },
  async listExperimentPages(spaceScope: string): Promise<ExperimentPageOption[]> {
    const res = await apiGet<{ pages?: ExperimentPageOption[] }>(
      `/api/v1/pages/spaces/${encodeURIComponent(spaceScope)}/docs`,
    );
    return Array.isArray(res?.pages) ? res.pages : [];
  },
};
