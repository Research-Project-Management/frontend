import {
  contractDeletePath,
  contractGet,
  contractGetPath,
  contractPatchPath,
  contractPost,
  contractPostPath,
  contractPutPath,
} from '@/shared/lib/contract-api';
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
import type { ApiSchema } from '@/shared/lib/typed-api';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';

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
  all: () => ['projects', getCanonicalSpaceId() ?? ''] as const,
  byId: (projectId: string) => ['project', projectId] as const,
  overview: (projectId: string) => ['project-overview', projectId] as const,
  header: (projectId: string) => ['project-header', projectId] as const,
  projectsHeader: () => ['projects-header', getCanonicalSpaceId() ?? ''] as const,
  members: (projectId: string) => ['project-members', projectId] as const,
  projectLabels: (projectId: string) => ['project-assigned-labels', projectId] as const,
  states: (projectId: string) => ['project-states', projectId] as const,
  currentState: (projectId: string) => ['project-current-state', projectId] as const,
  stateTemplate: () => ['project-states-template'] as const,
};

const DEFAULT_PROJECT_MODULES = [
  'overview',
  'analytics',
  'work-items',
  'milestones',
  'pages',
  'chat',
];

function toCreateProjectPayload(data: CreateProjectInput): ApiSchema<'CreateProjectDto'> {
  return {
    name: data.name,
    priority: data.priority ?? 'none',
    modules: data.modules ?? DEFAULT_PROJECT_MODULES,
    ...(data.identifier ? { identifier: data.identifier } : {}),
    ...(data.description ? { description: data.description } : {}),
    ...(data.institution ? { institution: data.institution } : {}),
    ...(data.avatar ? { avatar: data.avatar } : {}),
    ...(data.cover ? { cover: data.cover } : {}),
    ...(data.coverImage ? { coverImage: data.coverImage } : {}),
    ...(data.startDate ? { startDate: data.startDate } : {}),
    ...(data.targetDate ? { targetDate: data.targetDate } : {}),
    ...(data.stateId ? { stateId: data.stateId } : {}),
    ...(data.labelIds ? { labelIds: data.labelIds } : {}),
  };
}

function toUpdateProjectPayload(data: Partial<UpdateProjectInput>): ApiSchema<'UpdateProjectDto'> {
  const payload: ApiSchema<'UpdateProjectDto'> = {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.priority !== undefined ? { priority: data.priority } : {}),
    ...(data.identifier !== undefined ? { identifier: data.identifier } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.institution !== undefined ? { institution: data.institution } : {}),
    ...(data.avatar ? { avatar: data.avatar } : {}),
    ...(data.cover ? { cover: data.cover } : {}),
    ...(data.coverImage ? { coverImage: data.coverImage } : {}),
    ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
    ...(data.targetDate !== undefined ? { targetDate: data.targetDate } : {}),
    ...(data.stateId !== undefined ? { stateId: data.stateId } : {}),
    ...(data.labelIds !== undefined ? { labelIds: data.labelIds } : {}),
    ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    ...(data.isArchived !== undefined ? { isArchived: data.isArchived } : {}),
    ...(data.isFavorite !== undefined ? { isFavorite: data.isFavorite } : {}),
    ...(data.settings !== undefined ? { settings: data.settings } : {}),
  };
  if (Array.isArray(data.modules)) {
    payload.modules = data.modules;
  }
  return payload;
}

// ── Pure HTTP API Layer ───────────────────────────────────────────────────────

export const fetchProject = (projectId: string) =>
  contractGetPath<'/api/v1/spaces/{spaceId}/project', ProjectDetailResponse>(
    '/api/v1/spaces/{spaceId}/project',
    { spaceId: projectId },
  );

export const fetchUserProjects = (
  filter?: 'created' | 'shared' | 'all',
  signal?: AbortSignal,
) => contractGet('/api/v1/projects', {
  signal,
  params: filter ? { type: filter } : undefined,
}) as Promise<ProjectListResponse>;

export const fetchArchivedProjects = (signal?: AbortSignal) =>
  contractGetPath<'/api/v1/projects/archived', { projects: Project[] }>(
    '/api/v1/projects/archived',
    {},
    { signal },
  );

export const fetchProjects = (
  signal?: AbortSignal,
) =>
  fetchUserProjects('all', signal);

