'use client';

import { useMemo } from 'react';
import { useSpaceStore } from '@/features/shell/store/space.store';
import type { ActiveSpace } from '@/features/shell/store/space.store';
import { resolveNullableSpaceId } from '@/features/shell/lib/space-id';
import { isProjectSpaceId, resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import { normalizeSpaceId } from '../transport/flux';
import type { SpaceType } from '@/shared/types/space.types';

export interface ActiveAiSpace {
  spaceId: string;
  spaceType: SpaceType;
  projectName?: string;
  isProject: boolean;
}

export function resolveActiveAiSpace(
  activeSpace: ActiveSpace,
  explicitSpaceId?: string | null,
): ActiveAiSpace {
  const cleanExplicit = normalizeSpaceId(explicitSpaceId);
  if (cleanExplicit) {
    const isProject = isProjectSpaceId(cleanExplicit);
    const matchesActiveProject =
      activeSpace.type === 'project' && activeSpace.spaceId === cleanExplicit;
    return {
      spaceId: resolveCanonicalSpaceId(cleanExplicit),
      spaceType: isProject ? 'project' : 'personal',
      projectName: matchesActiveProject ? activeSpace.spaceName : undefined,
      isProject,
    };
  }

  const projectSpaceId =
    activeSpace.type === 'project' ? resolveNullableSpaceId(activeSpace) : null;
  if (projectSpaceId) {
    return {
      spaceId: resolveCanonicalSpaceId(projectSpaceId),
      spaceType: 'project',
      projectName: activeSpace.type === 'project' ? activeSpace.spaceName : undefined,
      isProject: true,
    };
  }

  return {
    spaceId: resolveCanonicalSpaceId(null),
    spaceType: 'personal',
    projectName: undefined,
    isProject: false,
  };
}

export function useActiveAiSpace(explicitSpaceId?: string | null): ActiveAiSpace {
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  return useMemo(() => resolveActiveAiSpace(activeSpace, explicitSpaceId), [
    explicitSpaceId,
    activeSpace,
  ]);
}
