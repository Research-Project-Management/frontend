'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { resolveEditorScope } from '@/features/editor/core/coordinator/editor-scope';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { ManuscriptSyncItem } from '@/features/experiments/subsystems/comparison/types/compare.types';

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

export interface ManuscriptExperimentDriftBannerProps {
  rootPageId?: string;
  projectId?: string;
  filePath: string;
  rawContent: string;
  readOnly?: boolean;
}

export function ManuscriptExperimentDriftBanner({
  rootPageId,
  projectId,
  filePath,
  rawContent,
  readOnly = false,
}: ManuscriptExperimentDriftBannerProps) {
  const qc = useQueryClient();
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const isTexOrSyncedFile =
    filePath.endsWith('.tex') || filePath.endsWith('.svg');

  const editorScope = useMemo(
    () => resolveEditorScope({ pageId: rootPageId ?? null, spaceId: projectId ?? null }),
    [rootPageId, projectId],
  );
  const targetSpaceId =
    editorScope.spaceKind === 'project' && editorScope.projectId
      ? editorScope.projectId
      : 'personal';

  const syncsQuery = useQuery({
    queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, rootPageId ?? ''],
    queryFn: () =>
      compareClient.listManuscriptSyncs(targetSpaceId, {
        pageId: rootPageId,
      }),
    enabled: Boolean(rootPageId) && isTexOrSyncedFile,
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

  if (driftedItems.length === 0 || !rootPageId) return null;

  const handleResync = async (item: ManuscriptSyncItem) => {
    if (resyncingId || readOnly) return;
    setResyncingId(item.id);
    try {
      if (item.artifactType === 'macros') {
        await compareClient.syncMacrosToPage(targetSpaceId, {
          pageId: rootPageId,
          targetFilePath: item.targetPath,
          runIds: item.runIds,
          metricKeys: item.metricKeys,
        });
      } else if (item.artifactType === 'figure') {
        await compareClient.syncFigureToPage(targetSpaceId, {
          pageId: rootPageId,
          targetFilePath: item.targetPath,
          runIds: item.runIds,
          metricKey: item.metricKeys[0] ?? 'val_loss',
          format: item.targetPath.endsWith('.svg') ? 'svg' : 'pgfplots',
          label: item.tableLabel,
          groupBySeed: true,
        });
      } else {
        await compareClient.syncToPage(targetSpaceId, {
          pageId: rootPageId,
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
        queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, rootPageId],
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
        rootPageId,
      );
      await qc.invalidateQueries({
        queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, rootPageId],
      });
      toast.success(`Synced ${res.syncedCount} stale manuscript artifacts`, {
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
    <div className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-1.5 flex flex-col gap-1">
      {!readOnly && driftedItems.length > 1 && (
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-warning/20 text-11">
          <span className="font-medium text-foreground">
            {`${driftedItems.length} experiment tables/figures/macros out of date`}
          </span>
          <button
            type="button"
            disabled={resyncingId !== null}
            onClick={() => void handleSyncAll()}
            className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2 py-0.5 text-11 font-medium text-foreground hover:bg-muted cursor-pointer shrink-0"
          >
            <RefreshCw className="size-3" strokeWidth={1.5} />
            <span>{resyncingId === '__all__' ? 'Syncing all...' : 'Sync all'}</span>
          </button>
        </div>
      )}
      {driftedItems.map((item) => (
        <div
          key={item.id}
          className="flex items-center justify-between gap-2 text-11"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="size-3.5 text-warning shrink-0" strokeWidth={1.5} />
            <span className="font-mono font-medium text-foreground truncate">
              {item.targetPath}
            </span>
            <span className="text-muted-foreground truncate">
              — {item.driftSummary}
            </span>
          </div>
          {!readOnly && (
            <button
              type="button"
              disabled={resyncingId === item.id}
              onClick={() => void handleResync(item)}
              className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2 py-0.5 text-11 font-medium text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <RefreshCw className="size-3" strokeWidth={1.5} />
              <span>{resyncingId === item.id ? 'Syncing...' : 'Re-sync'}</span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
