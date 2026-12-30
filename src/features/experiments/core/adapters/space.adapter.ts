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
import type { SpaceContext } from '@/shared/types/space.types';

export interface ActiveExperimentsSpace {
  spaceId: string | null;
  spaceType: SpaceContext['spaceType'];
  isProject: boolean;
  spaceName: string;
  canEdit: boolean;
  isLoading: boolean;
  isBootstrapping: boolean;
  switchToPersonalSpace: () => void;
}

/**
 * Anti-Corruption Layer (ACL) for Workspace Space, Project RBAC, Web BFF Bootstrap, and Auth Session.
 * Resolves the canonical `user` scope for Personal Space and `spaceId` for Project Space, and keeps the global
 * `SpaceSwitcher` synchronized when navigating directly to `/spaces/[spaceId]/experiments`
 * or `/experiments`.
 */
export function useActiveExperimentsSpaceAdapter(
  propSpaceId?: string,
  initialRunsLimit?: number,
): ActiveExperimentsSpace {
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const { isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjectsQuery();

  const routeSpaceId = propSpaceId ?? null;

  useWebSpaceBootstrap(propSpaceId);

  const resolvedSpaceId = routeSpaceId
    ? routeSpaceId
    : !isAuthLoading
      ? resolveSpaceId(activeSpace)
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
    () => (routeSpaceId ? projects.find((p) => p.spaceId === routeSpaceId) : undefined),
    [projects, routeSpaceId],
  );

  const activeSpaceType = activeSpace.type;
  const activeProjectSpaceId = activeSpace.type === 'project' ? activeSpace.spaceId : null;
  const activeProjectSpaceName = activeSpace.type === 'project' ? activeSpace.spaceName : null;

  // Keep `/spaces/[spaceId]/experiments` and `/experiments` synchronized with SpaceSwitcher
  useEffect(() => {
    if (!propSpaceId) {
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
    propSpaceId,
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
    if (routeSpaceId) {
      router.replace('/experiments');
    }
  }, [setPersonalSpace, routeSpaceId, router]);

  return useMemo(() => {
    const isProject = Boolean(
      routeSpaceId &&
        (matchedProject ||
          (activeSpace.type === 'project' &&
            activeSpace.spaceId === resolvedSpaceId)),
    );
    const rawRole = typeof matchedProject?.role === 'string' ? matchedProject.role.toLowerCase() : '';
    const canEdit = isProject
      ? Boolean(matchedProject) &&
        rawRole !== 'reviewer' &&
        rawRole !== 'viewer' &&
        rawRole !== 'revoked'
      : true;

    const spaceName = isProject
      ? matchedProject?.name ||
        (activeSpace.type === 'project' && activeSpace.spaceId === routeSpaceId
          ? activeSpace.spaceName
          : undefined) ||
        'Project'
      : 'Personal';

    return {
      spaceId: resolvedSpaceId,
      spaceType: isProject ? 'project' : 'personal',
      isProject,
      spaceName,
      canEdit,
      isLoading: isProject ? isProjectsLoading && !matchedProject : isAuthLoading,
      isBootstrapping,
      switchToPersonalSpace,
    };
  }, [
    routeSpaceId,
    resolvedSpaceId,
    activeSpace,
    matchedProject,
    isProjectsLoading,
    isAuthLoading,
    isBootstrapping,
    switchToPersonalSpace,
  ]);
}
