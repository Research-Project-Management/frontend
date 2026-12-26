/**
 * EditorArea.tsx
 *
 * Canonical Editor Area Container (Block 4: UI Features Layer).
 * Location: `features/editor/core/surface/EditorArea.tsx`
 *
 * Replaces legacy EditorColumn.
 * Integrates:
 * - Multi-file Tab Bar (with dirty indicators and 0ms switching).
 * - Breadcrumb Navigation (Project > Subfolder > File.tex).
 * - Scoped Format Toolbar (LaTeX formatting).
 * - CodeMirror 6 Surface (with LRU Cache, Diagnostics Gutter, Engine Adapter).
 * - Image Asset Viewer (ImagePanel).
 */

'use client';

import React from 'react';
import { AlertTriangle, FileCode2 } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Button } from '@/shared/components/ui/button';
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from '@/shared/components/ui/resizable';
import { cn } from '@/shared/lib/utils';

import { EditorPane } from './EditorPane';
import dynamic from 'next/dynamic';

const DocumentConflictDialog = dynamic(
  () => import('@/features/editor/shell/surface/modals/DocumentConflictDialog').then((m) => m.DocumentConflictDialog),
  { ssr: false }
);

const SymbolPalette = dynamic(
  () => import('@/features/editor/subsystems/insert').then((m) => m.SymbolPalette),
  { ssr: false },
);

import { useActiveDocument } from '@/features/editor/core/queries/useActiveDocument';
import {
  useWorkspaceStore,
  editorCommandBus,
  sessionCoordinator,
  isPrimaryModKey,
  DEFAULT_MAIN_FILE,
  lruDocumentCache,
  type DocumentConflict,
} from '@/features/editor/core';
import { useEditorScope } from '@/features/editor/core/hooks/useEditorScope';

interface EmptyEditorStateProps {
  onOpenDefaultFile?: () => void;
  fileName?: string;
}

function EmptyEditorState({ onOpenDefaultFile, fileName = DEFAULT_MAIN_FILE }: EmptyEditorStateProps) {
  return (
    <EmptyState
      variant="document"
      title="No file open"
      description="Select a document from the Files explorer or reopen the default document to start writing."
      action={
        onOpenDefaultFile ? (
          <Button
            size="sm"
            variant="outline"
            onClick={onOpenDefaultFile}
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
          >
            <FileCode2 className="size-3.5 shrink-0 opacity-70" />
            <span>Open {fileName}</span>
          </Button>
        ) : undefined
      }
    />
  );
}

