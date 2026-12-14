'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { isPersonalSpaceId } from '../lib/space-id';

export type SpaceType = 'personal' | 'project';

export type ActiveSpace =
  | {
      type: 'personal';
      spaceId: null;
    }
  | {
      type: 'project';
      spaceId: string;
      spaceName?: string;
      spaceAvatar?: string | null;
    };

interface SpaceState {
  activeSpace: ActiveSpace;
  setPersonalSpace: () => void;
  setProjectSpace: (space: {
    id: string;
    name?: string;
    avatar?: string | null;
  }) => void;
  validateOrHealSpace: (validSpaces: Array<{ id: string }>) => void;
}

const DEFAULT_PERSONAL_SPACE: ActiveSpace = {
  type: 'personal',
  spaceId: null,
};

function removeLegacyActiveProjectKey(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_PROJECT_ID);
  } catch (_err) {
    // Ignore restricted/private-mode storage removal errors.
  }
}

export const useSpaceStore = create<SpaceState>()(
  persist(
    (set) => ({
      activeSpace: DEFAULT_PERSONAL_SPACE,

      setPersonalSpace: () => {
        removeLegacyActiveProjectKey();
        set({
          activeSpace: DEFAULT_PERSONAL_SPACE,
        });
      },

      setProjectSpace: (space) => {
        if (isPersonalSpaceId(space.id)) {
          removeLegacyActiveProjectKey();
          set({
            activeSpace: DEFAULT_PERSONAL_SPACE,
          });
          return;
        }
        removeLegacyActiveProjectKey();
        set({
          activeSpace: {
            type: 'project',
            spaceId: space.id,
            spaceName: space.name,
            spaceAvatar: space.avatar ?? null,
          },
        });
      },

      validateOrHealSpace: (validSpaces) => {
        set((state) => {
          if (state.activeSpace.type !== 'project') {
            return state;
          }
          const currentSpaceId = state.activeSpace.spaceId;
          const exists = validSpaces.some((s) => s.id === currentSpaceId);
          if (!exists) {
            removeLegacyActiveProjectKey();
            return {
              activeSpace: DEFAULT_PERSONAL_SPACE,
            };
          }
          return state;
        });
      },
    }),
    {
      name: STORAGE_KEYS.ACTIVE_SPACE,
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as { activeSpace?: Record<string, unknown> } | null) || {};
        const rawSpace = persisted.activeSpace;
        const isProject = rawSpace && typeof rawSpace === 'object' && rawSpace.type === 'project';
        const resolvedSpaceId =
          isProject && typeof rawSpace.spaceId === 'string' && rawSpace.spaceId
            ? rawSpace.spaceId
            : isProject && typeof rawSpace.projectId === 'string' && rawSpace.projectId
              ? rawSpace.projectId
              : null;

        const activeSpace: ActiveSpace =
          isProject && resolvedSpaceId
            ? {
                type: 'project',
                spaceId: resolvedSpaceId,
                spaceName:
                  typeof rawSpace.spaceName === 'string'
                    ? rawSpace.spaceName
                    : typeof rawSpace.projectName === 'string'
                      ? rawSpace.projectName
                      : undefined,
                spaceAvatar:
                  typeof rawSpace.spaceAvatar === 'string'
                    ? rawSpace.spaceAvatar
                    : typeof rawSpace.projectAvatar === 'string'
                      ? rawSpace.projectAvatar
                      : null,
              }
            : currentState.activeSpace;

        return {
          ...currentState,
          activeSpace,
        };
      },
    }
  )
);
