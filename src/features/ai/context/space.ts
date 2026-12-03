'use client';

import { useMemo } from 'react';
import { useSpaceStore } from '@/features/shell/store/space.store';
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
        activeSpace.spaceId === cleanExplicit
          ? activeSpace.spaceName
          : undefined;
      return {
        spaceId: cleanExplicit,
        projectName: matchedName,
        isProject: true,
      };
    }

    if (activeSpace.type === 'project') {
      const resolved = normalizeSpaceId(activeSpace.spaceId);
      if (resolved) {
        return {
          spaceId: resolved,
          projectName: activeSpace.spaceName,
          isProject: true,
        };
      }
    }

    return {
      spaceId: null,
      projectName: undefined,
      isProject: false,
    };
  }, [explicitSpaceId, activeSpace]);
}
