'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ProjectService,
  projectKeys,
  restoreTrashedProjectApi,
  permanentDeleteProjectApi,
  type Project,
  type CreateProjectInput,
  type UpdateProjectInput,
  type ProjectMember,
  type ProjectLabelItem,
} from '../services/project.service';

export const trashProjectKeys = {
  all: () => ['projects', 'trash'] as const,
};

export interface ProjectCacheEntry {
  isArchived?: boolean;
  isFavorite?: boolean;
  project?: {
    isArchived?: boolean;
    isFavorite?: boolean;
    members?: ProjectMember[];
    [key: string]: unknown;
  };
  members?: ProjectMember[];
  [key: string]: unknown;
}

export interface CreateProjectVariables extends CreateProjectInput {}

export interface UpdateProjectVariables extends Partial<UpdateProjectInput> {
  projectId: string;
}

export interface ProjectIdVariables {
  projectId: string;
}

export interface ToggleProjectFavoriteVariables {
  projectId: string;
  isFavorite: boolean;
}

export interface AddProjectMemberVariables {
  projectId: string;
  userId: string;
  role?: string;
}

export interface UpdateProjectMemberRoleVariables {
  projectId: string;
  userId: string;
  newRole?: string;
  role?: string;
}

export interface RemoveProjectMemberVariables {
  projectId: string;
  userId: string;
}

export interface TransferProjectOwnershipVariables {
  projectId: string;
  newOwnerId: string;
}

export interface SetProjectLeadVariables {
  projectId: string;
  leadUserId: string;
}

export interface ProjectMutationContext {
  previousProject?: unknown;
  previousOverview?: unknown;
  previousProjects?: unknown;
}

function updateProjectListFavorite(
  old: unknown,
  projectId: string,
  isFavorite: boolean,
): unknown {
  const toggleItem = (p: Project) => (p.id === projectId ? { ...p, isFavorite } : p);
  if (Array.isArray(old)) {
    return (old as Project[]).map(toggleItem);
  }
  if (old && typeof old === 'object') {
    const obj = old as Record<string, unknown>;
    if (Array.isArray(obj.projects)) {
      return { ...obj, projects: (obj.projects as Project[]).map(toggleItem) };
    }
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.projects)) {
        return { ...obj, data: { ...inner, projects: (inner.projects as Project[]).map(toggleItem) } };
      }
    }
  }
  return old;
}

function updateProjectArchiveEntry(
  old: ProjectCacheEntry | undefined,
  isArchived: boolean,
): ProjectCacheEntry | undefined {
  if (!old) return old;
  return {
    ...old,
    isArchived,
    project: old.project ? { ...old.project, isArchived } : undefined,
  };
}

function useProjectArchiveMutation(config: {
  isArchived: boolean;
  mutationFn: (projectId: string) => Promise<unknown>;
  successMessage: string;
  successToastId: string;
  errorFallback: string;
  errorToastId: string;
}) {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ProjectIdVariables, ProjectMutationContext>({
    mutationFn: ({ projectId }: ProjectIdVariables) => config.mutationFn(projectId),
    onMutate: async ({ projectId }: ProjectIdVariables): Promise<ProjectMutationContext> => {
      await queryClient.cancelQueries({ queryKey: projectKeys.all() });
      await queryClient.cancelQueries({ queryKey: projectKeys.byId(projectId) });
      const previousProject = queryClient.getQueryData(projectKeys.byId(projectId));
      queryClient.setQueryData(
        projectKeys.byId(projectId),
        (old: ProjectCacheEntry | undefined) => updateProjectArchiveEntry(old, config.isArchived),
      );
      return { previousProject };
    },
    onSuccess: () => {
      toast.success(config.successMessage, { id: config.successToastId });
    },
    onError: (error: Error, { projectId }: ProjectIdVariables, context?: ProjectMutationContext) => {
      if (context?.previousProject) {
        queryClient.setQueryData(projectKeys.byId(projectId), context.previousProject);
      }
      toast.error(error.message || config.errorFallback, { id: config.errorToastId });
    },
    onSettled: (_data: unknown, _error: Error | null, variables?: ProjectIdVariables) => {
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      queryClient.invalidateQueries({ queryKey: ['projects', 'archived'] });
      if (variables?.projectId) {
        queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      }
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
    },
  });
}

