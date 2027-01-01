'use client';

import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isPersonalSpaceId } from '@/shared/lib/space-scope';
import {
  ProjectService,
  projectKeys,
  fetchUserProjects,
  fetchArchivedProjects,
  fetchTrashedProjects,
  fetchDefaultStatesTemplate,
  checkProjectIdentifierApi,
  type Project,
  type ProjectPermissions,
  type CreateProjectInput,
  type UpdateProjectInput,
  type ProjectMember,
} from '../services/project.service';
import {
  trashProjectKeys,
  useCreateProject,
  useUpdateProject,
  useArchiveProject,
  useRestoreProject,
  useToggleProjectFavorite,
  useDeleteProject,
  useAddProjectMember,
  useUpdateProjectMemberRole,
  useRemoveProjectMember,
} from './project-mutations.hooks';

function resolveProjectPayload(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  if ('project' in raw && raw.project && typeof raw.project === 'object') {
    return raw.project as Project;
  }
  if ('data' in raw && raw.data && typeof raw.data === 'object') {
    return raw.data as Project;
  }
  return 'id' in raw ? (raw as Project) : null;
}

function extractProjectsList(raw: unknown): Project[] {
  if (!raw || typeof raw !== 'object') return [];
  if (Array.isArray(raw)) return raw as Project[];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.projects)) return obj.projects as Project[];
  if (typeof obj.data === 'object' && obj.data !== null) {
    const nested = obj.data as Record<string, unknown>;
    if (Array.isArray(nested.projects)) return nested.projects as Project[];
    if (Array.isArray(nested)) return nested as Project[];
  }
  return [];
}

function extractPlaceholderProject(
  queryClient: ReturnType<typeof useQueryClient>,
  projectId: string,
): { project: Project } | undefined {
  if (!projectId) return undefined;
  const allData = queryClient.getQueryData<unknown>(projectKeys.all());
  const list = extractProjectsList(allData);
  const match = list.find(
    (p) => p.id === projectId || p.identifier === projectId || p.key === projectId,
  );
  return match ? { project: match } : undefined;
}

function extractProjectRole(data: unknown, project: Project | null): string | null {
  if (!data) return null;
  const dataObj = data as Record<string, unknown>;
  const nestedProject = dataObj.project as Record<string, unknown> | undefined;
  return (
    (dataObj.yourRole as string | null | undefined) ||
    (nestedProject?.yourRole as string | null | undefined) ||
    project?.yourRole ||
    null
  );
}

function extractProjectPermissions(
  data: unknown,
  project: Project | null,
): ProjectPermissions | null {
  if (!data) return null;
  const dataObj = data as Record<string, unknown>;
  const nestedProject = dataObj.project as Record<string, unknown> | undefined;
  return (
    (dataObj.permissions as ProjectPermissions | null | undefined) ||
    (nestedProject?.permissions as ProjectPermissions | null | undefined) ||
    project?.permissions ||
    null
  );
}

