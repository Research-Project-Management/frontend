'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { isPersonalSpaceId } from '../lib/space-id';
import type { SpaceContext } from '@/shared/types/space.types';

export type SpaceType = SpaceContext['spaceType'];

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
  ownerUserId: string | null;
  activeSpace: ActiveSpace;
  syncOwnerUser: (userId: string | null) => void;
  setPersonalSpace: () => void;
  setProjectSpace: (space: {
    spaceId: string;
    name?: string;
    avatar?: string | null;
  }) => void;
  validateOrHealSpace: (validSpaces: Array<{ spaceId: string }>) => void;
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
      ownerUserId: null,
      activeSpace: DEFAULT_PERSONAL_SPACE,

      syncOwnerUser: (userId) => {
        set((state) => {
          if (state.ownerUserId === userId) return state;
          removeLegacyActiveProjectKey();
          return {
            ownerUserId: userId,
            activeSpace: DEFAULT_PERSONAL_SPACE,
          };
        });
      },

      setPersonalSpace: () => {
        removeLegacyActiveProjectKey();
        set({
          activeSpace: DEFAULT_PERSONAL_SPACE,
        });
      },

      setProjectSpace: (space) => {
        const resolvedSpaceId = space.spaceId;
        if (!resolvedSpaceId || isPersonalSpaceId(resolvedSpaceId)) {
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
            spaceId: resolvedSpaceId,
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
          const exists = validSpaces.some((s) => s.spaceId === currentSpaceId);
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
        const persisted =
          (persistedState as { ownerUserId?: unknown; activeSpace?: Record<string, unknown> } | null) ||
          {};
        const ownerUserId =
          typeof persisted.ownerUserId === 'string' && persisted.ownerUserId
            ? persisted.ownerUserId
            : null;
        const rawSpace = persisted.activeSpace;
        const isProject = rawSpace && typeof rawSpace === 'object' && rawSpace.type === 'project';
        const resolvedSpaceId =
          isProject && typeof rawSpace.spaceId === 'string' && rawSpace.spaceId
            ? rawSpace.spaceId
            : null;

        const activeSpace: ActiveSpace =
          isProject && resolvedSpaceId
            ? {
                type: 'project',
                spaceId: resolvedSpaceId,
                spaceName: typeof rawSpace.spaceName === 'string' ? rawSpace.spaceName : undefined,
                spaceAvatar:
                  typeof rawSpace.spaceAvatar === 'string' ? rawSpace.spaceAvatar : null,
              }
            : currentState.activeSpace;

        return {
          ...currentState,
          ownerUserId,
          activeSpace,
        };
      },
    }
  )
);
