/**
 * collaboration.store.ts
 *
 * Store for editor-level collaboration UI interactions (pending inline comments,
 * active collaborator presence list, and cursor broadcasts).
 */

import { create } from 'zustand';
import { getAuthorColor } from '@/features/editor/domain/collaboration/author-display';
import type { CollaboratorPresenceInfo } from '@/features/editor/domain/collaboration/presence-aggregation';
import type { ConnectionStatus } from '@/features/editor/sdk/realtime';

export type { CollaboratorPresenceInfo };

export interface PendingComment {
  startLine: number;
  endLine: number;
  selectedText: string;
}

export interface DocumentCollaborationState {
  pendingComment: PendingComment | null;
  setPendingComment: (data: PendingComment) => void;
  clearPendingComment: () => void;
  activeDraftComment: { startLine: number; endLine: number } | null;
  setActiveDraftComment: (data: { startLine: number; endLine: number } | null) => void;

  // Realtime Connection Status
  realtimeStatus: ConnectionStatus | null;
  setRealtimeStatus: (status: ConnectionStatus | null) => void;
  realtimeSessionEstablished: boolean;
  setRealtimeSessionEstablished: (established: boolean) => void;

  // Collaborator Presence
  collaborators: CollaboratorPresenceInfo[];
  setCollaborators: (collaborators: CollaboratorPresenceInfo[]) => void;
  updateCollaborator: (collaborator: Partial<CollaboratorPresenceInfo> & { id: string }) => void;
  removeCollaborator: (id: string) => void;
  clearCollaborators: () => void;
}

export const useDocumentCollaborationStore = create<DocumentCollaborationState>((set) => ({
  pendingComment: null,
  setPendingComment: (data) => set({ pendingComment: data }),
  clearPendingComment: () => set({ pendingComment: null }),
  activeDraftComment: null,
  setActiveDraftComment: (data) => set({ activeDraftComment: data }),

  realtimeStatus: null,
  setRealtimeStatus: (realtimeStatus) => set({ realtimeStatus }),
  realtimeSessionEstablished: false,
  setRealtimeSessionEstablished: (realtimeSessionEstablished) => set({ realtimeSessionEstablished }),

  collaborators: [],
  setCollaborators: (collaborators) => set({ collaborators }),
  updateCollaborator: (collaborator) =>
    set((state) => {
      const idx = state.collaborators.findIndex((c) => c.id === collaborator.id);
      const isOnline = collaborator.isOnline !== undefined ? collaborator.isOnline : (idx >= 0 ? state.collaborators[idx].isOnline : true);
      const lastActiveAt = collaborator.lastActiveAt ?? Date.now();

      if (idx >= 0) {
        const next = [...state.collaborators];
        const nextCursor = !isOnline ? undefined : (collaborator.cursor !== undefined ? collaborator.cursor : next[idx].cursor);
        next[idx] = {
          ...next[idx],
          ...collaborator,
          isOnline,
          cursor: nextCursor,
          lastActiveAt,
        };
        return { collaborators: next };
      }
      return {
        collaborators: [
          ...state.collaborators,
          {
            name: 'Collaborator',
            color: collaborator.color || getAuthorColor(collaborator.id || collaborator.name || 'Collaborator'),
            lastActiveAt,
            ...collaborator,
            isOnline,
            cursor: isOnline ? collaborator.cursor : undefined,
          },
        ],
      };
    }),
  removeCollaborator: (id) =>
    set((state) => ({
      collaborators: state.collaborators.filter((c) => c.id !== id),
    })),
  clearCollaborators: () => set({ collaborators: [] }),
}));

