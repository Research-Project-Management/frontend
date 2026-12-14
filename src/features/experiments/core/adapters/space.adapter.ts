'use client';

import { useEffect, useMemo } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { useWebProjectBootstrap } from '@/features/shell/hooks/use-web-bff';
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
 * Anti-Corruption Layer (ACL) for Workspace Space, Project RBAC, Web BFF Bootstrap, and Auth Session.
 * Resolves `user.id` for Personal Space and `projectId` for Project Space, and keeps the global
 * `SpaceSwitcher` synchronized when navigating directly to `/projects/[projectId]/experiments`
 * or `/experiments`.
 */
export function useActiveExperimentsSpaceAdapter(propProjectId?: string): ActiveExperimentsSpace {
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const { user, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjectsQuery();

  const projectSpaceId = propProjectId ?? null;

  useWebProjectBootstrap(propProjectId);

  const matchedProject = useMemo(
    () => (projectSpaceId ? projects.find((p) => p.id === projectSpaceId) : undefined),
    [projects, projectSpaceId],
  );

  const activeSpaceType = activeSpace.type;
  const activeProjectSpaceId = activeSpace.type === 'project' ? activeSpace.spaceId : null;
  const activeProjectSpaceName = activeSpace.type === 'project' ? activeSpace.spaceName : null;

  // Keep `/projects/[projectId]/experiments` and `/experiments` synchronized with SpaceSwitcher
  useEffect(() => {
    if (!propProjectId) {
      if (activeSpaceType === 'project') {
        setPersonalSpace();
      }
      return;
    }
    if (
      activeSpaceType !== 'project' ||
      activeProjectSpaceId !== propProjectId ||
      (matchedProject?.name && activeProjectSpaceName !== matchedProject.name)
    ) {
      setProjectSpace({
        id: propProjectId,
        name: matchedProject?.name,
        avatar: matchedProject?.avatar ?? null,
      });
    }
  }, [
    propProjectId,
    activeSpaceType,
    activeProjectSpaceId,
    activeProjectSpaceName,
    matchedProject?.name,
    matchedProject?.avatar,
    setPersonalSpace,
    setProjectSpace,
  ]);

  return useMemo(() => {
    const isProject = Boolean(projectSpaceId);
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
        (activeSpace.type === 'project' && activeSpace.spaceId === projectSpaceId
          ? activeSpace.spaceName
          : undefined) ||
        'Project'
      : 'Personal';

    return {
      spaceId: resolvedSpaceId,
      isProject,
      spaceName,
      canEdit,
      isLoading: isProject ? isProjectsLoading && !projectSpaceId : isAuthLoading,
      switchToPersonalSpace: setPersonalSpace,
    };
  }, [
    projectSpaceId,
    activeSpace,
    matchedProject,
    user?.id,
    isProjectsLoading,
    isAuthLoading,
    setPersonalSpace,
  ]);
}
