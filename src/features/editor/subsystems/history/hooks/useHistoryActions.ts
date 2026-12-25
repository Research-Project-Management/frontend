import { useState, useEffect, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';

import { pagesService, historyKeys } from '@/features/editor/core/sdk';
import { exportVersionZip } from '@/features/editor/core/sdk';
import { fileTreeKeys } from '@/features/editor/core/queries/document.queries';
import {
  documentFacade,
  editorCommandBus,
  lruDocumentCache,
  sessionCoordinator,
  usePageStore,
} from '@/features/editor/core';
import type {
  ProjectDiffResponse,
  ProjectSnapshotDetail,
  ProjectVersionListItem,
} from '@/features/editor/domain/types/history.types';
import { getPreviousVersion } from './useHistoryState';
import { getErrorMessage } from '@/features/editor/domain/utils/type-guards';
import {
  getWorkspaceEpoch,
  isWorkspaceEpochCurrent,
} from '@/features/editor/domain/workspace/workspace-epoch';

function formatHistoryVersionRef(
  versionNum: number,
  versionsList: ProjectVersionListItem[],
): string {
  const matched = versionsList.find((item) => item.version === versionNum);
  const firstLabel = matched?.labels?.[0]?.label?.trim();
  if (firstLabel) {
    return `"${firstLabel}"`;
  }
  if (matched?.createdAt) {
    const parsed = new Date(matched.createdAt);
    if (!isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(parsed);
    }
  }
  return 'selected version';
}

interface UseHistoryActionsOptions {
  open: boolean;
  spaceId: string;
  pageId: string;
  projectTitle: string;
  targetVersion: number | null;
  customBaseVersion: number | null;
  activeFile: string | null;
  onRestoredProject: () => void;
  onRestoredFile: () => void;
}

export function useHistoryActions({
  open,
  spaceId,
  pageId,
  projectTitle,
  targetVersion,
  customBaseVersion,
  activeFile,
  onRestoredProject,
  onRestoredFile,
}: UseHistoryActionsOptions) {
  const queryClient = useQueryClient();
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);

  const scope = useMemo(() => (pageId ? { pageId } : undefined), [pageId]);

  const invalidateHistoryCaches = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['history'] });
    void queryClient.invalidateQueries({ queryKey: ['project-history-diff'] });
    void queryClient.invalidateQueries({ queryKey: ['project-snapshot'] });
    void queryClient.invalidateQueries({ queryKey: ['pages'] });
    void queryClient.invalidateQueries({ queryKey: fileTreeKeys.allFiles });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
  }, [queryClient]);

  // ── Queries ──
  const {
    data: versions = [],
    isLoading: isLoadingVersions,
    error: versionsError,
    refetch: refetchVersions,
  } = useQuery({
    queryKey: historyKeys.versions(spaceId, pageId || undefined),
    queryFn: () =>
      pagesService.history.getProjectVersions(spaceId, pageId ? { pageId } : undefined),
    enabled: !!spaceId && open,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  // Flush pending local & live Yjs edits into history when opening History view
  useEffect(() => {
    if (!open || !spaceId) return undefined;
    let cancelled = false;
    void (async () => {
      await sessionCoordinator.syncBeforeServerRead(spaceId).catch(() => null);
      if (cancelled) return;
      const res = await pagesService.history.flushHistory(spaceId, scope).catch(() => null);
      if (!cancelled && res?.flushed) {
        void refetchVersions();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, spaceId, scope, refetchVersions]);

  const effectiveBaseVersion = useMemo(
    () => customBaseVersion ?? getPreviousVersion(versions, targetVersion),
    [customBaseVersion, versions, targetVersion],
  );

  const canCompare =
    !!spaceId &&
    effectiveBaseVersion !== null &&
    targetVersion !== null &&
    effectiveBaseVersion !== targetVersion;

  const {
    data: diffData,
    isLoading: isLoadingDiff,
    error: diffError,
    refetch: refetchDiff,
  } = useQuery<ProjectDiffResponse | null>({
    queryKey: ['project-history-diff', spaceId, pageId, effectiveBaseVersion, targetVersion],
    queryFn: () =>
      pagesService.history.compareProjectVersions(
        spaceId,
        effectiveBaseVersion!,
        targetVersion!,
        pageId ? { pageId } : undefined,
      ),
    enabled: canCompare && open,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });

  const {
    data: snapshot,
    isLoading: isLoadingSnapshot,
    error: snapshotError,
    refetch: refetchSnapshot,
  } = useQuery<ProjectSnapshotDetail | null>({
    queryKey: ['project-snapshot', spaceId, pageId, targetVersion],
    queryFn: () =>
      targetVersion
        ? pagesService.history.getProjectSnapshot(
            spaceId,
            targetVersion,
            pageId ? { pageId } : undefined,
          )
        : null,
    enabled: !!spaceId && targetVersion !== null && open,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });

  // ── Mutations ──
  const addLabel = useMutation({
    mutationFn: ({ version, label }: { version: number; label: string }) =>
      pagesService.history.labelProjectVersion(spaceId, version, label, scope),
    onSuccess: () => void refetchVersions(),
    onError: (err: unknown, vars) => {
      toast.error(`Failed to add label: ${getErrorMessage(err, 'Unknown error')}`, {
        id: `history-label-${vars.version}`,
      });
    },
  });

  const deleteLabel = useMutation({
    mutationFn: (labelId: string) =>
      pagesService.history.deleteProjectLabel(spaceId, labelId, scope),
    onSuccess: () => void refetchVersions(),
    onError: (err: unknown, labelId) => {
      toast.error(`Failed to remove label: ${getErrorMessage(err, 'Unknown error')}`, {
        id: `history-label-${labelId}`,
      });
    },
  });

  const restoreProject = useMutation({
    mutationFn: async (version: number) => {
      const epoch = getWorkspaceEpoch();
      sessionCoordinator.cancelAllPendingAutoSaves();
      const result = await pagesService.history.restoreProjectVersion(spaceId, version, scope);
      return { result, epoch };
    },
    onSuccess: ({ epoch }, restoredVersion) => {
      if (!isWorkspaceEpochCurrent(epoch)) return;
      const storeState = usePageStore.getState();
      sessionCoordinator.resetForExternalTreeSync([
        spaceId,
        pageId,
        storeState.spaceId,
        storeState.projectId,
      ]);
      invalidateHistoryCaches();
      toast.success(
        `Restored project to ${formatHistoryVersionRef(restoredVersion, versions)}`,
        { id: 'history-restore' },
      );
      onRestoredProject();
    },
    onError: (err: unknown) => {
      toast.error(`Failed to restore project: ${getErrorMessage(err, 'Unknown error')}`, {
        id: 'history-restore',
      });
    },
  });

  const restoreFile = useMutation({
    mutationFn: async (versionOverride?: number) => {
      const epoch = getWorkspaceEpoch();
      const version = versionOverride ?? targetVersion;
      if (!spaceId || !version || !activeFile) {
        throw new Error('Missing project, version or file information');
      }
      const cached = lruDocumentCache.findByPath(activeFile);
      if (cached) {
        sessionCoordinator.cancelPendingAutoSave(cached.fileId);
      }
      const restored = await pagesService.history.restoreProjectVersionFile(
        spaceId,
        version,
        activeFile,
        cached?.fileId,
        scope,
      );
      return {
        epoch,
        filePath: restored.path || activeFile,
        docId: restored.docId ?? cached?.fileId,
        version,
        content: restored.content ?? '',
        rev: restored.rev,
      };
    },
    onSuccess: ({ epoch, filePath, docId, version, content, rev }) => {
      if (!isWorkspaceEpochCurrent(epoch)) return;
      const displayPath = filePath.replace(/^\//, '');
      toast.success(
        `Restored ${displayPath} from ${formatHistoryVersionRef(version, versions)}`,
        {
          id: `history-restore-${filePath}`,
        },
      );
      onRestoredFile();

      sessionCoordinator.applyServerDocSnapshot({
        docId,
        filePath,
        content,
        rev,
      });

      const storeState = usePageStore.getState();
      for (const id of [spaceId, pageId, storeState.spaceId, storeState.projectId]) {
        if (id) documentFacade.clearProjectCache(id);
      }

      invalidateHistoryCaches();
      editorCommandBus.dispatch({ type: 'filetree:updated' });
    },
    onError: (err: unknown) => {
      toast.error(`Failed to restore file: ${getErrorMessage(err, 'Unknown error')}`, {
        id: 'history-restore-file',
      });
    },
  });

  const downloadZip = useCallback(
    async (versionOverride?: number) => {
      const version = versionOverride ?? targetVersion;
      if (!spaceId || !version || isDownloadingZip) return;
      setIsDownloadingZip(true);
      try {
        await exportVersionZip({
          spaceId,
          pageId: pageId || undefined,
          version,
          title: projectTitle || 'archive',
        });
      } catch (err: unknown) {
        toast.error(
          `Failed to download version archive: ${getErrorMessage(err, 'Unknown error')}`,
          { id: 'history-download-zip' },
        );
      } finally {
        setIsDownloadingZip(false);
      }
    },
    [spaceId, pageId, projectTitle, targetVersion, isDownloadingZip],
  );

  return {
    versions,
    isLoadingVersions,
    versionsError,
    refetchVersions,
    effectiveBaseVersion,
    diffData,
    isLoadingDiff,
    diffError,
    refetchDiff,
    snapshot,
    isLoadingSnapshot,
    snapshotError,
    refetchSnapshot,
    addLabel,
    deleteLabel,
    restoreProject,
    restoreFile,
    downloadZip,
    isDownloadingZip,
  };
}
