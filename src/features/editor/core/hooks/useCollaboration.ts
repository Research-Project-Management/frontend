'use client';

/**
 * use-collaboration.ts
 *
 * Clean decoupled collaboration hooks for Editor UI.
 * Connects Yjs Awareness & Real-Time Presence to the Topbar Avatar Stack & Cursor overlays.
 * Guarantees zero unhandled network errors and zero polling spam when offline / disconnected.
 */

import { useEffect, useMemo, useState, useRef, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { useQuery } from '@tanstack/react-query';
import {
  editorCommandBus,
  useDocumentCollaborationStore,
  type CollaboratorPresenceInfo,
} from '@/features/editor/core';
import { ProjectService } from '@/features/projects/shell/services/project.service';
import { getCollaboratorColor } from '@/features/editor/core/collaboration/CollaboratorCursors';
import {
  acquireYjsProvider,
  subscribeYjsPoolCleared,
  getYjsPoolEpoch,
  type YjsSocketIOProvider,
  type ConnectionStatus,
} from '@/features/editor/sdk/realtime';
import { getCachedUser } from '@/features/auth/services/auth.service';
import { useSafeQueryClient } from '@/features/editor/core/queries/safe-query-client';
import { resolveSdkSpaceId } from '@/features/editor/sdk/pages/scope-port';

export type { CollaboratorPresenceInfo };

interface MemberRecord {
  id?: string;
  userId?: string;
  name?: string;
  email?: string;
  avatar?: string;
  user?: {
    id?: string;
    name?: string;
    email?: string;
    avatar?: string;
  };
}

export function useCollaborationPresence(
  pageId?: string | null,
  projectId?: string | null
) {
  const storeCollaborators = useDocumentCollaborationStore((s) => s.collaborators);

  const presenceScope = useMemo(
    () => ({
      spaceId: projectId ? resolveSdkSpaceId(projectId) : null,
      fileId: pageId || null,
    }),
    [pageId, projectId],
  );

  // Subscribe to realtime presence events from command bus
  useEffect(() => {
    useDocumentCollaborationStore.getState().setCollaborators([]);
    const unsubscribe = editorCommandBus.subscribe('collab:presence-update', (cmd) => {
      const sameSpace = !cmd.spaceId || cmd.spaceId === presenceScope.spaceId;
      const sameFile = !cmd.fileId || cmd.fileId === presenceScope.fileId;
      if (sameSpace && sameFile && Array.isArray(cmd.collaborators)) {
        useDocumentCollaborationStore.getState().setCollaborators(cmd.collaborators);
      }
    });
    return () => {
      unsubscribe();
      useDocumentCollaborationStore.getState().setCollaborators([]);
    };
  }, [presenceScope.fileId, presenceScope.spaceId]);

  // Safely resolve query client (context client or fallback if rendered outside provider)
  const effectiveQueryClient = useSafeQueryClient();

  // Optionally augment with project members query for metadata (names, avatars, emails)
  const { data: projectMembers, isLoading } = useQuery(
    {
      queryKey: ['project-members', projectId],
      queryFn: async () => {
        if (!projectId || projectId === 'personal') return [];
        try {
          const res = (await ProjectService.getMembers(projectId)) as {
            members?: MemberRecord[];
            data?: { members?: MemberRecord[] };
          } | null;
          return res?.members || res?.data?.members || [];
        } catch {
          return [];
        }
      },
      staleTime: 5 * 60_000,
      gcTime: 10 * 60_000,
      enabled: Boolean(
        projectId &&
          projectId !== 'personal' &&
          projectId !== pageId &&
          storeCollaborators.length > 0,
      ),
    },
    effectiveQueryClient
  );

  const memberMap = useMemo(() => {
    const map = new Map<string, MemberRecord>();
    if (!projectMembers || !Array.isArray(projectMembers)) return map;
    for (const m of projectMembers) {
      const id = m.userId || m.id || m.user?.id;
      if (id) {
        map.set(id, m);
      }
    }
    return map;
  }, [projectMembers]);

  // Merged collaborator list with fallback metadata
  const collaborators = useMemo<CollaboratorPresenceInfo[]>(() => {
    if (memberMap.size === 0) {
      return storeCollaborators;
    }

    return storeCollaborators.map((c) => {
      const lookupId = c.userId || c.id;
      const member = memberMap.get(lookupId);
      if (!member) return c;
      const userObj = member.user || {};
      return {
        ...c,
        name: c.name || userObj.name || member.name || 'Collaborator',
        email: c.email || userObj.email || member.email,
        avatar: c.avatar || userObj.avatar || member.avatar,
        color: c.color || getCollaboratorColor(lookupId),
      };
    });
  }, [storeCollaborators, memberMap]);

  return {
    data: collaborators,
    isLoading,
    error: null,
  };
}

export interface UseEditorCollaborationProps {
  projectId?: string | null;
  fileId?: string | null;
  initialValue?: string;
  enabled?: boolean;
}

export interface UseEditorCollaborationReturn {
  yText: Y.Text | null;
  awareness: Awareness | null;
  provider: YjsSocketIOProvider | null;
  isSynced: boolean;
  status: ConnectionStatus;
}

/**
 * useEditorCollaboration
 *
 * Coordinates Yjs CRDT session and Socket.IO real-time channel per document tab.
 * Leverages provider pooling so switching tabs reuses warm awareness and avoids socket churn.
 */
export function useEditorCollaboration({
  projectId,
  fileId,
  initialValue,
  enabled = true,
}: UseEditorCollaborationProps): UseEditorCollaborationReturn {
  const [providerState, setProviderState] = useState<{
    fileId: string;
    poolEpoch: number;
    provider: YjsSocketIOProvider;
  } | null>(null);
  const [isSynced, setIsSynced] = useState<boolean>(false);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const poolEpoch = useSyncExternalStore(
    subscribeYjsPoolCleared,
    getYjsPoolEpoch,
    getYjsPoolEpoch,
  );
  const [, setDocGeneration] = useState(0);
  const prevFileIdRef = useRef(fileId);
  const initialValueRef = useRef(initialValue);

  useEffect(() => {
    if (prevFileIdRef.current !== fileId) {
      prevFileIdRef.current = fileId;
      initialValueRef.current = initialValue;
    } else if (!initialValueRef.current && initialValue) {
      initialValueRef.current = initialValue;
    }
  }, [fileId, initialValue]);

  useEffect(() => {
    if (!enabled || !projectId || !fileId) {
      return undefined;
    }

    const resolvedSpaceId = resolveSdkSpaceId(projectId);

    const cachedUser = getCachedUser();
    const user = cachedUser
      ? {
          id: cachedUser.id,
          name: cachedUser.name || 'Collaborator',
          avatar: cachedUser.avatar,
          color: getCollaboratorColor(cachedUser.id),
        }
      : undefined;

    let isEffectActive = true;

    const dispatchCollaborators = (
      collaborators: ReturnType<YjsSocketIOProvider['getCollaborators']>,
    ) => {
      if (!isEffectActive) return;
      editorCommandBus.dispatch({
        type: 'collab:presence-update',
        spaceId: resolvedSpaceId,
        fileId,
        collaborators: collaborators.map((c) => ({
          ...c,
          id: c.id || c.socketId || c.userId || '',
          color: c.color || getCollaboratorColor(c.userId || c.id || ''),
          isOnline: true,
        })),
      });
    };

    const { provider: instance, release } = acquireYjsProvider(resolvedSpaceId, fileId, {
      user,
      initialContent: initialValueRef.current,
      commandBus: editorCommandBus,
      onUpdatesAcked: (ackedDocId) => {
        import('@/features/editor/core/coordinator/session.coordinator')
          .then(({ sessionCoordinator }) => {
            sessionCoordinator.markRealtimeSynced(ackedDocId, instance.yText.toJSON());
          })
          .catch(() => {});
      },
    });

    queueMicrotask(() => {
      if (!isEffectActive) return;
      setProviderState({ fileId, poolEpoch, provider: instance });
      setIsSynced(instance.isSynced);
      setStatus(instance.status);
      dispatchCollaborators(instance.getCollaborators());
    });
    // Pooled providers keep the first caller's options; subscribe explicitly with cleanup so this
    // hook instance only reflects the active fileId's socket status, presence, and sync readiness.
    const unsubscribeCollaborators = instance.subscribeCollaborators(dispatchCollaborators);
    const unsubscribeStatus = instance.subscribeStatus((s) => {
      if (!isEffectActive) return;
      setStatus(s);
      if (s === 'disconnected') setIsSynced(instance.isSynced);
    });
    const unsubscribeSynced = instance.subscribeSynced((synced) => {
      if (isEffectActive) setIsSynced(synced);
    });
    // After a rebuild-from-server the provider swaps doc/yText/awareness; re-render so the
    // editor binding reconfigures onto the new instances.
    const unsubscribeReplaced = instance.onDocReplaced(() => {
      if (isEffectActive) setDocGeneration((g) => g + 1);
    });

    return () => {
      isEffectActive = false;
      unsubscribeCollaborators();
      unsubscribeStatus();
      unsubscribeSynced();
      unsubscribeReplaced();
      release();
    };
  }, [enabled, projectId, fileId, poolEpoch]);

  useEffect(() => {
    if (initialValue && providerState && providerState.fileId === fileId) {
      providerState.provider.setInitialContent(initialValue);
    }
  }, [initialValue, fileId, providerState]);

  const activeProvider =
    enabled &&
    projectId &&
    fileId &&
    providerState?.fileId === fileId &&
    providerState.poolEpoch === poolEpoch
      ? providerState.provider
      : null;
  const activeSynced = activeProvider ? isSynced : false;

  return {
    // Only bind yText into CodeMirror once the initial Yjs sync step completes
    // (or when yText already holds content). Binding an empty unsynced yText to a
    // non-empty CodeMirror doc causes yCollab to duplicate insertions on sync.
    yText:
      activeProvider && (activeSynced || activeProvider.yText.length > 0)
        ? activeProvider.yText
        : null,
    awareness: activeProvider ? activeProvider.awareness : null,
    provider: activeProvider,
    isSynced: activeSynced,
    status: !enabled || !projectId || !fileId ? 'disconnected' : activeProvider ? status : 'connecting',
  };
}

