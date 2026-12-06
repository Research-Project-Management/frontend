'use client';

import { useMemo } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { useSpaceStore } from '@/features/shell/store/space.store';

export interface ActiveExperimentsSpace {
  spaceId: string | null;
  isProject: boolean;
  spaceName: string;
  canEdit: boolean;
  isLoading: boolean;
  switchToPersonalSpace: () => void;
}

/**
 * Anti-Corruption Layer (ACL) for Workspace Space, Project RBAC, and Auth Session.
 * Resolves `user.id` for Personal Space and `projectId` for Project Space.
 */
export function useActiveExperimentsSpaceAdapter(propProjectId?: string): ActiveExperimentsSpace {
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const { user, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjectsQuery();

  return useMemo(() => {
    const projectSpaceId =
      propProjectId || (activeSpace.type === 'project' ? activeSpace.spaceId : null);
    const isProject = Boolean(projectSpaceId);
    const matchedProject = projectSpaceId
      ? projects.find((p) => p.id === projectSpaceId)
      : undefined;

    const rawRole = typeof matchedProject?.role === 'string' ? matchedProject.role.toLowerCase() : '';
    const canEdit = isProject
      ? rawRole !== 'reviewer' && rawRole !== 'viewer' && rawRole !== 'revoked'
      : true;

    const resolvedSpaceId = isProject
      ? projectSpaceId
      : user?.id
        ? String(user.id)
        : !isAuthLoading
          ? 'personal'
          : null;

    const spaceName = isProject
      ? matchedProject?.name ||
        (activeSpace.type === 'project' ? activeSpace.spaceName : undefined) ||
        'Project Experiments'
      : 'My Experiments';

    return {
      spaceId: resolvedSpaceId,
      isProject,
      spaceName,
      canEdit,
      isLoading: isProject ? isProjectsLoading && !projectSpaceId : isAuthLoading,
      switchToPersonalSpace: setPersonalSpace,
    };
  }, [
    propProjectId,
    activeSpace,
    projects,
    user?.id,
    isProjectsLoading,
    isAuthLoading,
    setPersonalSpace,
  ]);
}
