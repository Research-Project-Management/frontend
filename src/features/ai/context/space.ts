'use client';

import { useMemo } from 'react';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { resolveNullableSpaceId } from '@/features/shell/lib/space-id';
import { normalizeSpaceId } from '../transport/flux';

export interface ActiveAiSpace {
  spaceId: string | null;
  projectName?: string;
  isProject: boolean;
}

export function useActiveAiSpace(explicitSpaceId?: string | null): ActiveAiSpace {
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  return useMemo(() => {
    const cleanExplicit = normalizeSpaceId(explicitSpaceId);
    if (cleanExplicit) {
      const matchedName =
        activeSpace.type === 'project' && activeSpace.spaceId === cleanExplicit
          ? activeSpace.spaceName
          : undefined;
      return {
        spaceId: cleanExplicit,
        projectName: matchedName,
        isProject: true,
      };
    }

    const projectSpaceId = resolveNullableSpaceId(activeSpace);
    if (projectSpaceId) {
      return {
        spaceId: projectSpaceId,
        projectName: activeSpace.type === 'project' ? activeSpace.spaceName : undefined,
        isProject: true,
      };
    }

    return {
      spaceId: null,
      projectName: undefined,
      isProject: false,
    };
  }, [explicitSpaceId, activeSpace]);
}