function LoadingSkeleton() {
  return (
    <div className="h-full w-full flex flex-col bg-canvas">
      <div className="h-9 border-b border-border bg-secondary/40 flex items-center gap-2 px-3">
        <Skeleton className="h-4 w-4 rounded-sm" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-16" />
        <div className="flex-1" />
        <Skeleton className="h-5 w-5 rounded-sm" />
        <Skeleton className="h-5 w-5 rounded-sm" />
      </div>
      <div className="h-10 border-b border-border bg-background flex items-center gap-px px-2">
        {[100, 120, 80].map((w, i) => (
          <Skeleton key={i} className="h-6 rounded-md" style={{ width: w }} />
        ))}
      </div>
      <div className="flex-1 bg-[var(--editor-bg,hsl(var(--background)))] p-5 space-y-2.5">
        {Array.from({ length: 22 }).map((_, i) => {
          const widths = ['65%', '45%', '80%', '30%', '55%', '85%', '40%', '70%', '25%', '75%', '50%', '35%'];
          return (
            <div key={i} className="flex items-center gap-3">
              <span className="w-7 text-right">
                <Skeleton className="h-3 w-4 ml-auto opacity-40" />
              </span>
              <Skeleton className="h-3.5 rounded-sm" style={{ width: widths[i % widths.length] }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EditorArea() {
  const {
    isLoading,
    activePage,
    isAssetTab,
    displayPage,
    pageId,
    selectedAsset,
    selectFile,
    parentPage,
    childFiles,
  } = useActiveDocument();

  const editorSplitMode = useWorkspaceStore((s) => s.editorSplitMode);
  const editorSplitRatio = useWorkspaceStore((s) => s.editorSplitRatio);
  const activeEditorPane = useWorkspaceStore((s) => s.activeEditorPane);
  const secondaryFileId = useWorkspaceStore((s) => s.secondaryFileId);
  const secondaryActiveByProject = useWorkspaceStore((s) => s.secondaryActiveByProject);
  const setEditorSplitRatio = useWorkspaceStore((s) => s.setEditorSplitRatio);
  const setActiveEditorPane = useWorkspaceStore((s) => s.setActiveEditorPane);
  const setSecondaryFileId = useWorkspaceStore((s) => s.setSecondaryFileId);
  const setSecondaryActiveTab = useWorkspaceStore((s) => s.setSecondaryActiveTab);
  const setEditorSplitMode = useWorkspaceStore((s) => s.setEditorSplitMode);

  const effectiveSecondaryFileId =
    (pageId ? secondaryActiveByProject[pageId] : undefined) ?? secondaryFileId;

  const isSecondaryDeleted = Boolean(
    effectiveSecondaryFileId && sessionCoordinator.isDocDeleted(effectiveSecondaryFileId),
  );

  const secondaryFile = React.useMemo(() => {
    if (effectiveSecondaryFileId) {
      if (isSecondaryDeleted) return null;
      if (parentPage && parentPage.id === effectiveSecondaryFileId) return parentPage;
      const found = childFiles.find((f) => f.id === effectiveSecondaryFileId);
      if (found) return found;
      const cached = lruDocumentCache.getModel(effectiveSecondaryFileId);
      if (cached) {
        return {
          id: effectiveSecondaryFileId,
          title: cached.filePath || effectiveSecondaryFileId,
          path: cached.filePath || effectiveSecondaryFileId,
          content: cached.content,
        };
      }
      return null;
    }
    return childFiles.find((f) => f.id !== displayPage?.id) ?? parentPage ?? displayPage ?? null;
  }, [effectiveSecondaryFileId, isSecondaryDeleted, childFiles, parentPage, displayPage]);

  // If the secondary split file was deleted and no replacement was chosen, close split mode cleanly
  React.useEffect(() => {
    if (isLoading || editorSplitMode === 'none') return;
    if (effectiveSecondaryFileId && (isSecondaryDeleted || (parentPage && !secondaryFile))) {
      if (pageId) {
        setSecondaryActiveTab(pageId, null);
      }
      setSecondaryFileId(null);
      setEditorSplitMode('none');
      setActiveEditorPane('primary');
    }
  }, [
    isLoading,
    editorSplitMode,
    effectiveSecondaryFileId,
    isSecondaryDeleted,
    parentPage,
    secondaryFile,
    pageId,
    setSecondaryActiveTab,
    setSecondaryFileId,
    setEditorSplitMode,
    setActiveEditorPane,
  ]);

  const allSelectableFiles = React.useMemo(() => {
    const list: Array<{ id: string; title?: string; filename?: string; name?: string }> = [];
    if (parentPage) {
      list.push({
        id: parentPage.id,
        title: parentPage.title || 'main.tex',
      });
    }
    for (const cf of childFiles) {
      if (!parentPage || cf.id !== parentPage.id) {
        list.push({
          id: cf.id,
          title: cf.title || ('name' in cf && typeof cf.name === 'string' && cf.name ? cf.name : cf.id),
        });
      }
    }
    return list;
  }, [parentPage, childFiles]);

  const handleOpenDefault = React.useCallback(() => {
    if (pageId) {
      selectFile(pageId);
    }
  }, [pageId, selectFile]);

  const editorScope = useEditorScope({ pageId });
  const effectiveProjectId = editorScope.projectId || pageId;

  // Surface divergent local/server drafts via a non-blocking banner; open diff/merge modal on demand.
  const [activeConflict, setActiveConflict] = React.useState<DocumentConflict | null>(null);
  const [conflictDialogOpen, setConflictDialogOpen] = React.useState(false);
  const [symbolPaletteOpen, setSymbolPaletteOpen] = React.useState(false);

  React.useEffect(() => {
    const unsubOpen = editorCommandBus.subscribe('dialog:open', (cmd) => {
      if (cmd.dialog === 'symbol-palette') {
        setSymbolPaletteOpen((prev) => (cmd.payload?.forceOpen ? true : !prev));
      }
    });
    const unsubClose = editorCommandBus.subscribe('dialog:close', (cmd) => {
      if (!cmd.dialog || cmd.dialog === 'symbol-palette') {
        setSymbolPaletteOpen(false);
      }
    });
    return () => {
      unsubOpen();
      unsubClose();
    };
  }, []);

  React.useEffect(() => {
    return sessionCoordinator.onConflict((conflict) => {
      setActiveConflict(conflict);
    });
  }, []);

  // Global shortcut (Ctrl+\ / Cmd+\) -> Split Editor Pane
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const modKey = isPrimaryModKey(e);

      if (modKey && (e.key === '\\' || e.code === 'Backslash')) {
        e.preventDefault();
        const currentMode = useWorkspaceStore.getState().editorSplitMode;
        if (currentMode === 'none') {
          const otherFile = childFiles.find((f) => f.id !== displayPage?.id);
          const targetId = otherFile?.id || parentPage?.id || displayPage?.id;
          if (targetId) {
            setSecondaryFileId(targetId);
          }
          setEditorSplitMode('vertical');
          setActiveEditorPane('secondary');
        } else {
          editorCommandBus.dispatch({ type: 'editor:close-split' });
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [childFiles, displayPage?.id, parentPage?.id, setActiveEditorPane, setEditorSplitMode, setSecondaryFileId]);

  if (isLoading) return <LoadingSkeleton />;

  if (!activePage) {
    return (
      <div className="flex items-center justify-center h-full bg-canvas">
        <EmptyState
          variant="files"
          title="No file open"
          description="Select or create a file in the explorer to start editing."
        />
      </div>
    );
  }

  return (
    <div className="flex-1 h-full w-full flex flex-col bg-canvas min-h-0">
      {/* ── Non-blocking Conflict Banner (Overleaf-style) ────────────────── */}
      {activeConflict && (
        <div
          role="status"
          data-testid="document-conflict-banner"
          className="shrink-0 flex items-center justify-between gap-3 border-b border-warning/30 bg-warning/10 px-3 py-1.5 text-12 text-foreground"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="size-3.5 shrink-0 text-warning" />
            <span className="truncate">
              <span className="font-mono font-medium">{displayPage?.title || 'main.tex'}</span> has a newer version on the server.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-12 cursor-pointer"
              onClick={() => setConflictDialogOpen(true)}
              data-testid="btn-review-conflict"
            >
              Review
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-12 cursor-pointer"
              onClick={() => {
                sessionCoordinator.resolveConflict(activeConflict.fileId, 'take-remote');
                setActiveConflict(null);
                setConflictDialogOpen(false);
              }}
            >
              Use server
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 px-2.5 text-12 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => {
                sessionCoordinator.resolveConflict(activeConflict.fileId, 'keep-local');
                setActiveConflict(null);
                setConflictDialogOpen(false);
              }}
            >
              Keep mine
            </Button>
          </div>
        </div>
      )}

      {/* ── Document Conflict Dialog (opened on demand via Review) ───────── */}
      {activeConflict && conflictDialogOpen && (
        <DocumentConflictDialog
          open={conflictDialogOpen}
          conflict={activeConflict}
          fileName={displayPage?.title || 'main.tex'}
          onResolve={(resolution, mergedContent) => {
            sessionCoordinator.resolveConflict(activeConflict.fileId, resolution, mergedContent);
            setActiveConflict(null);
            setConflictDialogOpen(false);
          }}
          onClose={() => setConflictDialogOpen(false)}
        />
      )}

      {/* ── Core Editor Body (Split-Aware: 1 or 2 Panes) ───────────────────── */}
      <div className="flex-1 min-h-0 min-w-0 w-full h-full flex flex-col">
        {!displayPage && !isAssetTab ? (
          <EmptyEditorState
            onOpenDefaultFile={handleOpenDefault}
            fileName="main.tex"
          />
        ) : editorSplitMode !== 'none' ? (
          <ResizablePanelGroup
            orientation={editorSplitMode === 'horizontal' ? 'vertical' : 'horizontal'}
            className={cn(
              'h-full w-full min-h-0 min-w-0',
              editorSplitMode === 'horizontal' && 'flex-col',
            )}
            onLayout={(layout) => {
              const primarySize = layout.primary ?? Object.values(layout)[0];
              if (primarySize !== undefined) {
                setEditorSplitRatio(primarySize / 100);
              }
            }}
          >
            <ResizablePanel
              id="primary"
              defaultSize={Math.round((editorSplitRatio || 0.5) * 100)}
              minSize={20}
              maxSize={80}
              className="h-full w-full flex flex-col min-h-0 min-w-0"
            >
              <EditorPane
                paneId="primary"
                file={isAssetTab ? selectedAsset : displayPage}
                projectId={effectiveProjectId}
                rootPageId={pageId}
                isActivePane={activeEditorPane === 'primary'}
                isSplitActive={true}
                availableFiles={allSelectableFiles}
                onFocusPane={() => setActiveEditorPane('primary')}
                onCloseSplit={() => {
                  if (secondaryFile?.id) {
                    selectFile(secondaryFile.id);
                  }
                  editorCommandBus.dispatch({ type: 'editor:close-split' });
                }}
                onSwapPanes={() => editorCommandBus.dispatch({ type: 'editor:swap-panes' })}
                onSelectFile={(selectedId) => selectFile(selectedId)}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel
              id="secondary"
              defaultSize={Math.round((1 - (editorSplitRatio || 0.5)) * 100)}
              minSize={20}
              maxSize={80}
              className="h-full w-full flex flex-col min-h-0 min-w-0"
            >
              <EditorPane
                paneId="secondary"
                file={secondaryFile}
                projectId={effectiveProjectId}
                rootPageId={pageId}
                isActivePane={activeEditorPane === 'secondary'}
                isSplitActive={true}
                availableFiles={allSelectableFiles}
                onFocusPane={() => setActiveEditorPane('secondary')}
                onCloseSplit={() => editorCommandBus.dispatch({ type: 'editor:close-split' })}
                onSwapPanes={() => editorCommandBus.dispatch({ type: 'editor:swap-panes' })}
                onSelectFile={(selectedId) => {
                  if (pageId) {
                    setSecondaryActiveTab(pageId, selectedId);
                  }
                  setSecondaryFileId(selectedId);
                }}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          <EditorPane
            paneId="primary"
            file={isAssetTab ? selectedAsset : displayPage}
            projectId={effectiveProjectId}
            rootPageId={pageId}
            isActivePane={true}
            isSplitActive={false}
            availableFiles={allSelectableFiles}
            onFocusPane={() => setActiveEditorPane('primary')}
            onSelectFile={(selectedId) => selectFile(selectedId)}
          />
        )}
      </div>

      {/* ── Bottom-Docked Symbol Palette ─────────────────────────────────── */}
      {symbolPaletteOpen && (
        <SymbolPalette
          open={symbolPaletteOpen}
          onClose={() => setSymbolPaletteOpen(false)}
          onInsert={(symbol) => {
            editorCommandBus.dispatch({ type: 'editor:insert-text', text: symbol });
            editorCommandBus.dispatch({ type: 'editor:focus' });
          }}
        />
      )}
    </div>
  );
}

export default EditorArea;
