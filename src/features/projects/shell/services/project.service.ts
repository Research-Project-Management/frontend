import { apiDelete, apiGet, apiPost, apiPut, apiPatch } from "@/shared/lib/api";
import type {
  Project,
  ProjectState,
  ProjectLabelItem,
  CreateProjectInput,
  UpdateProjectInput,
  ProjectDetailResponse,
  ProjectListResponse,
  ProjectMember,
  ProjectRole,
  ProjectPermissions,
} from '../types/project.types';

export type {
  Project,
  ProjectLabelItem,
  CreateProjectInput,
  UpdateProjectInput,
  ProjectDetailResponse,
  ProjectListResponse,
  ProjectMember,
  ProjectRole,
  ProjectPermissions,
};

// ── Query Keys Factory ────────────────────────────────────────────────────────

export const projectKeys = {
  all: () => ['projects', 'me'] as const,
  byId: (projectId: string) => ['project', projectId] as const,
  overview: (projectId: string) => ['project-overview', projectId] as const,
  header: (projectId: string) => ['project-header', projectId] as const,
  projectsHeader: () => ['projects-header', 'me'] as const,
  members: (projectId: string) => ['project-members', projectId] as const,
  projectLabels: (projectId: string) => ['project-assigned-labels', projectId] as const,
  states: (projectId: string) => ['project-states', projectId] as const,
  currentState: (projectId: string) => ['project-current-state', projectId] as const,
  stateTemplate: () => ['project-states-template'] as const,
};

// ── Pure HTTP API Layer ───────────────────────────────────────────────────────

export const fetchProject = (projectId: string) =>
  apiGet<ProjectDetailResponse>(`/api/v1/projects/${projectId}`);

export const fetchUserProjects = (
  filter?: 'created' | 'shared' | 'all',
  signal?: AbortSignal,
) =>
  apiGet<ProjectListResponse>(
    filter ? `/api/v1/projects?type=${filter}` : `/api/v1/projects`,
    { signal },
  );

export const fetchProjects = (
  signal?: AbortSignal,
) =>
  fetchUserProjects('all', signal);

export function createProjectApi(
  data: CreateProjectInput,
): Promise<ProjectDetailResponse> {
  return apiPost<ProjectDetailResponse>(`/api/v1/projects`, data);
}

export const updateProjectApi = (
  projectId: string,
  data: Partial<UpdateProjectInput>,
) =>
  apiPut<ProjectDetailResponse>(`/api/v1/projects/${projectId}`, data);

export const setProjectLeadApi = (projectId: string, leadUserId: string) =>
  apiPatch<ProjectDetailResponse>(`/api/v1/projects/${projectId}/lead`, {
    leadUserId,
  });

export const deleteProjectApi = (projectId: string) =>
  apiDelete<{ success: boolean; message?: string }>(`/api/v1/projects/${projectId}`);

export const archiveProjectApi = (projectId: string) =>
  apiPatch<ProjectDetailResponse>(`/api/v1/projects/${projectId}/archive`);

export const restoreProjectApi = (projectId: string) =>
  apiPatch<ProjectDetailResponse>(`/api/v1/projects/${projectId}/unarchive`);

export const toggleProjectFavoriteApi = (
  projectId: string,
  isFavorite?: boolean,
) =>
  apiPost<{ isFavorite: boolean }>(
    `/api/v1/projects/${projectId}/favorite/toggle`,
    isFavorite === undefined ? undefined : { isFavorite },
  );

export const fetchProjectMembers = (projectId: string) =>
  apiGet<{ members: ProjectMember[] }>(`/api/v1/projects/${projectId}/members`);

export const addProjectMemberApi = (
  projectId: string,
  userId: string,
  role: ProjectRole | string = 'contributor',
) =>
  apiPost(`/api/v1/projects/${projectId}/members`, { userId, role });

export const updateProjectMemberRoleApi = (
  projectId: string,
  userId: string,
  role: ProjectRole | string,
) =>
  apiPut(`/api/v1/projects/${projectId}/members/${userId}`, { role });

export const removeProjectMemberApi = (projectId: string, userId: string) =>
  apiDelete(`/api/v1/projects/${projectId}/members/${userId}`);

export const transferOwnershipApi = (projectId: string, newOwnerId: string) =>
  apiPost<{
    message: string;
    previousOwner: ProjectMember;
    newOwner: ProjectMember;
  }>(`/api/v1/projects/${projectId}/transfer-ownership`, { newOwnerId });

// ── Project State API ─────────────────────────────────────────────────────────

export interface ProjectCurrentStateResponse {
  stateId: string;
  state: ProjectState;
  stateLabel: string;
}

export interface CreateProjectStateInput {
  name: string;
  color?: string;
  group?: string;
  description?: string;
  sequence?: number;
  isDefault?: boolean;
}

export interface UpdateProjectStateItemInput {
  name?: string;
  color?: string;
  group?: string;
  description?: string;
  sequence?: number;
  isDefault?: boolean;
}

