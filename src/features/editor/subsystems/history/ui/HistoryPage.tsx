'use client';

/**
 * HistoryPage.tsx
 *
 * 3-Column Page Version History:
 * - Left: Full file tree of the selected version with inline diff indicators (+ / - / new / del).
 * - Center: Auto-diff view for changed files; full read-only file content for unchanged files.
 * - Right: Chronological timeline (All history / Labels) with Shift+click range comparison.
 */

import React, { useEffect, useMemo, useCallback, useState } from 'react';
import { useRouter, useParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { RotateCcw, Loader2, ArrowLeft, Files, History } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

import { pagesService } from '@/features/editor/core/sdk';
import { extractProjectId } from '@/features/editor/domain/types/core.types';
import {
  buildPageScopeHref,
  PERSONAL_SPACE_PARAM,
  useEditorScope,
  usePageStore,
} from '@/features/editor/core';

import {
  useHistoryState,
  useHistoryAutoSelect,
} from '../hooks/useHistoryState';
import { useHistoryActions } from '../hooks/useHistoryActions';
import { FileTreeSidebar, type FileTreeItem } from './components/FileTreeSidebar';
import { SnapshotFileView } from './components/SnapshotFileView';
import { DiffPane } from './components/DiffPane';
import { TimelineSidebar } from './components/TimelineSidebar';
import ProjectTitleDropdown from '@/features/editor/shell/topbar/ProjectTitleDropdown';

import type { ProjectFileDiff } from '@/features/editor/domain/types/history.types';

function countFileChanges(fileDiff: ProjectFileDiff | null): number {
  if (!fileDiff) return 0;
  let blocks = 0;
  for (const hunk of fileDiff.hunks) {
    let inChange = false;
    for (const line of hunk.lines) {
      if (line.type !== 'unchanged') {
        if (!inChange) {
          blocks += 1;
          inChange = true;
        }
      } else {
        inChange = false;
      }
    }
  }
  if (blocks > 0) return blocks;
  if (fileDiff.hunks.length > 0) return fileDiff.hunks.length;
  return fileDiff.status !== 'unchanged' ? 1 : 0;
}

export interface HistoryPageProps {
  projectId?: string;
  pageId?: string;
  initialVersion?: number;
}

function formatShortTime(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function HistoryPage({
  projectId: propProjectId,
  pageId: propPageId,
  initialVersion,
}: HistoryPageProps) {
  const router = useRouter();
  const routeParams = useParams<{ spaceId?: string }>();
  const pathname = usePathname();
  const routeProjectId =
    routeParams?.spaceId || pathname?.match(/^\/spaces\/([^/]+)/)?.[1] || '';
  const routePageId = useMemo(() => {
    const match = pathname?.match(/\/writing\/([^/]+)(?:\/history)?$/);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  }, [pathname]);
  const editorScope = useEditorScope({
    spaceId: propProjectId || routeProjectId,
    pageId: propPageId || routePageId,
  });

  const currentPageId = usePageStore((s) => s.currentPage?.id ?? '');
  const currentPageTitle = usePageStore((s) => s.currentPage?.title ?? '');
  const storePermissions = usePageStore((s) => s.permissions);

  const isPersonalSpace = !routeProjectId && editorScope.spaceKind === 'personal';
  const pageId = editorScope.rootPageId || currentPageId || '';
  const scopeSpaceId = editorScope.spaceId ?? '';
  const bootstrapTargetId = pageId || scopeSpaceId;
  const isProjectRoute = !pageId && Boolean(scopeSpaceId);

  const { data: hydratedPermissions } = useQuery({
    queryKey: ['history-page-permissions', bootstrapTargetId, pageId, scopeSpaceId, isProjectRoute],
    queryFn: async () => {
      if (typeof pagesService.bootstrap?.getEditorBootstrap !== 'function') return null;
      const data = await pagesService.bootstrap.getEditorBootstrap(bootstrapTargetId, {
        isProjectRoute,
      });
      if (data?.workspace) {
        usePageStore.getState().setWorkspaceContext({
          spaceId: data.workspace.spaceId,
          spaceType: data.workspace.spaceType ?? (scopeSpaceId ? 'project' : 'personal'),
          projectId:
            data.workspace.spaceType === 'project'
              ? data.workspace.spaceId
              : scopeSpaceId,
          projectName: data.workspace.spaceName ?? null,
          workspaceTitle: data.workspace.title,
          permissions: data.workspace.permissions,
          githubLink: data.workspace.githubLink ?? null,
        });
      }
      return data?.workspace?.permissions ?? null;
    },
    enabled: !isPersonalSpace && !storePermissions && !!bootstrapTargetId,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const effectivePermissions = storePermissions ?? hydratedPermissions ?? null;
  const normalizedRole = effectivePermissions?.role?.toLowerCase() ?? null;
  const canEditHistory =
    isPersonalSpace ||
    (effectivePermissions
      ? effectivePermissions.canEdit &&
        normalizedRole !== 'reviewer' &&
        normalizedRole !== 'viewer' &&
        normalizedRole !== 'revoked'
      : false);
  const canRestoreFullVersion =
    isPersonalSpace ||
    (effectivePermissions
      ? effectivePermissions.canEdit &&
        !['reviewer', 'viewer', 'revoked', 'contributor'].includes(normalizedRole || '')
      : false);
  const restoreDisabledReason = !canRestoreFullVersion
    ? normalizedRole === 'contributor'
      ? 'Only project coordinators or owners can restore an entire version'
      : 'View-only reviewers cannot restore versions'
    : undefined;

  const knownSpaceId = isPersonalSpace
    ? editorScope.spaceId
    : editorScope.spaceId;

  const { data: resolvedPage } = useQuery({
    queryKey: ['history-page-meta', pageId],
    queryFn: () => pagesService.docs.getById(pageId),
    enabled: (!knownSpaceId || !currentPageTitle) && !!pageId,
    staleTime: 5 * 60_000,
  });

  const spaceId = routeProjectId || (isPersonalSpace
    ? knownSpaceId || resolvedPage?.spaceId || (pageId ? PERSONAL_SPACE_PARAM : '')
    : knownSpaceId || extractProjectId(resolvedPage) || resolvedPage?.spaceId || '');
  const effectiveTitle = currentPageTitle || resolvedPage?.title || '';

  const handleBackToEditor = useCallback(() => {
    if (pageId) {
      router.push(
        buildPageScopeHref(pageId, {
          spaceKind: editorScope.spaceKind,
          spaceId: editorScope.spaceId,
        }),
      );
      return;
    }
    router.push(
      !isPersonalSpace && editorScope.spaceId
        ? `/spaces/${encodeURIComponent(editorScope.spaceId)}`
        : '/writing',
    );
  }, [editorScope.spaceId, editorScope.spaceKind, isPersonalSpace, pageId, router]);

  const state = useHistoryState(initialVersion);
  const [mobileDrawer, setMobileDrawer] = useState<'files' | 'versions' | null>(null);

  const actions = useHistoryActions({
    open: true,
    spaceId,
    pageId,
    projectTitle: effectiveTitle,
    targetVersion: state.targetVersion,
    customBaseVersion: state.customBaseVersion,
    activeFile: state.activeFile,
    onRestoredProject: () => {
      state.setConfirmRestore(false);
      handleBackToEditor();
    },
    onRestoredFile: () => {
      state.setConfirmFileRestore(false);
      handleBackToEditor();
    },
  });

  const targetVersionMeta = useMemo(
    () => actions.versions.find((v) => v.version === state.targetVersion) ?? null,
    [actions.versions, state.targetVersion],
  );
  const baseVersionMeta = useMemo(
    () =>
      state.customBaseVersion != null
        ? actions.versions.find((v) => v.version === state.customBaseVersion) ?? null
        : null,
    [actions.versions, state.customBaseVersion],
  );

  // Unified full file tree: all files in snapshot merged with diff metadata (including deleted files)
  const sidebarFiles = useMemo<FileTreeItem[]>(() => {
    const diffByPath = new Map(
      (actions.diffData?.files ?? []).map((f) => [f.path.replace(/^\//, ''), f]),
    );
    const seen = new Set<string>();
    const items: FileTreeItem[] = [];

    for (const rawPath of Object.keys(actions.snapshot?.files ?? {})) {
      const normalized = rawPath.replace(/^\//, '');
      seen.add(normalized);
      const diff = diffByPath.get(normalized);
      items.push({
        path: rawPath,
        status: diff?.status,
        additions: diff?.additions,
        deletions: diff?.deletions,
        isChanged: Boolean(diff),
      });
    }

    for (const diff of actions.diffData?.files ?? []) {
      const normalized = diff.path.replace(/^\//, '');
      if (!seen.has(normalized)) {
        seen.add(normalized);
        items.push({
          path: diff.path,
          status: diff.status,
          additions: diff.additions,
          deletions: diff.deletions,
          isChanged: true,
        });
      }
    }

    items.sort((a, b) => a.path.localeCompare(b.path));
    return items;
  }, [actions.snapshot, actions.diffData]);

  useHistoryAutoSelect(actions.versions, sidebarFiles, state);

  const activeFileDiff = useMemo(() => {
    if (!state.activeFile || !actions.diffData?.files?.length) return null;
    const normalized = state.activeFile.replace(/^\//, '');
    return actions.diffData.files.find((f) => f.path.replace(/^\//, '') === normalized) ?? null;
  }, [state.activeFile, actions.diffData]);
  const activeFileHasDiff = Boolean(activeFileDiff);
  const activeFileChangeCount = useMemo(
    () => countFileChanges(activeFileDiff),
    [activeFileDiff],
  );

  useEffect(() => {
    const t = effectiveTitle.trim();
    document.title = t ? `History · ${t} · Flux` : 'History · Flux';
  }, [effectiveTitle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [data-slot="popover-content"][data-state="open"], [data-slot="dropdown-menu-content"][data-state="open"], [data-radix-popper-content-wrapper] [data-state="open"]',
        )
      ) {
        return;
      }
      if (mobileDrawer !== null) {
        e.preventDefault();
        setMobileDrawer(null);
        return;
      }
      handleBackToEditor();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackToEditor, mobileDrawer]);

  const targetTimeLabel = formatShortTime(targetVersionMeta?.createdAt);
  const baseTimeLabel = formatShortTime(baseVersionMeta?.createdAt);
  const activeFileName = state.activeFile ? state.activeFile.replace(/^\//, '') : null;

  return (
    <div
      role="region"
      aria-label="Version History"
      className="flex flex-col w-full h-dvh bg-background overflow-hidden select-none font-sans"
    >
      {/* Top Header Bar */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-3 sm:px-4 h-11 border-b border-border bg-background shrink-0 select-none gap-3">
        <div className="col-start-1 flex items-center min-w-0 justify-self-start">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBackToEditor}
            className="h-8 -ml-1.5 px-2 gap-1.5 text-13 font-medium text-foreground hover:bg-muted cursor-pointer shrink-0"
            aria-label="Back to editor"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span>Back to editor</span>
          </Button>
        </div>

        <div className="col-start-2 min-w-0 max-w-[420px] flex items-center justify-center justify-self-center">
          <ProjectTitleDropdown />
        </div>
      </header>

      {/* Project Restore Confirmation Bar */}
      {canRestoreFullVersion && state.confirmRestore && state.targetVersion != null && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 bg-destructive/10 border-b border-destructive/20 text-xs shrink-0">
          <div className="flex items-center gap-2 text-foreground">
            <RotateCcw className="size-3.5 text-destructive shrink-0" />
            <span>
              Restore project to{' '}
              <span className="font-semibold">{targetTimeLabel || 'this version'}</span>?
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="destructive"
              size="sm"
              className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
              disabled={actions.restoreProject.isPending}
              onClick={() => actions.restoreProject.mutate(state.targetVersion!)}
            >
              {actions.restoreProject.isPending ? (
                <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
              ) : (
                <RotateCcw className="size-3" />
              )}
              <span>Confirm restore</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs cursor-pointer"
              onClick={() => state.setConfirmRestore(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Compact Tablet/Mobile Toggle Bar (< lg: avoids stacking 460px of sidebars above DiffPane) */}
      <div className="flex lg:hidden items-center justify-between gap-2 px-3 h-9 border-b border-border bg-panel shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Button variant="outline"
            type="button"
            aria-expanded={mobileDrawer === 'files'}
            onClick={() =>
              setMobileDrawer((prev) => (prev === 'files' ? null : 'files'))
            }
            className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal hover:bg-background', 'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-11 font-medium shrink-0 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
              mobileDrawer === 'files'
                ? 'bg-background text-foreground border-border'
                : 'bg-surface text-foreground/85 border-border/70 hover:bg-muted',
            )}
          >
            <Files className="size-3.5 shrink-0" />
            <span>Files ({sidebarFiles.length})</span>
          </Button>
          {state.activeFile && (
            <span className="font-mono text-11 text-muted-foreground truncate min-w-0">
              {state.activeFile.replace(/^\//, '')}
            </span>
          )}
        </div>

        <Button variant="outline"
          type="button"
          aria-expanded={mobileDrawer === 'versions'}
          onClick={() =>
            setMobileDrawer((prev) => (prev === 'versions' ? null : 'versions'))
          }
          className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal hover:bg-background', 'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-11 font-medium shrink-0 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
            mobileDrawer === 'versions'
              ? 'bg-background text-foreground border-border'
              : 'bg-surface text-foreground/85 border-border/70 hover:bg-muted',
          )}
        >
          <History className="size-3.5 shrink-0" />
          <span>Versions ({actions.versions.length})</span>
        </Button>
      </div>

      {/* Main 3-Column Body (Desktop >= lg; Overlay Drawers on < lg) */}
      <div className="relative flex flex-1 overflow-hidden min-h-0">
        {mobileDrawer !== null && (
          <div
            onClick={() => setMobileDrawer(null)}
            aria-hidden="true"
            className="lg:hidden absolute inset-0 z-30 bg-black/40"
          />
        )}

        <div
          className={cn(
            'h-full shrink-0',
            mobileDrawer === 'files'
              ? 'flex lg:flex absolute lg:relative inset-y-0 left-0 z-40 lg:z-auto w-[min(280px,calc(100vw-3rem))] lg:w-auto border-r border-border lg:border-r-0 shadow-raised-200 lg:shadow-none'
              : 'hidden lg:flex',
          )}
        >
          <FileTreeSidebar
            files={sidebarFiles}
            activeFilePath={state.activeFile}
            onSelectFile={(path) => {
              state.setActiveFile(path);
              setMobileDrawer(null);
            }}
            isLoading={actions.isLoadingSnapshot && sidebarFiles.length === 0}
            error={actions.snapshotError}
            onRetry={() => void actions.refetchSnapshot()}
          />
        </div>

        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {(targetTimeLabel || activeFileName) && (
            <div className="flex items-center justify-between gap-3 px-3 h-9 bg-surface border-b border-border shrink-0 text-12 text-muted-foreground select-none">
              <div className="min-w-0 truncate">
                {baseTimeLabel && targetTimeLabel ? (
                  <>
                    <span>Comparing </span>
                    <span className="font-medium">{baseTimeLabel}</span>
                    <span> → </span>
                    <span className="font-medium">{targetTimeLabel}</span>
                  </>
                ) : targetTimeLabel ? (
                  <>
                    <span>Viewing </span>
                    <span className="font-medium">{targetTimeLabel}</span>
                  </>
                ) : null}
              </div>
              {activeFileName && (
                <div className="shrink-0 truncate max-w-[45%]">
                  {activeFileDiff ? (
                    <>
                      <span>
                        {activeFileChangeCount}{' '}
                        {activeFileChangeCount === 1 ? 'change' : 'changes'} in{' '}
                      </span>
                      <span className="font-medium font-mono">
                        {activeFileName}
                      </span>
                    </>
                  ) : (
                    <span className="font-medium font-mono">
                      {activeFileName}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {activeFileHasDiff ? (
            <DiffPane
              diffData={actions.diffData}
              isLoadingDiff={actions.isLoadingDiff}
              error={actions.diffError}
              onRetry={() => void actions.refetchDiff()}
              activeFilePath={state.activeFile}
              selectedBaseVersion={actions.effectiveBaseVersion}
              selectedTargetVersion={state.targetVersion}
              onRestoreSingleFile={(v) => actions.restoreFile.mutate(v)}
              isRestoringSingleFile={actions.restoreFile.isPending}
              confirmingFileRestore={state.confirmFileRestore}
              setConfirmingFileRestore={state.setConfirmFileRestore}
              canRestoreFile={canEditHistory}
            />
          ) : (
            <SnapshotFileView
              snapshot={actions.snapshot}
              isLoading={actions.isLoadingSnapshot}
              error={actions.snapshotError}
              onRetry={() => void actions.refetchSnapshot()}
              activeFile={state.activeFile}
              version={state.targetVersion}
              versionLabel={
                targetVersionMeta?.labels?.[0]?.label?.trim()
                  ? `"${targetVersionMeta.labels[0].label.trim()}"`
                  : targetTimeLabel
              }
              isRestoring={actions.restoreFile.isPending}
              confirmRestore={state.confirmFileRestore}
              onConfirmRestoreChange={state.setConfirmFileRestore}
              onRestoreFile={(v) => actions.restoreFile.mutate(v)}
              canRestoreFile={canEditHistory}
            />
          )}
        </div>

        <div
          className={cn(
            'h-full shrink-0',
            mobileDrawer === 'versions'
              ? 'flex lg:flex absolute lg:relative inset-y-0 right-0 z-40 lg:z-auto w-[min(320px,calc(100vw-2.5rem))] lg:w-auto border-l border-border lg:border-l-0 shadow-raised-200 lg:shadow-none'
              : 'hidden lg:flex',
          )}
        >
          <TimelineSidebar
            versions={actions.versions}
            isLoadingVersions={actions.isLoadingVersions}
            error={actions.versionsError}
            onRetry={() => void actions.refetchVersions()}
            filter={state.filter}
            setFilter={state.setFilter}
            selectedTargetVersion={state.targetVersion}
            customBaseVersion={state.customBaseVersion}
            onSelectVersion={(v, shiftKey) => {
              state.selectVersion(v, shiftKey);
              if (!shiftKey) {
                setMobileDrawer(null);
              }
            }}
            onCompareFromVersion={(v) => state.compareFromVersion(v, actions.versions)}
            onClearCustomCompare={state.clearCustomCompare}
            onAddLabel={(version, label) => actions.addLabel.mutateAsync({ version, label })}
            onDeleteLabel={(labelId) => actions.deleteLabel.mutate(labelId)}
            onDownloadVersion={(v) => void actions.downloadZip(v)}
            onRestoreVersion={(v) => {
              if (!canRestoreFullVersion) return;
              state.requestRestoreVersion(v);
              setMobileDrawer(null);
            }}
            canRestoreVersion={canRestoreFullVersion}
            restoreDisabledReason={restoreDisabledReason}
            canManageLabels={canEditHistory}
            isAddingLabelLoading={actions.addLabel.isPending}
          />
        </div>
      </div>
    </div>
  );
}
