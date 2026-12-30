'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { isProjectSpaceId } from '../lib/space-id';
import type { SpaceContext } from '@/shared/types/space.types';

export type SpaceType = SpaceContext['spaceType'];

export type ActiveSpace =
  | {
      type: 'personal';
      spaceId: string;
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

const createPersonalSpace = (spaceId: string): ActiveSpace => ({
  type: 'personal',
  spaceId,
});

export const useSpaceStore = create<SpaceState>()(
  persist(
    (set) => ({
      ownerUserId: null,
      activeSpace: createPersonalSpace(''),

      syncOwnerUser: (userId) => {
        set((state) => {
          const personalSpaceIsCurrent =
            state.activeSpace.type === 'personal' && state.activeSpace.spaceId === (userId ?? '');
          if (state.ownerUserId === userId && (state.activeSpace.type === 'project' || personalSpaceIsCurrent)) {
            return state;
          }
          return {
            ownerUserId: userId,
            activeSpace: createPersonalSpace(userId ?? ''),
          };
        });
      },

      setPersonalSpace: () => {
        set((state) => ({
          activeSpace: createPersonalSpace(state.ownerUserId ?? ''),
        }));
      },

      setProjectSpace: (space) => {
        const resolvedSpaceId = space.spaceId;
        if (!resolvedSpaceId || !isProjectSpaceId(resolvedSpaceId)) {
          set((state) => ({
            activeSpace: createPersonalSpace(state.ownerUserId ?? ''),
          }));
          return;
        }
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
            return {
              activeSpace: createPersonalSpace(state.ownerUserId ?? ''),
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
            : persisted.activeSpace?.type === 'personal' &&
                typeof persisted.activeSpace.spaceId === 'string'
              ? createPersonalSpace(persisted.activeSpace.spaceId)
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
