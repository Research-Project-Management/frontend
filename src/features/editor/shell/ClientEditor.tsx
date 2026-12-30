'use client';

/**
 * ClientEditor.tsx
 *
 * Dynamic Client-only wrapper for Next.js SSR avoidance.
 * Location: `features/editor/core/shell/ClientEditor.tsx`
 */

import dynamic from 'next/dynamic';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getCanonicalPersonalSpaceId } from '@/shared/lib/space-scope';
import { useSafeQueryClient } from '@/features/editor/core/queries/safe-query-client';
import { editorBootstrapQuery } from '@/features/editor/core/queries/document.queries';
import { resolveAnchoredBootstrapFileId } from '@/features/editor/core/queries/bootstrap.queries';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { sessionCoordinator } from '../core/coordinator/session.coordinator';
import { usePageStore } from '../core/store/editor.store';
import { resetEditorWorkspace } from '@/features/editor/editor-workspace-lifecycle';
import EditorSkeleton from './EditorSkeleton';

const WorkbenchLayout = dynamic(
  () => import('./WorkbenchLayout'),
  {
    ssr: false,
    loading: () => <EditorSkeleton />,
  },
);

let activeEditorTargetId: string | null = null;

export default function ClientEditor() {
  const params = useParams<{
    id?: string;
    spaceId?: string;
    pageId?: string;
    draftId?: string;
  }>();
  const searchParams = useSearchParams();
  const queryClient = useSafeQueryClient();

  const directPageId = params?.pageId || params?.id || params?.draftId || '';
  const projectId = params?.spaceId || '';
  const bootstrapTargetId = directPageId || projectId || '';
  const isProjectRoute = Boolean(!directPageId && projectId);
  const fileId = searchParams?.get('file') ?? null;

  const storedRootId = usePageStore((s) => s.rootPageId || s.currentPage?.id || null);
  const storedSpaceId = usePageStore((s) => s.spaceId || null);
  const hasStaleForeignState =
    Boolean(bootstrapTargetId) &&
    Boolean(
      (activeEditorTargetId && activeEditorTargetId !== bootstrapTargetId) ||
        (storedRootId &&
          storedRootId !== bootstrapTargetId &&
          (!isProjectRoute || storedSpaceId !== bootstrapTargetId)),
    );

  const [readyTargetId, setReadyTargetId] = useState<string>(() =>
    hasStaleForeignState ? '' : bootstrapTargetId,
  );

  useLayoutEffect(() => {
    if (!bootstrapTargetId) return;
    const currentPageState = usePageStore.getState();
    const currentStoredRoot =
      currentPageState.rootPageId ||
      currentPageState.currentPage?.id ||
      null;
    const currentStoredSpace =
      currentPageState.spaceId || null;
    const needsReset =
      Boolean(activeEditorTargetId && activeEditorTargetId !== bootstrapTargetId) ||
      Boolean(
        currentStoredRoot &&
          currentStoredRoot !== bootstrapTargetId &&
          (!isProjectRoute || currentStoredSpace !== bootstrapTargetId),
      );

    if (needsReset) {
      resetEditorWorkspace({
        skipFlush: false,
        scopeId: activeEditorTargetId || currentStoredRoot || undefined,
      });
    }

    activeEditorTargetId = bootstrapTargetId;
    queueMicrotask(() => setReadyTargetId(bootstrapTargetId));
  }, [bootstrapTargetId, isProjectRoute]);

  useEffect(() => {
    memoryGovernor.setActiveDomain('editor');
    const mountedTarget = bootstrapTargetId;
    return () => {
      if (mountedTarget && activeEditorTargetId === mountedTarget) {
        resetEditorWorkspace({
          skipFlush: false,
          scopeId: mountedTarget,
        });
        activeEditorTargetId = null;
      }
      if (memoryGovernor.getActiveDomain() === 'editor') {
        memoryGovernor.setActiveDomain('workspace');
      }
    };
  }, [bootstrapTargetId]);

  const { user } = useAuth();
  const resolvedSpaceId = projectId || user?.id || getCanonicalPersonalSpaceId() || undefined;
  const anchoredFileId = resolveAnchoredBootstrapFileId(bootstrapTargetId, fileId);

  useEffect(() => {
    if (bootstrapTargetId && readyTargetId === bootstrapTargetId && resolvedSpaceId) {
      void queryClient.prefetchQuery(
        editorBootstrapQuery(queryClient, bootstrapTargetId, {
          fileId: anchoredFileId,
          isProjectRoute,
          spaceId: resolvedSpaceId,
        }),
      );
    }
  }, [queryClient, bootstrapTargetId, readyTargetId, isProjectRoute, anchoredFileId, resolvedSpaceId]);

  useEffect(() => {
    const unsubBeforeUnload = sessionCoordinator.initBeforeUnloadProtection();
    return () => {
      unsubBeforeUnload();
    };
  }, []);

  const isWorkspaceReady =
    !bootstrapTargetId || (readyTargetId === bootstrapTargetId && !hasStaleForeignState);

  return isWorkspaceReady ? (
    <WorkbenchLayout key={bootstrapTargetId || 'default'} />
  ) : (
    <EditorSkeleton />
  );
}
