import { apiGet, apiPost, apiPatch, apiDelete } from '@/shared/lib/api';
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
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    const data = await apiGet<{ labels?: Label[] }>(
      `/api/v1/spaces/${projectId}/labels${queryStr}`,
    );
    return data.labels ?? [];
  },

  createProjectLabel: async (
    projectId: string,
    input: CreateProjectLabelInput,
  ): Promise<Label> => {
    const data = await apiPost<{ label?: Label }>(
      `/api/v1/spaces/${projectId}/labels`,
      input,
    );
    return data.label!;
  },

  updateProjectLabel: async (
    projectId: string,
    labelId: string,
    input: UpdateProjectLabelInput,
  ): Promise<Label> => {
    const data = await apiPatch<{ label?: Label }>(
      `/api/v1/spaces/${projectId}/labels/${labelId}`,
      input,
    );
    return data.label!;
  },

  deleteProjectLabel: async (
    projectId: string,
    labelId: string,
  ): Promise<void> => {
    await apiDelete<{ message?: string }>(
      `/api/v1/spaces/${projectId}/labels/${labelId}`,
    );
  },

  reorderProjectLabels: async (
    projectId: string,
    labels: ReorderLabelItem[],
  ): Promise<void> => {
    await apiPost<{ message?: string }>(
      `/api/v1/spaces/${projectId}/labels/reorder`,
      { labels },
    );
  },

  importProjectLabels: async (
    projectId: string,
    labels: ImportLabelRow[],
  ): Promise<ImportLabelResult> => {
    return apiPost<ImportLabelResult>(
      `/api/v1/spaces/${projectId}/labels/import`,
      { labels },
    );
  },

  // ── 2. Legacy Methods (Preserved for Backward Compatibility) ──

  list: async (type?: LabelType, projectId?: string): Promise<Label[]> => {
    if (projectId) {
      return LabelService.getProjectLabels(projectId);
    }
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    const queryStr = params.toString() ? `?${params.toString()}` : '';

    const data = await apiGet<{ labels?: Label[] }>(
      `/api/v1/labels${queryStr}`,
    );
    return data.labels ?? [];
  },

  create: async (input: CreateLabelInput & { projectId?: string }): Promise<Label> => {
    if (input.projectId) {
      return LabelService.createProjectLabel(input.projectId, input as CreateProjectLabelInput);
    }
    const data = await apiPost<{ label?: Label }>(
      `/api/v1/labels`,
      input,
    );
    return data.label!;
  },

  update: async (labelId: string, input: UpdateLabelInput): Promise<Label> => {
    const data = await apiPatch<{ label?: Label }>(
      `/api/v1/labels/${labelId}`,
      input,
    );
    return data.label!;
  },

  delete: async (labelId: string): Promise<void> => {
    await apiDelete<{ message?: string }>(`/api/v1/labels/${labelId}`);
  },
};

// Aliases
export const fetchLabels = LabelService.list;
export const createLabel = LabelService.create;
export const updateLabel = LabelService.update;
export const deleteLabel = LabelService.delete;
