import { apiGet, apiPost, apiPatch, apiDelete } from '@/shared/lib/api';
import type { ProjectLabelItem } from '../types/project.types';

export interface ProjectLabel extends ProjectLabelItem {
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProjectLabelInput {
  name: string;
  color: string;
  description?: string;
}

export interface UpdateProjectLabelInput {
  name?: string;
  color?: string;
  description?: string;
}

// ── Query Keys Factory ────────────────────────────────────────────────────────

export const projectLabelKeys = {
  all: () => ['project-shell-labels'] as const,
  userLabels: () => ['project-shell-labels', 'user'] as const,
  byProject: (projectId: string) =>
    ['project-shell-labels', 'project', projectId] as const,
};

function unwrapLabel(res: ProjectLabel | { label?: ProjectLabel }): ProjectLabel {
  if (res && typeof res === 'object' && 'label' in res && res.label) {
    return res.label;
  }
  return res as ProjectLabel;
}

// ── Pure HTTP API Layer ───────────────────────────────────────────────────────

/**
 * List all project labels created by the current user.
 */
export async function getUserProjectLabels(signal?: AbortSignal): Promise<ProjectLabel[]> {
  const result = await apiGet<
    ProjectLabel[] | { labels?: ProjectLabel[]; data?: ProjectLabel[] }
  >('/api/v1/labels?type=project', { signal });
  if (Array.isArray(result)) return result;
  return result?.labels ?? result?.data ?? [];
}

/**
 * Create a new project label/tag.
 */
export async function createProjectLabel(
  dto: CreateProjectLabelInput,
  signal?: AbortSignal
): Promise<ProjectLabel> {
  const res = await apiPost<ProjectLabel | { label?: ProjectLabel }>(
    '/api/v1/labels',
    { ...dto, type: 'project' },
    { signal },
  );
  return unwrapLabel(res);
}

/**
 * Update an existing project label.
 */
export async function updateProjectLabel(
  id: string,
  dto: UpdateProjectLabelInput,
  signal?: AbortSignal
): Promise<ProjectLabel> {
  const res = await apiPatch<ProjectLabel | { label?: ProjectLabel }>(
    `/api/v1/labels/${id}`,
    dto,
    { signal },
  );
  return unwrapLabel(res);
}

/**
 * Delete a project label by ID.
 */
export async function deleteProjectLabel(
  id: string,
  signal?: AbortSignal
): Promise<{ message: string }> {
  return apiDelete<{ message: string }>(`/api/v1/labels/${id}`, { signal });
}

/**
 * Get labels currently assigned to a specific project.
 */
export async function getProjectAssignedLabels(
  projectId: string,
  signal?: AbortSignal
): Promise<ProjectLabel[]> {
  const result = await apiGet<ProjectLabel[]>(`/api/v1/projects/${projectId}/project-labels`, { signal });
  return Array.isArray(result) ? result : [];
}

/**
 * Assign / update labels for a project.
 */
export async function assignLabelsToProject(
  projectId: string,
  labelIds: string[],
  signal?: AbortSignal
): Promise<ProjectLabel[]> {
  return apiPost<ProjectLabel[]>(
    `/api/v1/projects/${projectId}/project-labels`,
    { labelIds },
    { signal }
  );
}

/**
 * Remove a specific label from a project.
 */
export async function removeLabelFromProject(
  projectId: string,
  labelId: string,
  signal?: AbortSignal
): Promise<ProjectLabel[]> {
  return apiDelete<ProjectLabel[]>(
    `/api/v1/projects/${projectId}/project-labels/${labelId}`,
    { signal }
  );
}