function useMemberOptimisticMutation<TVariables extends { projectId: string }>(config: {
  mutationFn: (variables: TVariables) => Promise<unknown>;
  updateMembers: (members: ProjectMember[], variables: TVariables) => ProjectMember[];
  errorFallback: string;
}) {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, TVariables, ProjectMutationContext>({
    mutationFn: config.mutationFn,
    onMutate: async (variables: TVariables): Promise<ProjectMutationContext> => {
      const { projectId } = variables;
      await queryClient.cancelQueries({ queryKey: projectKeys.byId(projectId) });
      const previousProject = queryClient.getQueryData(projectKeys.byId(projectId));
      queryClient.setQueryData(projectKeys.byId(projectId), (old: ProjectCacheEntry | undefined) => {
        if (!old) return old;
        const baseMembers = old.project ? (old.project.members || []) : (old.members || []);
        const nextMembers = config.updateMembers(baseMembers, variables);
        return {
          ...old,
          project: old.project
            ? { ...old.project, members: nextMembers }
            : { ...old, members: nextMembers },
        };
      });
      return { previousProject };
    },
    onError: (error: Error, variables: TVariables, context?: ProjectMutationContext) => {
      if (context?.previousProject) {
        queryClient.setQueryData(projectKeys.byId(variables.projectId), context.previousProject);
      }
      toast.error(error.message || config.errorFallback, { id: 'p-member-error' });
    },
    onSettled: (_data: unknown, _error: Error | null, variables?: TVariables) => {
      if (variables?.projectId) {
        queryClient.invalidateQueries({ queryKey: projectKeys.overview(variables.projectId) });
        queryClient.invalidateQueries({ queryKey: projectKeys.members(variables.projectId) });
        queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      }
    },
  });
}

export const useCreateProject = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, CreateProjectVariables>({
    mutationFn: (data: CreateProjectVariables) => ProjectService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
      toast.success('Project created successfully', { id: 'project-create-success' });
    },
    onError: (error: Error) => {
      toast.error(error?.message || 'Failed to create project', { id: 'project-create-error' });
    },
  });
};

export const useUpdateProject = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, UpdateProjectVariables, ProjectMutationContext>({
    mutationFn: ({ projectId, ...data }: UpdateProjectVariables) =>
      ProjectService.update(projectId, data),
    onMutate: async (newProject: UpdateProjectVariables): Promise<ProjectMutationContext> => {
      await queryClient.cancelQueries({ queryKey: projectKeys.byId(newProject.projectId) });
      await queryClient.cancelQueries({ queryKey: projectKeys.overview(newProject.projectId) });
      const previousProject = queryClient.getQueryData(projectKeys.byId(newProject.projectId));
      const previousOverview = queryClient.getQueryData(projectKeys.overview(newProject.projectId));

      if (previousProject) {
        queryClient.setQueryData(projectKeys.byId(newProject.projectId), (old: ProjectCacheEntry | undefined) => ({
          ...old,
          ...newProject,
          project: old?.project ? { ...old.project, ...newProject } : undefined,
        }));
      }
      if (previousOverview) {
        queryClient.setQueryData(projectKeys.overview(newProject.projectId), (old: ProjectCacheEntry | undefined) => ({
          ...old,
          project: { ...(old?.project || {}), ...newProject },
        }));
      }
      return { previousProject, previousOverview };
    },
    onError: (error: Error, newProject: UpdateProjectVariables, context?: ProjectMutationContext) => {
      if (context?.previousProject) {
        queryClient.setQueryData(projectKeys.byId(newProject.projectId), context.previousProject);
      }
      if (context?.previousOverview) {
        queryClient.setQueryData(projectKeys.overview(newProject.projectId), context.previousOverview);
      }
      toast.error(error.message || 'Failed to update project', { id: 'project-error' });
    },
    onSettled: (_data: unknown, _error: Error | null, variables?: UpdateProjectVariables) => {
      if (variables?.projectId) {
        queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
        queryClient.invalidateQueries({ queryKey: projectKeys.overview(variables.projectId) });
        queryClient.invalidateQueries({ queryKey: projectKeys.header(variables.projectId) });
      }
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
    },
  });
};