export const fetchProjectStates = (projectId: string) =>
  apiGet<ProjectState[]>(`/api/v1/projects/${projectId}/settings/states`);

export const fetchProjectCurrentState = (projectId: string) =>
  apiGet<ProjectCurrentStateResponse>(`/api/v1/projects/${projectId}/settings/state`);

export const transitionProjectStateApi = (projectId: string, stateId: string) =>
  apiPatch<ProjectCurrentStateResponse>(`/api/v1/projects/${projectId}/settings/state`, { stateId });

export const createProjectStateApi = (projectId: string, data: CreateProjectStateInput) =>
  apiPost<ProjectState>(`/api/v1/projects/${projectId}/settings/states`, data);

export const updateProjectStateItemApi = (
  projectId: string,
  stateId: string,
  data: UpdateProjectStateItemInput,
) =>
  apiPatch<ProjectState>(`/api/v1/projects/${projectId}/settings/states/${stateId}`, data);

export const reorderProjectStatesApi = (
  projectId: string,
  states: Array<{ id: string; sequence: number; group?: string }>,
) =>
  apiPut<ProjectState[]>(`/api/v1/projects/${projectId}/settings/states/reorder`, { states });

export const resetProjectStatesApi = (projectId: string) =>
  apiPost<ProjectState[]>(`/api/v1/projects/${projectId}/settings/states/reset`);

export const deleteProjectStateApi = (
  projectId: string,
  stateId: string,
  fallbackStateId?: string,
) =>
  apiDelete<{ success: boolean; deletedId: string }>(
    `/api/v1/projects/${projectId}/settings/states/${stateId}${
      fallbackStateId ? `?fallbackStateId=${fallbackStateId}` : ''
    }`,
  );

export const fetchDefaultStatesTemplate = () =>
  apiGet<Array<{ name: string; description: string; color: string; sequence: number; isDefault: boolean }>>(
    `/api/v1/projects/settings/states/default-template`,
  );

export const checkProjectIdentifierApi = (identifier?: string, name?: string) => {
  const params = new URLSearchParams();
  if (identifier) params.append('identifier', identifier);
  if (name) params.append('name', name);
  const query = params.toString();
  return apiGet<{ available: boolean; identifier: string; suggested: string }>(
    `/api/v1/projects/check-identifier${query ? `?${query}` : ''}`,
  );
};

// ── Trash & Permanent Delete ────────────────────────────────────────

export const fetchTrashedProjects = (signal?: AbortSignal) =>
  apiGet<Project[]>(`/api/v1/projects/trash`, { signal });

export const restoreTrashedProjectApi = (projectId: string) =>
  apiPost<{ message: string }>(`/api/v1/projects/${projectId}/restore`, {});

export const permanentDeleteProjectApi = (projectId: string) =>
  apiDelete<{ message: string }>(`/api/v1/projects/${projectId}/permanent`);

// ── Project Labels / Tags API ────────────────────────────────────────────────

export const fetchAssignedProjectLabels = (projectId: string) =>
  apiGet<ProjectLabelItem[]>(`/api/v1/projects/${projectId}/project-labels`);

export const assignProjectLabelsApi = (projectId: string, labelIds: string[]) =>
  apiPost<ProjectLabelItem[]>(`/api/v1/projects/${projectId}/project-labels`, { labelIds });

export const removeProjectLabelApi = (projectId: string, labelId: string) =>
  apiDelete<ProjectLabelItem[]>(`/api/v1/projects/${projectId}/project-labels/${labelId}`);

// ── Structured Project Service Object ─────────────────────────────────────────

export const ProjectService = {
  getAll: fetchProjects,
  getById: fetchProject,
  create: createProjectApi,
  update: updateProjectApi,
  delete: deleteProjectApi,
  archive: archiveProjectApi,
  restore: restoreProjectApi,
  toggleFavorite: toggleProjectFavoriteApi,
  getMembers: fetchProjectMembers,
  addMember: addProjectMemberApi,
  updateMemberRole: updateProjectMemberRoleApi,
  removeMember: removeProjectMemberApi,
  transferOwnership: transferOwnershipApi,
  setLead: setProjectLeadApi,
  getProjectLabels: fetchAssignedProjectLabels,
  assignProjectLabels: assignProjectLabelsApi,
  removeProjectLabel: removeProjectLabelApi,
  // Project Dynamic States
  getStates: fetchProjectStates,
  getCurrentState: fetchProjectCurrentState,
  transitionState: transitionProjectStateApi,
  createState: createProjectStateApi,
  updateStateItem: updateProjectStateItemApi,
  reorderStates: reorderProjectStatesApi,
  deleteState: deleteProjectStateApi,
  resetStates: resetProjectStatesApi,
  getDefaultStatesTemplate: fetchDefaultStatesTemplate,
  checkIdentifier: checkProjectIdentifierApi,
  // Trash & Permanent Delete
  getTrashed: fetchTrashedProjects,
  restoreTrashed: (projectId: string) => restoreTrashedProjectApi(projectId),
  permanentDelete: (projectId: string) => permanentDeleteProjectApi(projectId),
};
