'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import {
  useWebExperimentsBootstrap,
  useWebSpaceBootstrap,
} from '@/features/shell/hooks/use-web-bff';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { resolveSpaceId } from '@/features/shell/lib/space-id';

export interface ActiveExperimentsSpace {
  spaceId: string | null;
  isProject: boolean;
  spaceName: string;
  canEdit: boolean;
  isLoading: boolean;
  isBootstrapping: boolean;
  switchToPersonalSpace: () => void;
}

/**
 * Anti-Corruption Layer (ACL) for Workspace Space, Project RBAC, Web BFF Bootstrap, and Auth Session.
 * Resolves `user.id` for Personal Space and `projectId` for Project Space, and keeps the global
 * `SpaceSwitcher` synchronized when navigating directly to `/spaces/[projectId]/experiments`
 * or `/experiments`.
 */
export function useActiveExperimentsSpaceAdapter(
  propProjectId?: string,
  initialRunsLimit?: number,
): ActiveExperimentsSpace {
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const { user, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjectsQuery();

  const projectSpaceId = propProjectId ?? null;

  useWebSpaceBootstrap(propProjectId);

  const resolvedSpaceId = projectSpaceId
    ? projectSpaceId
    : user?.id
      ? String(user.id)
      : !isAuthLoading
        ? resolveSpaceId(activeSpace) || null
        : null;

  const expBootstrap = useWebExperimentsBootstrap(resolvedSpaceId, {
    limit: initialRunsLimit,
    enabled: Boolean(resolvedSpaceId),
  });
  const isBootstrapping =
    Boolean(resolvedSpaceId) &&
    expBootstrap.fetchStatus === 'fetching' &&
    !expBootstrap.isFetched;

  const matchedProject = useMemo(
    () => (projectSpaceId ? projects.find((p) => p.id === projectSpaceId) : undefined),
    [projects, projectSpaceId],
  );

  const activeSpaceType = activeSpace.type;
  const activeProjectSpaceId = activeSpace.type === 'project' ? activeSpace.spaceId : null;
  const activeProjectSpaceName = activeSpace.type === 'project' ? activeSpace.spaceName : null;

  // Keep `/spaces/[projectId]/experiments` and `/experiments` synchronized with SpaceSwitcher
  useEffect(() => {
    if (!propProjectId) {
      if (activeSpaceType === 'project') {
        setPersonalSpace();
      }
      return;
    }
    if (
      matchedProject?.spaceId &&
      (activeSpaceType !== 'project' ||
        activeProjectSpaceId !== matchedProject.spaceId ||
        (matchedProject.name && activeProjectSpaceName !== matchedProject.name))
    ) {
      setProjectSpace({
        spaceId: matchedProject.spaceId,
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
    matchedProject?.spaceId,
    matchedProject?.avatar,
    setPersonalSpace,
    setProjectSpace,
  ]);

  const switchToPersonalSpace = useCallback(() => {
    setPersonalSpace();
    if (projectSpaceId) {
      router.replace('/experiments');
    }
  }, [setPersonalSpace, projectSpaceId, router]);

  return useMemo(() => {
    const isProject = Boolean(projectSpaceId);
    const rawRole = typeof matchedProject?.role === 'string' ? matchedProject.role.toLowerCase() : '';
    const canEdit = isProject
      ? Boolean(matchedProject) &&
        rawRole !== 'reviewer' &&
        rawRole !== 'viewer' &&
        rawRole !== 'revoked'
      : true;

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
      isLoading: isProject ? isProjectsLoading && !matchedProject : isAuthLoading,
      isBootstrapping,
      switchToPersonalSpace,
    };
  }, [
    projectSpaceId,
    resolvedSpaceId,
    activeSpace,
    matchedProject,
    isProjectsLoading,
    isAuthLoading,
    isBootstrapping,
    switchToPersonalSpace,
  ]);
}
