/**
 * register-sdk-ports.ts
 *
 * Wires Dependency-Inversion ports between `core/` stores/coordinators and
 * `sdk/` clients (`pages/scope-port`, `realtime/inbound-events`, `archive/zip-export`)
 * idempotently so any consumer of `@/features/editor` or `@/features/editor/core`
 * always has workspace scope and permission synchronization active.
 */

import { toast } from 'sonner';
import { resolveEditorScope } from '../coordinator/editor-scope';
import { sessionCoordinator } from '../coordinator/session.coordinator';
import { usePageStore } from '../store/editor.store';
import { registerArchiveExportPort } from '@/features/editor/sdk/archive/zip-export';
import { registerRealtimeWorkspaceAccessPort } from '@/features/editor/sdk/realtime/inbound-events';
import { registerSdkPageScopeReader } from '@/features/editor/sdk/pages/scope-port';

let registered = false;

export function ensureEditorSdkPortsRegistered(): void {
  if (registered) return;
  registered = true;

  registerArchiveExportPort({
    resolveScope: (input) => resolveEditorScope(input),
    syncBeforeServerRead: (spaceId) => sessionCoordinator.syncBeforeServerRead(spaceId),
  });

  registerRealtimeWorkspaceAccessPort({
    getWorkspaceState: () => {
      const s = usePageStore.getState();
      return { spaceId: s.spaceId, permissions: s.permissions };
    },
    setWorkspacePermissions: (input) => {
      usePageStore.getState().setWorkspaceContext(input);
    },
    notify: (level, message, options) => {
      toast[level](message, options);
    },
  });

  registerSdkPageScopeReader(() => {
    const s = usePageStore.getState();
    const rawProjectId =
      s.currentPage && 'projectId' in s.currentPage ? s.currentPage.projectId : undefined;
    const normalizedProjectId =
      typeof rawProjectId === 'string'
        ? rawProjectId
        : rawProjectId && typeof rawProjectId === 'object' && 'id' in rawProjectId
          ? (rawProjectId.id ?? null)
          : null;
    return {
      spaceId: s.spaceId,
      projectId: s.projectId,
      rootPageId: s.rootPageId,
      currentPage: s.currentPage
        ? {
            id: s.currentPage.id,
            spaceId: 'spaceId' in s.currentPage ? s.currentPage.spaceId : undefined,
            projectId: normalizedProjectId,
          }
        : null,
    };
  });
}

ensureEditorSdkPortsRegistered();
