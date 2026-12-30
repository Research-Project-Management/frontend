'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useEditorScope } from '@/features/editor/core/hooks/useEditorScope';
import { getCanonicalPersonalSpaceId, isPersonalSpaceId } from '@/shared/lib/space-scope';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { PageSyncItem } from '@/features/experiments/subsystems/comparison/types/compare.types';
import { Button } from '@/shared/components/ui/button';

function normalizeTexRefPath(raw: string): string {
  return raw.trim().replace(/^\.?\//, '');
}

function stripKnownExtension(path: string): string {
  return path.replace(/\.(?:tex|svg|pdf|png)$/i, '');
}

function extractReferencedPaths(texContent: string): Set<string> {
  const refs = new Set<string>();
  const regex = /\\(?:input|include|includegraphics(?:\[[^\]]*\])?)\{([^}]+)\}/g;
  let match = regex.exec(texContent);
  while (match !== null) {
    const normalized = normalizeTexRefPath(match[1] ?? '');
    if (normalized) {
      refs.add(normalized);
      refs.add(stripKnownExtension(normalized));
    }
    match = regex.exec(texContent);
  }
  return refs;
}

export interface PageExperimentDriftBannerProps {
  rootPageId?: string;
  projectId?: string;
  filePath: string;
  rawContent: string;
  readOnly?: boolean;
}

export function PageExperimentDriftBanner({
  rootPageId,
  projectId,
  filePath,
  rawContent,
  readOnly = false,
}: PageExperimentDriftBannerProps) {
  const qc = useQueryClient();
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const isTexOrSyncedFile =
    filePath.endsWith('.tex') || filePath.endsWith('.svg');

  const { user } = useAuth();
  const editorScope = useEditorScope({
    pageId: rootPageId || undefined,
    projectId: projectId || undefined,
  });
  const effectiveRootPageId = rootPageId || editorScope.rootPageId;
  const targetSpaceId =
    editorScope.spaceKind === 'project' && editorScope.spaceId && !isPersonalSpaceId(editorScope.spaceId)
      ? editorScope.spaceId
      : user?.id || getCanonicalPersonalSpaceId() || '';

  const syncsQuery = useQuery({
    queryKey: ['editor-exp-page-syncs', targetSpaceId, effectiveRootPageId],
    queryFn: () =>
      compareClient.listPageSyncs(targetSpaceId, {
        pageId: effectiveRootPageId,
      }),
    enabled: Boolean(targetSpaceId && !isPersonalSpaceId(targetSpaceId) && effectiveRootPageId) && isTexOrSyncedFile,
    staleTime: 30_000,
  });

  const driftedItems = useMemo(() => {
    const allSyncs = syncsQuery.data ?? [];
    const drifted = allSyncs.filter((s) => s.driftStatus !== 'up_to_date');
    if (drifted.length === 0) return [];

    const normalizedOpenPath = normalizeTexRefPath(filePath);
    const refs = filePath.endsWith('.tex')
      ? extractReferencedPaths(rawContent)
      : new Set<string>();

    return drifted.filter((item) => {
      const target = normalizeTexRefPath(item.targetPath);
      const stem = stripKnownExtension(target);
      return (
        target === normalizedOpenPath ||
        refs.has(target) ||
        refs.has(stem)
      );
    });
  }, [syncsQuery.data, filePath, rawContent]);

  if (driftedItems.length === 0 || !effectiveRootPageId) return null;

  const handleResync = async (item: PageSyncItem) => {
    if (resyncingId || readOnly) return;
    setResyncingId(item.id);
    try {
      if (item.artifactType === 'macros') {
        await compareClient.syncMacrosToPage(targetSpaceId, {
          pageId: effectiveRootPageId,
          targetFilePath: item.targetPath,
          runIds: item.runIds,
          metricKeys: item.metricKeys,
        });
      } else if (item.artifactType === 'figure') {
        await compareClient.syncFigureToPage(targetSpaceId, {
          pageId: effectiveRootPageId,
          targetFilePath: item.targetPath,
          runIds: item.runIds,
          metricKey: item.metricKeys[0] ?? 'val_loss',
          format: item.targetPath.endsWith('.svg') ? 'svg' : 'pgfplots',
          label: item.tableLabel,
          groupBySeed: true,
        });
      } else {
        await compareClient.syncToPage(targetSpaceId, {
          pageId: effectiveRootPageId,
          targetFilePath: item.targetPath,
          runIds: item.runIds,
          metricKeys: item.metricKeys,
          label: item.tableLabel,
          style: 'booktabs',
          groupBySeed: true,
          includeSignificance: true,
          highlightBest: true,
        });
      }
      await qc.invalidateQueries({
        queryKey: ['editor-exp-page-syncs', targetSpaceId, effectiveRootPageId],
      });
      toast.success(`Re-synced ${item.targetPath} with latest experiment runs`, {
        id: 'editor-inline-drift-resync-ok',
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to re-sync experiment artifact',
        { id: 'editor-inline-drift-resync-err' },
      );
    } finally {
      setResyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    if (resyncingId || readOnly) return;
    setResyncingId('__all__');
    try {
      const res = await compareClient.syncAllPageArtifacts(
        targetSpaceId,
        effectiveRootPageId,
      );
      await qc.invalidateQueries({
        queryKey: ['editor-exp-page-syncs', targetSpaceId, effectiveRootPageId],
      });
      toast.success(`Synced ${res.syncedCount} stale page artifacts`, {
        id: 'editor-inline-drift-resync-ok',
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to sync stale artifacts',
        { id: 'editor-inline-drift-resync-err' },
      );
    } finally {
      setResyncingId(null);
    }
  };

  return (
    <div className="shrink-0 border-b border-border bg-muted/40 px-3 py-1.5 flex flex-col gap-1">
      {!readOnly && driftedItems.length > 1 && (
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/60 text-11">
          <span className="font-medium text-foreground">
            {`${driftedItems.length} experiment tables/figures/macros out of date`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={resyncingId !== null}
            onClick={() => void handleSyncAll()}
            className="h-6 px-2 text-11 gap-1 shadow-none cursor-pointer shrink-0"
          >
            <RefreshCw className="size-3" strokeWidth={1.5} />
            <span>{resyncingId === '__all__' ? 'Syncing all...' : 'Sync all'}</span>
          </Button>
        </div>
      )}
      {driftedItems.map((item) => (
        <div
          key={item.id}
          className="flex items-center justify-between gap-2 text-11"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="size-1.5 rounded-full bg-warning shrink-0" />
            <span className="font-mono font-medium text-foreground truncate">
              {item.targetPath}
            </span>
            <span className="text-muted-foreground truncate">
              {item.driftSummary}
            </span>
          </div>
          {!readOnly && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={resyncingId === item.id}
              onClick={() => void handleResync(item)}
              className="h-6 px-2 text-11 gap-1 shadow-none cursor-pointer shrink-0"
            >
              <RefreshCw className="size-3" strokeWidth={1.5} />
              <span>{resyncingId === item.id ? 'Syncing...' : 'Re-sync'}</span>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
