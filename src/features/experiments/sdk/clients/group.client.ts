import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
import type { ApiSchema } from '@/shared/lib/typed-api';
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

export const groupClient = {
  list(spaceId: string, includeDeleted = false, paperRefId?: string) {
    const qs = new URLSearchParams();
    if (includeDeleted) qs.set('includeDeleted', 'true');
    if (paperRefId) qs.set('paperRefId', paperRefId);
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments', ExperimentItem[]>(
      '/api/v1/spaces/{spaceId}/experiments', { spaceId },
      { params: Object.fromEntries(qs.entries()) },
    );
  },
  listDomainSpecs(spaceId: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/domains', AcmDomainSpec[]>(
      '/api/v1/spaces/{spaceId}/experiments/domains', { spaceId },
    );
  },
  getById(spaceId: string, id: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/{id}', ExperimentItem>(
      '/api/v1/spaces/{spaceId}/experiments/{id}', { spaceId, id },
    );
  },
  create(spaceId: string, body: CreateGroupPayload) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiments', ExperimentItem>(
      '/api/v1/spaces/{spaceId}/experiments', { spaceId }, body as ApiSchema<'CreateExperimentDto'>,
    );
  },
  update(spaceId: string, id: string, body: UpdateGroupPayload) {
    return contractPatchPath<'/api/v1/spaces/{spaceId}/experiments/{id}', ExperimentItem>(
      '/api/v1/spaces/{spaceId}/experiments/{id}', { spaceId, id }, body as ApiSchema<'UpdateExperimentDto'>,
    );
  },
  remove(spaceId: string, id: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiments/{id}', { deleted: boolean }>(
      '/api/v1/spaces/{spaceId}/experiments/{id}', { spaceId, id },
    );
  },
  restore(spaceId: string, id: string) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiments/{id}/restore', ExperimentItem>(
      '/api/v1/spaces/{spaceId}/experiments/{id}/restore', { spaceId, id }, undefined,
    );
  },
  hardRemove(spaceId: string, id: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiments/{id}/permanent', { deleted: boolean; permanent: boolean }>(
      '/api/v1/spaces/{spaceId}/experiments/{id}/permanent', { spaceId, id },
    );
  },
  getImpact(spaceId: string, id: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/{id}/impact', DeletionImpactInfo>(
      '/api/v1/spaces/{spaceId}/experiments/{id}/impact', { spaceId, id },
    );
  },
  listLibraryPapers(spaceId: string, search?: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/library-papers', LibraryPaperOption[]>(
      '/api/v1/spaces/{spaceId}/experiments/library-papers', { spaceId },
      { params: search?.trim() ? { search: search.trim() } : undefined },
    );
  },
  listWorkItems(spaceId: string, search?: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/work-items', ProjectWorkItemOption[]>(
      '/api/v1/spaces/{spaceId}/experiments/work-items', { spaceId },
      { params: search?.trim() ? { search: search.trim() } : undefined },
    );
  },
  listWorkItemLinks(spaceId: string, entityId: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiments/work-item-links', ExperimentWorkItemLink[]>(
      '/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId },
      { params: { entityId } },
    );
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
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiments/work-item-links', ExperimentWorkItemLink>(
      '/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId }, body as ApiSchema<'LinkExperimentWorkItemDto'>,
    );
  },
  unlinkWorkItem(spaceId: string, workItemId: string, entityId: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiments/work-item-links', { unlinked: boolean }>(
      '/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId },
      undefined, { params: { workItemId, entityId } },
    );
  },
  async listExperimentPages(spaceScope: string): Promise<ExperimentPageOption[]> {
    const res = await contractGetPath<'/api/v1/spaces/{spaceId}/pages/docs', { pages?: ExperimentPageOption[] }>(
      '/api/v1/spaces/{spaceId}/pages/docs', { spaceId: spaceScope },
    );
    return Array.isArray(res?.pages) ? res.pages : [];
  },
};