export const useArchiveProject = () =>
  useProjectArchiveMutation({
    isArchived: true,
    mutationFn: (projectId) => ProjectService.archive(projectId),
    successMessage: 'Project archived successfully',
    successToastId: 'project-archive-success',
    errorFallback: 'Failed to archive project',
    errorToastId: 'project-archive-error',
  });

export const useRestoreProject = () =>
  useProjectArchiveMutation({
    isArchived: false,
    mutationFn: (projectId) => ProjectService.restore(projectId),
    successMessage: 'Project restored',
    successToastId: 'project-restore-success',
    errorFallback: 'Failed to restore project',
    errorToastId: 'project-restore-error',
  });

export const useToggleProjectFavorite = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ToggleProjectFavoriteVariables, ProjectMutationContext>({
    mutationFn: ({ projectId, isFavorite }: ToggleProjectFavoriteVariables) =>
      ProjectService.toggleFavorite(projectId, isFavorite),
    onMutate: async ({ projectId, isFavorite }: ToggleProjectFavoriteVariables): Promise<ProjectMutationContext> => {
      await queryClient.cancelQueries({ queryKey: projectKeys.all() });
      await queryClient.cancelQueries({ queryKey: projectKeys.byId(projectId) });
      const previousProject = queryClient.getQueryData(projectKeys.byId(projectId));
      const previousProjects = queryClient.getQueryData(projectKeys.all());

      queryClient.setQueryData(projectKeys.byId(projectId), (old: ProjectCacheEntry | undefined) => {
        if (!old) return old;
        return {
          ...old,
          isFavorite,
          project: old.project ? { ...old.project, isFavorite } : undefined,
        };
      });
      queryClient.setQueryData(projectKeys.all(), (old: unknown) =>
        updateProjectListFavorite(old, projectId, isFavorite),
      );

      return { previousProject, previousProjects };
    },
    onError: (error: Error, { projectId }: ToggleProjectFavoriteVariables, context?: ProjectMutationContext) => {
      if (context?.previousProject) {
        queryClient.setQueryData(projectKeys.byId(projectId), context.previousProject);
      }
      if (context?.previousProjects !== undefined) {
        queryClient.setQueryData(projectKeys.all(), context.previousProjects);
      }
      toast.error(error.message || 'Failed to update favorite', { id: 'project-favorite-error' });
    },
    onSettled: (_data: unknown, _error: Error | null, variables?: ToggleProjectFavoriteVariables) => {
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      if (variables?.projectId) {
        queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      }
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
    },
  });
};