export interface UseProjectsState {
  readonly projects: Project[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: Error | null;
  readonly total: number;
}

export interface UseProjectsActions {
  refetch: () => Promise<unknown>;
  createProject: (data: CreateProjectInput) => Promise<unknown>;
  updateProject: (data: Partial<UpdateProjectInput> & { projectId: string }) => Promise<unknown>;
  archiveProject: (projectId: string) => Promise<unknown>;
  restoreProject: (projectId: string) => Promise<unknown>;
  toggleFavorite: (projectId: string, isFavorite: boolean) => Promise<unknown>;
  deleteProject: (projectId: string) => Promise<unknown>;
}

export interface UseProjectsReturn {
  state: UseProjectsState;
  actions: UseProjectsActions;
  projects: Project[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

export function useProjectsQuery(): UseProjectsState & { refetch: () => Promise<unknown> } {
  const query = useQuery({
    queryKey: projectKeys.all(),
    queryFn: ({ signal }: { signal?: AbortSignal }) => fetchUserProjects('all', signal),
    staleTime: 60_000,
  });

  const projectsList = useMemo(() => extractProjectsList(query.data), [query.data]);

  return useMemo(
    () => ({
      projects: projectsList,
      isLoading: query.isLoading,
      isError: query.isError,
      error: (query.error as Error) ?? null,
      total: projectsList.length,
      refetch: query.refetch,
    }),
    [projectsList, query.isLoading, query.isError, query.error, query.refetch],
  );
}

export function useProjects(options: { isArchived?: boolean } = {}): UseProjectsReturn {
  const isArchived = options.isArchived === true;
  const query = useQuery({
    queryKey: isArchived ? (['projects', 'archived'] as const) : projectKeys.all(),
    queryFn: ({ signal }: { signal?: AbortSignal }) =>
      isArchived ? fetchArchivedProjects(signal) : fetchUserProjects('all', signal),
    staleTime: 60_000,
  });

  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const archiveMutation = useArchiveProject();
  const restoreMutation = useRestoreProject();
  const toggleFavMutation = useToggleProjectFavorite();
  const deleteMutation = useDeleteProject();

  const projectsList = useMemo(() => extractProjectsList(query.data), [query.data]);

  const state: UseProjectsState = useMemo(
    () => ({
      projects: projectsList,
      isLoading: query.isLoading,
      isError: query.isError,
      error: (query.error as Error) ?? null,
      total: projectsList.length,
    }),
    [projectsList, query.isLoading, query.isError, query.error],
  );

  const createMutAsync = createMutation.mutateAsync;
  const updateMutAsync = updateMutation.mutateAsync;
  const archiveMutAsync = archiveMutation.mutateAsync;
  const restoreMutAsync = restoreMutation.mutateAsync;
  const toggleFavMutAsync = toggleFavMutation.mutateAsync;
  const deleteMutAsync = deleteMutation.mutateAsync;
  const queryRefetch = query.refetch;

  const actions: UseProjectsActions = useMemo(
    () => ({
      refetch: queryRefetch,
      createProject: (data: CreateProjectInput) => createMutAsync(data),
      updateProject: (data: Partial<UpdateProjectInput> & { projectId: string }) =>
        updateMutAsync(data),
      archiveProject: (projectId: string) => archiveMutAsync({ projectId }),
      restoreProject: (projectId: string) => restoreMutAsync({ projectId }),
      toggleFavorite: (projectId: string, isFavorite: boolean) =>
        toggleFavMutAsync({ projectId, isFavorite }),
      deleteProject: (projectId: string) => deleteMutAsync({ projectId }),
    }),
    [
      queryRefetch,
      createMutAsync,
      updateMutAsync,
      archiveMutAsync,
      restoreMutAsync,
      toggleFavMutAsync,
      deleteMutAsync,
    ],
  );

  return useMemo(
    () => ({
      state,
      actions,
      projects: projectsList,
      isLoading: query.isLoading,
      isError: query.isError,
      error: (query.error as Error) ?? null,
      refetch: query.refetch,
    }),
    [state, actions, projectsList, query.isLoading, query.isError, query.error, query.refetch],
  );
}

export const useWorkspaceProjects = useProjects;

export interface UseProjectState {
  readonly project: Project | null;
  readonly yourRole: string | null;
  readonly permissions: ProjectPermissions | null;
  readonly raw: { project: Project } | Project | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
}

export interface UseProjectActions {
  refetch: () => Promise<unknown>;
  update: (data: Partial<UpdateProjectInput>) => Promise<unknown>;
  archive: () => Promise<unknown>;
  restore: () => Promise<unknown>;
  toggleFavorite: (isFavorite: boolean) => Promise<unknown>;
  delete: () => Promise<unknown>;
  addMember: (userId: string, role?: string) => Promise<unknown>;
  updateMemberRole: (userId: string, role: string) => Promise<unknown>;
  removeMember: (userId: string) => Promise<unknown>;
}

export interface UseProjectReturn {
  state: UseProjectState;
  actions: UseProjectActions;
  project: Project | null;
  yourRole: string | null;
  permissions: ProjectPermissions | null;
  data?: { project: Project } | Project;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
}

export function useProjectQuery(
  projectId: string,
  options?: { enabled?: boolean },
): UseProjectState & { data?: { project: Project } | Project; refetch: () => Promise<unknown> } {
  const queryClient = useQueryClient();
  const isPersonalSpace = isPersonalSpaceId(projectId);
  const query = useQuery<{ project: Project } | Project>({
    queryKey: projectKeys.byId(projectId),
    queryFn: () => ProjectService.getById(projectId),
    enabled: (options?.enabled ?? true) && !!projectId && !isPersonalSpace,
    staleTime: 2 * 60_000,
    placeholderData: () => (isPersonalSpace ? undefined : extractPlaceholderProject(queryClient, projectId)),
  });

  const project = useMemo(() => resolveProjectPayload(query.data), [query.data]);
  const yourRole = useMemo(() => extractProjectRole(query.data, project), [query.data, project]);
  const permissions = useMemo(
    () => extractProjectPermissions(query.data, project),
    [query.data, project],
  );

  return useMemo(
    () => ({
      project,
      yourRole,
      permissions,
      raw: query.data,
      data: query.data,
      isLoading: query.isLoading,
      isError: query.isError,
      refetch: query.refetch,
    }),
    [project, yourRole, permissions, query.data, query.isLoading, query.isError, query.refetch],
  );
}

export function useProject(
  projectId: string,
  options?: { enabled?: boolean },
): UseProjectReturn {
  const projectQuery = useProjectQuery(projectId, options);
  const updateMutation = useUpdateProject();
  const archiveMutation = useArchiveProject();
  const restoreMutation = useRestoreProject();
  const toggleFavMutation = useToggleProjectFavorite();
  const deleteMutation = useDeleteProject();
  const addMemberMutation = useAddProjectMember();
  const updateRoleMutation = useUpdateProjectMemberRole();
  const removeMemberMutation = useRemoveProjectMember();

  const state: UseProjectState = useMemo(
    () => ({
      project: projectQuery.project,
      yourRole: projectQuery.yourRole,
      permissions: projectQuery.permissions,
      raw: projectQuery.raw,
      isLoading: projectQuery.isLoading,
      isError: projectQuery.isError,
    }),
    [
      projectQuery.project,
      projectQuery.yourRole,
      projectQuery.permissions,
      projectQuery.raw,
      projectQuery.isLoading,
      projectQuery.isError,
    ],
  );

  const updateMutAsync = updateMutation.mutateAsync;
  const archiveMutAsync = archiveMutation.mutateAsync;
  const restoreMutAsync = restoreMutation.mutateAsync;
  const toggleFavMutAsync = toggleFavMutation.mutateAsync;
  const deleteMutAsync = deleteMutation.mutateAsync;
  const addMemberMutAsync = addMemberMutation.mutateAsync;
  const updateRoleMutAsync = updateRoleMutation.mutateAsync;
  const removeMemberMutAsync = removeMemberMutation.mutateAsync;
  const projectQueryRefetch = projectQuery.refetch;

  const actions: UseProjectActions = useMemo(
    () => ({
      refetch: projectQueryRefetch,
      update: (data: Partial<UpdateProjectInput>) => updateMutAsync({ projectId, ...data }),
      archive: () => archiveMutAsync({ projectId }),
      restore: () => restoreMutAsync({ projectId }),
      toggleFavorite: (isFavorite: boolean) => toggleFavMutAsync({ projectId, isFavorite }),
      delete: () => deleteMutAsync({ projectId }),
      addMember: (userId: string, role?: string) => addMemberMutAsync({ projectId, userId, role }),
      updateMemberRole: (userId: string, role: string) =>
        updateRoleMutAsync({ projectId, userId, role }),
      removeMember: (userId: string) => removeMemberMutAsync({ projectId, userId }),
    }),
    [
      projectId,
      projectQueryRefetch,
      updateMutAsync,
      archiveMutAsync,
      restoreMutAsync,
      toggleFavMutAsync,
      deleteMutAsync,
      addMemberMutAsync,
      updateRoleMutAsync,
      removeMemberMutAsync,
    ],
  );

  return useMemo(
    () => ({
      state,
      actions,
      project: state.project,
      yourRole: state.yourRole,
      permissions: state.permissions,
      data: projectQuery.data,
      isLoading: projectQuery.isLoading,
      isError: projectQuery.isError,
      refetch: projectQuery.refetch,
    }),
    [state, actions, projectQuery.data, projectQuery.isLoading, projectQuery.isError, projectQuery.refetch],
  );
}

export const useProjectDetails = useProject;

export interface UseProjectMembersState {
  readonly members: ProjectMember[];
  readonly isLoading: boolean;
  readonly isError: boolean;
}

export interface UseProjectMembersActions {
  refetch: () => Promise<unknown>;
  addMember: (userId: string, role?: string) => Promise<unknown>;
  updateMemberRole: (userId: string, role: string) => Promise<unknown>;
  removeMember: (userId: string) => Promise<unknown>;
}

export interface UseProjectMembersReturn {
  state: UseProjectMembersState;
  actions: UseProjectMembersActions;
  members: ProjectMember[];
  data: ProjectMember[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
}

export function useProjectMembers(projectId: string): UseProjectMembersReturn {
  const query = useQuery({
    queryKey: projectKeys.members(projectId),
    queryFn: async () => {
      const res = await ProjectService.getMembers(projectId);
      return res.members || [];
    },
    enabled: Boolean(projectId) && !isPersonalSpaceId(projectId),
  });

  const addMemberMutation = useAddProjectMember();
  const updateRoleMutation = useUpdateProjectMemberRole();
  const removeMemberMutation = useRemoveProjectMember();
  const members = useMemo(() => query.data || [], [query.data]);

  const state: UseProjectMembersState = useMemo(
    () => ({
      members,
      isLoading: query.isLoading,
      isError: query.isError,
    }),
    [members, query.isLoading, query.isError],
  );

  const memberAddMutAsync = addMemberMutation.mutateAsync;
  const memberRoleMutAsync = updateRoleMutation.mutateAsync;
  const memberRemoveMutAsync = removeMemberMutation.mutateAsync;
  const memberQueryRefetch = query.refetch;

  const actions: UseProjectMembersActions = useMemo(
    () => ({
      refetch: memberQueryRefetch,
      addMember: (userId: string, role?: string) => memberAddMutAsync({ projectId, userId, role }),
      updateMemberRole: (userId: string, role: string) =>
        memberRoleMutAsync({ projectId, userId, role }),
      removeMember: (userId: string) => memberRemoveMutAsync({ projectId, userId }),
    }),
    [projectId, memberQueryRefetch, memberAddMutAsync, memberRoleMutAsync, memberRemoveMutAsync],
  );

  return useMemo(
    () => ({
      state,
      actions,
      members,
      data: members,
      isLoading: query.isLoading,
      isError: query.isError,
      refetch: query.refetch,
    }),
    [state, actions, members, query.isLoading, query.isError, query.refetch],
  );
}

export const useTrashedProjects = () => {
  const query = useQuery({
    queryKey: trashProjectKeys.all(),
    queryFn: ({ signal }) => fetchTrashedProjects(signal),
    staleTime: 30_000,
  });

  const projects = Array.isArray(query.data)
    ? query.data
    : ((query.data as { projects?: Project[] } | undefined)?.projects ?? []);
  return {
    projects,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useArchivedProjects = () => {
  const query = useQuery({
    queryKey: ['projects', 'archived'] as const,
    queryFn: ({ signal }) => fetchArchivedProjects(signal),
    staleTime: 30_000,
  });

  return {
    projects: query.data?.projects ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error as Error | null,
    refetch: query.refetch,
  };
};

export const useDefaultStatesTemplate = () => {
  return useQuery({
    queryKey: ['projects', 'states', 'default-template'],
    queryFn: fetchDefaultStatesTemplate,
    staleTime: 1000 * 60 * 60,
  });
};

export const useCheckProjectIdentifier = (
  identifier?: string,
  name?: string,
  enabled = true,
) => {
  return useQuery({
    queryKey: ['projects', 'check-identifier', identifier, name],
    queryFn: () => checkProjectIdentifierApi(identifier, name),
    enabled: enabled && (Boolean(identifier) || Boolean(name)),
    staleTime: 5000,
  });
};

export const useAssignedProjectLabels = (projectId: string, enabled = true) => {
  return useQuery({
    queryKey: projectKeys.projectLabels(projectId),
    queryFn: () => ProjectService.getProjectLabels(projectId),
    enabled: enabled && Boolean(projectId),
    staleTime: 30_000,
  });
};