export function createProjectApi(
  data: CreateProjectInput,
): Promise<ProjectDetailResponse> {
  return contractPost('/api/v1/projects', toCreateProjectPayload(data)) as Promise<ProjectDetailResponse>;
}

export const updateProjectApi = (
  projectId: string,
  data: Partial<UpdateProjectInput>,
) => contractPutPath<'/api/v1/spaces/{spaceId}/project', ProjectDetailResponse>(
  '/api/v1/spaces/{spaceId}/project',
  { spaceId: projectId },
  toUpdateProjectPayload(data),
);

export const setProjectLeadApi = (projectId: string, leadUserId: string) =>
  contractPatchPath<'/api/v1/spaces/{spaceId}/project/lead', ProjectDetailResponse>(
    '/api/v1/spaces/{spaceId}/project/lead',
    { spaceId: projectId },
    { leadUserId },
  );

export const deleteProjectApi = (projectId: string) =>
  contractDeletePath<'/api/v1/spaces/{spaceId}/project', { success: boolean; message?: string }>(
    '/api/v1/spaces/{spaceId}/project',
    { spaceId: projectId },
  );

export const archiveProjectApi = (projectId: string) =>
  contractPatchPath<'/api/v1/spaces/{spaceId}/project/archive', ProjectDetailResponse>(
    '/api/v1/spaces/{spaceId}/project/archive',
    { spaceId: projectId },
    undefined,
  );

export const restoreProjectApi = (projectId: string) =>
  contractPatchPath<'/api/v1/spaces/{spaceId}/project/unarchive', ProjectDetailResponse>(
    '/api/v1/spaces/{spaceId}/project/unarchive',
    { spaceId: projectId },
    undefined,
  );

export const toggleProjectFavoriteApi = (
  projectId: string,
  isFavorite?: boolean,
) => contractPostPath<'/api/v1/spaces/{spaceId}/project/favorite/toggle', { isFavorite: boolean }>(
  '/api/v1/spaces/{spaceId}/project/favorite/toggle',
  { spaceId: projectId },
  isFavorite === undefined ? {} : { isFavorite },
);

export const fetchProjectMembers = (projectId: string) =>
  contractGetPath<'/api/v1/spaces/{spaceId}/members', { members: ProjectMember[] }>(
    '/api/v1/spaces/{spaceId}/members',
    { spaceId: projectId },
  );

export const addProjectMemberApi = (
  projectId: string,
  userId: string,
  role: ProjectRole | string = 'contributor',
) => contractPostPath('/api/v1/spaces/{spaceId}/members', { spaceId: projectId }, { userId, role: role as ProjectRole });

export const updateProjectMemberRoleApi = (
  projectId: string,
  userId: string,
  role: ProjectRole | string,
) => contractPutPath('/api/v1/spaces/{spaceId}/members/{userId}', { spaceId: projectId, userId }, { role: role as ProjectRole });

export const removeProjectMemberApi = (projectId: string, userId: string) =>
  contractDeletePath('/api/v1/spaces/{spaceId}/members/{userId}', { spaceId: projectId, userId });

export const transferOwnershipApi = (projectId: string, newOwnerId: string) =>
  contractPostPath<'/api/v1/spaces/{spaceId}/transfer-ownership', {
    message: string;
    previousOwner: ProjectMember;
    newOwner: ProjectMember;
  }>('/api/v1/spaces/{spaceId}/transfer-ownership', { spaceId: projectId }, { newOwnerId });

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
  contractGetPath<'/api/v1/spaces/{spaceId}/settings/states', ProjectState[]>(
    '/api/v1/spaces/{spaceId}/settings/states', { spaceId: projectId },
  );

export const fetchProjectCurrentState = (projectId: string) =>
  contractGetPath<'/api/v1/spaces/{spaceId}/settings/state', ProjectCurrentStateResponse>(
    '/api/v1/spaces/{spaceId}/settings/state', { spaceId: projectId },
  );

export const transitionProjectStateApi = (projectId: string, stateId: string) =>
  contractPatchPath<'/api/v1/spaces/{spaceId}/settings/state', ProjectCurrentStateResponse>(
    '/api/v1/spaces/{spaceId}/settings/state', { spaceId: projectId }, { stateId },
  );