export const useDeleteProject = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ProjectIdVariables>({
    mutationFn: ({ projectId }: ProjectIdVariables) => ProjectService.delete(projectId),
    onSuccess: (_data: unknown, variables: ProjectIdVariables) => {
      queryClient.removeQueries({ queryKey: projectKeys.byId(variables.projectId) });
      queryClient.removeQueries({ queryKey: projectKeys.overview(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      queryClient.invalidateQueries({ queryKey: trashProjectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
      queryClient.invalidateQueries({ queryKey: projectKeys.header(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: ['workspace'] });
      toast.success('Project moved to trash', { id: 'project-action' });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to delete project', { id: 'project-error' });
    },
  });
};

export const useAddProjectMember = () =>
  useMemberOptimisticMutation<AddProjectMemberVariables>({
    mutationFn: ({ projectId, userId, role }) => ProjectService.addMember(projectId, userId, role),
    updateMembers: (members, { userId, role }) => [
      ...members,
      {
        userId,
        user: { id: userId, name: 'Adding...', email: undefined, avatar: undefined },
        role: role || 'contributor',
        joinedAt: new Date().toISOString(),
      },
    ],
    errorFallback: 'Failed to add member',
  });

export const useUpdateProjectMemberRole = () =>
  useMemberOptimisticMutation<UpdateProjectMemberRoleVariables>({
    mutationFn: ({ projectId, userId, newRole, role }) =>
      ProjectService.updateMemberRole(projectId, userId, role || newRole || 'contributor'),
    updateMembers: (members, { userId, newRole, role }) => {
      const targetRole = role || newRole;
      return members.map((m) =>
        m.user?.id === userId || m.userId === userId ? { ...m, role: targetRole ?? m.role } : m,
      );
    },
    errorFallback: 'Failed to update member role',
  });

export const useRemoveProjectMember = () =>
  useMemberOptimisticMutation<RemoveProjectMemberVariables>({
    mutationFn: ({ projectId, userId }) => ProjectService.removeMember(projectId, userId),
    updateMembers: (members, { userId }) =>
      members.filter((m) => m.user?.id !== userId && m.userId !== userId),
    errorFallback: 'Failed to remove member',
  });

export const useTransferProjectOwnership = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, TransferProjectOwnershipVariables>({
    mutationFn: ({ projectId, newOwnerId }: TransferProjectOwnershipVariables) =>
      ProjectService.transferOwnership(projectId, newOwnerId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: projectKeys.overview(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.members(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      toast.success('Project ownership transferred successfully', { id: 'p-transfer-owner' });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to transfer project ownership', { id: 'p-transfer-owner-error' });
    },
  });
};

export const useSetProjectLead = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, SetProjectLeadVariables>({
    mutationFn: ({ projectId, leadUserId }) =>
      ProjectService.setLead(projectId, leadUserId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: projectKeys.overview(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.members(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      toast.success('Project lead updated', { id: 'p-set-lead' });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to update project lead', {
        id: 'p-set-lead-error',
      });
    },
  });
};

export const useRestoreTrashedProject = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ProjectIdVariables>({
    mutationFn: ({ projectId }: ProjectIdVariables) => restoreTrashedProjectApi(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: trashProjectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.projectsHeader() });
      toast.success('Project restored from trash', { id: 'project-restore-trash-success' });
    },
    onError: (error: Error) => {
      toast.error(error?.message || 'Failed to restore project from trash', {
        id: 'project-restore-trash-error',
      });
    },
  });
};

export const usePermanentDeleteProject = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, ProjectIdVariables>({
    mutationFn: ({ projectId }: ProjectIdVariables) => permanentDeleteProjectApi(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: trashProjectKeys.all() });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      toast.success('Project permanently deleted', { id: 'project-permanent-delete-success' });
    },
    onError: (error: Error) => {
      toast.error(error?.message || 'Failed to permanently delete project', {
        id: 'project-permanent-delete-error',
      });
    },
  });
};

export interface SyncProjectLabelsVariables {
  projectId: string;
  labelIds: string[];
}

export const useSyncProjectLabels = () => {
  const queryClient = useQueryClient();
  return useMutation<ProjectLabelItem[], Error, SyncProjectLabelsVariables>({
    mutationFn: ({ projectId, labelIds }: SyncProjectLabelsVariables) =>
      ProjectService.assignProjectLabels(projectId, labelIds),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: projectKeys.projectLabels(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.byId(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.overview(variables.projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.all() });
      toast.success('Project tags updated', { id: 'project-labels-sync' });
    },
    onError: (error: Error) => {
      toast.error(error?.message || 'Failed to update project tags', {
        id: 'project-labels-sync-error',
      });
    },
  });
};
