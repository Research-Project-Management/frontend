import { contractGetPath, contractPostPath, contractPatchPath, contractDeletePath } from '@/shared/lib/contract-api';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import type {
  Label,
  CreateLabelInput,
  UpdateLabelInput,
  CreateProjectLabelInput,
  UpdateProjectLabelInput,
  ReorderLabelItem,
  ImportLabelRow,
  ImportLabelResult,
  LabelType,
} from '../types/label.types';

// ── API Services ──────────────────────────────────────────────────────────────

export const LabelService = {
  // ── 1. Project-Scoped Methods ─────────────────────────────────────────────

  getProjectLabels: async (
    projectId: string,
    type?: string,
  ): Promise<Label[]> => {
    const data = await contractGetPath<'/api/v1/spaces/{spaceId}/labels', { labels?: Label[] }>('/api/v1/spaces/{spaceId}/labels', { spaceId: projectId } as never, { params: { type } });
    return data.labels ?? [];
  },

  createProjectLabel: async (
    projectId: string,
    input: CreateProjectLabelInput,
  ): Promise<Label> => {
    const data = await contractPostPath('/api/v1/spaces/{spaceId}/labels', { spaceId: projectId } as never, input as never) as { label?: Label };
    return data.label!;
  },

  updateProjectLabel: async (
    projectId: string,
    labelId: string,
    input: UpdateProjectLabelInput,
  ): Promise<Label> => {
    const data = await contractPatchPath('/api/v1/spaces/{spaceId}/labels/{labelId}', { spaceId: projectId, labelId } as never, input as never) as { label?: Label };
    return data.label!;
  },

  deleteProjectLabel: async (
    projectId: string,
    labelId: string,
  ): Promise<void> => {
    await contractDeletePath('/api/v1/spaces/{spaceId}/labels/{labelId}', { spaceId: projectId, labelId } as never);
  },

  reorderProjectLabels: async (
    projectId: string,
    labels: ReorderLabelItem[],
  ): Promise<void> => {
    await contractPostPath('/api/v1/spaces/{spaceId}/labels/reorder', { spaceId: projectId } as never, { labels } as never);
  },

  importProjectLabels: async (
    projectId: string,
    labels: ImportLabelRow[],
  ): Promise<ImportLabelResult> => {
    return contractPostPath('/api/v1/spaces/{spaceId}/labels/import', { spaceId: projectId } as never, { labels } as never) as Promise<ImportLabelResult>;
  },

  // ── 2. Personal Space Methods ─────────────────────────────────────────────

  list: async (type?: LabelType, projectId?: string): Promise<Label[]> => {
    if (projectId) {
      return LabelService.getProjectLabels(projectId, type);
    }
    const normalizedType = type === 'work-item' ? 'work_item' : type;
    const data = await contractGetPath<'/api/v1/spaces/{spaceId}/labels', { labels?: Label[] }>('/api/v1/spaces/{spaceId}/labels', { spaceId: resolveCanonicalSpaceId(null) } as never, { params: { type: normalizedType } });
    return data.labels ?? [];
  },

  create: async (input: CreateLabelInput & { projectId?: string }): Promise<Label> => {
    if (input.projectId) {
      return LabelService.createProjectLabel(input.projectId, input as CreateProjectLabelInput);
    }
    const data = await contractPostPath('/api/v1/spaces/{spaceId}/labels', { spaceId: resolveCanonicalSpaceId(null) } as never, input as never) as { label?: Label };
    return data.label!;
  },

  update: async (labelId: string, input: UpdateLabelInput): Promise<Label> => {
    const data = await contractPatchPath('/api/v1/spaces/{spaceId}/labels/{labelId}', { spaceId: resolveCanonicalSpaceId(null), labelId } as never, input as never) as { label?: Label };
    return data.label!;
  },

  delete: async (labelId: string): Promise<void> => {
    await contractDeletePath('/api/v1/spaces/{spaceId}/labels/{labelId}', { spaceId: resolveCanonicalSpaceId(null), labelId } as never);
  },
};