export const createProjectStateApi = (projectId: string, data: CreateProjectStateInput) =>
  contractPostPath<'/api/v1/spaces/{spaceId}/settings/states', ProjectState>(
    '/api/v1/spaces/{spaceId}/settings/states',
    { spaceId: projectId },
    {
      name: data.name,
      color: data.color ?? '#64748b',
      group: data.group ?? 'unstarted',
      description: data.description,
      sequence: data.sequence ?? 0,
      isDefault: data.isDefault ?? false,
    },
  );

export const updateProjectStateItemApi = (
  projectId: string,
  stateId: string,
  data: UpdateProjectStateItemInput,
) => contractPatchPath<'/api/v1/spaces/{spaceId}/settings/states/{stateId}', ProjectState>(
  '/api/v1/spaces/{spaceId}/settings/states/{stateId}', { spaceId: projectId, stateId }, data,
);

export const reorderProjectStatesApi = (
  projectId: string,
  states: Array<{ id: string; sequence: number; group?: string }>,
) => contractPutPath<'/api/v1/spaces/{spaceId}/settings/states/reorder', ProjectState[]>(
  '/api/v1/spaces/{spaceId}/settings/states/reorder', { spaceId: projectId }, { states },
);

export const resetProjectStatesApi = (projectId: string) =>
  contractPostPath<'/api/v1/spaces/{spaceId}/settings/states/reset', ProjectState[]>(
    '/api/v1/spaces/{spaceId}/settings/states/reset', { spaceId: projectId }, undefined,
  );

export const deleteProjectStateApi = (
  projectId: string,
  stateId: string,
  fallbackStateId?: string,
) => contractDeletePath<
  '/api/v1/spaces/{spaceId}/settings/states/{stateId}',
  { success: boolean; deletedId: string }
>(
  '/api/v1/spaces/{spaceId}/settings/states/{stateId}',
  { spaceId: projectId, stateId },
  undefined,
  { params: fallbackStateId ? { fallbackStateId } : undefined },
);

export const fetchDefaultStatesTemplate = () =>
  contractGet('/api/v1/projects/settings/states/default-template',
  ) as Promise<Array<{ name: string; description: string; color: string; sequence: number; isDefault: boolean }>>;

export const checkProjectIdentifierApi = (identifier?: string, name?: string) => {
  return contractGet('/api/v1/projects/check-identifier', {
    params: { identifier, name },
  }) as Promise<{ available: boolean; identifier: string; suggested: string }>;
};

// ── Trash & Permanent Delete ────────────────────────────────────────

export const fetchTrashedProjects = (signal?: AbortSignal) =>
  contractGet('/api/v1/projects/trash', { signal }) as Promise<Project[]>;

export const restoreTrashedProjectApi = (projectId: string) =>
  contractPostPath<'/api/v1/spaces/{spaceId}/project/restore', { message: string }>(
    '/api/v1/spaces/{spaceId}/project/restore', { spaceId: projectId }, undefined,
  );

export const permanentDeleteProjectApi = (projectId: string) =>
  contractDeletePath<'/api/v1/spaces/{spaceId}/project/permanent', { message: string }>(
    '/api/v1/spaces/{spaceId}/project/permanent', { spaceId: projectId },
  );

// ── Project Labels / Tags API ────────────────────────────────────────────────

export const fetchAssignedProjectLabels = (projectId: string) =>
  contractGetPath<'/api/v1/spaces/{spaceId}/project-labels', ProjectLabelItem[]>(
    '/api/v1/spaces/{spaceId}/project-labels', { spaceId: projectId },
  );

export const assignProjectLabelsApi = (projectId: string, labelIds: string[]) =>
  contractPostPath<'/api/v1/spaces/{spaceId}/project-labels', ProjectLabelItem[]>(
    '/api/v1/spaces/{spaceId}/project-labels', { spaceId: projectId }, { labelIds },
  );

export const removeProjectLabelApi = (projectId: string, labelId: string) =>
  contractDeletePath<'/api/v1/spaces/{spaceId}/project-labels/{labelId}', ProjectLabelItem[]>(
    '/api/v1/spaces/{spaceId}/project-labels/{labelId}', { spaceId: projectId, labelId },
  );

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
