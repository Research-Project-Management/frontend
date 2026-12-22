'use client';

/**
 * EditorPane.tsx
 *
 * Atomic Editor Pane Container (Layer 5: Presentation Layer).
 * Location: `features/editor/core/surface/EditorPane.tsx`
 *
 * Responsible for rendering an isolated editor surface:
 * - Tab header or pane header (with split controls & mode switcher).
 * - CodeMirror 6 or Visual Editor view for the specific document.
 * - Image asset viewer for static graphics.
 * - Collaboration presence and awareness scoped to this pane.
 */

import React, { useSyncExternalStore } from 'react';
import { ArrowLeftRight, X, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import dynamic from 'next/dynamic';
import Tabs from './EditorTabs';
import { CodeMirrorView } from './CodeMirrorView';
import { getFileIcon } from '@/features/editor/core/surface/file-icon';

const ImagePanel = dynamic(
  () => import('./ImagePanel').then((m) => m.ImagePanel),
  { ssr: false }
);

const BibVisualEditor = dynamic(
  () => import('@/features/editor/subsystems/citation').then((m) => m.BibVisualEditor),
  { ssr: false }
);

import { EditorToolbar } from './EditorToolbar';
import { EditorContextMenu } from './EditorContextMenu';
import { PageExperimentDriftBanner } from './PageExperimentDriftBanner';
import {
  useSettingsStore,
  useDocumentCollaborationStore,
  sessionCoordinator,
  setActiveEditorEngine,
  getEditorEngineForFile,
} from '@/features/editor/core';
import { useEffectiveSessionMode } from '@/features/editor/core/store/editor.store';
import {
  deriveServerPermissionGrant,
  isEffectiveSessionReadOnly,
  resolveEffectiveSessionMode,
  type WorkspacePermissionsSnapshot,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import { useEditorCollaboration } from '@/features/editor/core/hooks/useCollaboration';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  extractDocumentContentString,
  type AssetInfo,
  type Page,
  type PageFile,
} from '@/features/editor/domain/types/core.types';

interface EditorPaneFileItem {
  id: string;
  title?: string;
  filename?: string;
  name?: string;
}

export interface EditorPaneProps {
  paneId: 'primary' | 'secondary';
  file?: Page | PageFile | AssetInfo | null;
  projectId?: string;
  rootPageId?: string;
  isActivePane: boolean;
  isSplitActive: boolean;
  availableFiles?: EditorPaneFileItem[];
  onFocusPane?: () => void;
  onCloseSplit?: () => void;
  onSwapPanes?: () => void;
  onSelectFile?: (fileId: string) => void;
}

export function resolveEffectiveReadOnly(
  isLocked: boolean,
  permissions?: WorkspacePermissionsSnapshot | null,
): boolean {
  const grant = deriveServerPermissionGrant(permissions);
  const effective = resolveEffectiveSessionMode({
    grant,
    userModeIntent: isLocked ? 'viewing' : 'editing',
    permissions,
  });
  return isEffectiveSessionReadOnly(effective);
}

interface ResolvedEditorSurface {
  readonly kind: 'asset' | 'document';
  readonly filePath: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: unknown;
}

function resolveEditorSurface(
  file: EditorPaneProps['file'],
): ResolvedEditorSurface {
  if (!file) {
    return {
      kind: 'document',
      filePath: 'main.tex',
      fileName: 'main.tex',
      mimeType: '',
      content: undefined,
    };
  }
  const hasFilename = 'filename' in file;
  const fileName =
    ('title' in file && file.title) ||
    (hasFilename && file.filename) ||
    'main.tex';
  const filePath =
    ('path' in file && typeof file.path === 'string' && file.path) || fileName;
  const mimeType =
    'mimeType' in file && typeof file.mimeType === 'string' ? file.mimeType : '';
  const isAsset = Boolean(
    hasFilename ||
      (mimeType &&
        !mimeType.startsWith('text/') &&
        !/\.(tex|bib|sty|cls|md|txt)$/i.test(fileName)),
  );
  const content = 'content' in file ? file.content : undefined;
  return {
    kind: isAsset ? 'asset' : 'document',
    filePath,
    fileName,
    mimeType,
    content,
  };
}

export function EditorPane({
  paneId,
  file,
  projectId = '',
  rootPageId = '',
  isActivePane,
  isSplitActive,
  availableFiles = [],
  onFocusPane,
  onCloseSplit,
  onSwapPanes,
  onSelectFile,
}: EditorPaneProps) {
  const showEditorTabs = useSettingsStore((s) => s.showEditorTabs);
  const effectiveSession = useEffectiveSessionMode();
  const effectiveReadOnly = isEffectiveSessionReadOnly(effectiveSession);

  const fileId = file?.id;
  const surface = resolveEditorSurface(file);
  const { filePath, fileName } = surface;
  const isAsset = surface.kind === 'asset';

  // Content resolution with LRU cache as single source of truth & reactive dirty tracking
  const cachedModel = fileId ? lruDocumentCache.getModel(fileId) : null;
  const isDirty = useSyncExternalStore(
    lruDocumentCache.subscribe,
    () => (fileId ? lruDocumentCache.isDirty(fileId) : false),
    () => false,
  );
  const fallbackContent = extractDocumentContentString(surface.content);
  const rawContent =
    cachedModel?.content !== undefined && (cachedModel.content.length > 0 || !fallbackContent)
      ? cachedModel.content
      : fallbackContent;

  const collabEnabled = Boolean(fileId && projectId && !isAsset);
  // Realtime Yjs collaboration
  const { yText, awareness, isSynced: realtimeSynced, status: realtimeStatus } = useEditorCollaboration({
    projectId,
    fileId,
    initialValue: rawContent,
    enabled: collabEnabled,
  });

  // A non-empty initial Yjs text can exist before the server sync completes.
  // Treating that state as persisted realtime would skip REST autosave and lose
  // the first edit after opening a newly created page.
  const isRealtimeConnected =
    Boolean(yText) && realtimeStatus === 'connected' && realtimeSynced;

  React.useEffect(() => {
    if (!fileId) return;
    sessionCoordinator.setRealtimeConnected(fileId, isRealtimeConnected);
  }, [fileId, isRealtimeConnected]);

  React.useEffect(() => {
    if (!isActivePane) return;
    useDocumentCollaborationStore
      .getState()
      .setRealtimeStatus(collabEnabled ? realtimeStatus : null);
    if (collabEnabled && realtimeStatus === 'connected') {
      useDocumentCollaborationStore.getState().setRealtimeSessionEstablished(true);
    }
    return () => {
      useDocumentCollaborationStore.getState().setRealtimeStatus(null);
    };
  }, [isActivePane, collabEnabled, realtimeStatus]);

  React.useEffect(() => {
    if (!isActivePane || !collabEnabled || !fileId) return undefined;
    return () => {
      useDocumentCollaborationStore.getState().setRealtimeSessionEstablished(false);
    };
  }, [collabEnabled, fileId, isActivePane]);

  const handleSyncFocus = () => {
    onFocusPane?.();
    if (fileId) {
      const engine = getEditorEngineForFile(fileId);
      if (engine) {
        setActiveEditorEngine(engine);
      }
    }
  };

  const editorMode = useSettingsStore((s) => s.editorMode);
  const isBibFile = Boolean(fileId && !isAsset && fileName.toLowerCase().endsWith('.bib'));
  const isBibVisualMode = isBibFile && editorMode === 'visual';
  const [bibVisualEdit, setBibVisualEdit] = React.useState<{
    fileId: string | undefined;
    baseContent: string;
    value: string;
  } | null>(null);

  const bibVisualValue =
    bibVisualEdit &&
    bibVisualEdit.fileId === fileId &&
    bibVisualEdit.baseContent === rawContent
      ? bibVisualEdit.value
      : isBibVisualMode && fileId
        ? (getEditorEngineForFile(fileId)?.getContent() || rawContent)
        : rawContent;

  const handleBibVisualChange = (nextBibtex: string) => {
    if (effectiveReadOnly) return;
    setBibVisualEdit({ fileId, baseContent: rawContent, value: nextBibtex });
    if (fileId) {
      getEditorEngineForFile(fileId)?.setContent(nextBibtex);
    }
  };

  const { icon: ActiveFileIcon } = getFileIcon(fileName, { monochrome: true });
  const tabAvailableFiles = React.useMemo(
    () =>
      availableFiles?.map((f) => ({
        id: f.id,
        title: f.title || f.filename || f.name || f.id,
      })),
    [availableFiles],
  );

  return (
    <div
      onMouseDown={handleSyncFocus}
      onClick={handleSyncFocus}
      className="flex-1 h-full w-full flex flex-col bg-canvas min-h-0 min-w-0 duration-0"
    >
      {/* ── Pane Header ────────────────────────────────────────────────────── */}
      {isSplitActive ? (
        <div className="flex items-center justify-between h-9 px-3 bg-surface border-b border-border shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0">
            {/* Document Switcher Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit shrink flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-sm hover:bg-muted text-xs font-medium text-foreground truncate max-w-[200px] outline-none focus-visible:ring-1 focus-visible:ring-border duration-0 cursor-pointer group"
                  aria-label="Switch file"
                >
                  <ActiveFileIcon className="size-3.5 text-foreground shrink-0" />
                  <span className="truncate">{fileName}</span>
                  <ChevronDown className="size-3 text-muted-foreground shrink-0 opacity-60 group-hover:opacity-100 duration-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 max-h-72 overflow-y-auto z-50">
                <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Files</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {availableFiles.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">No other files</div>
                ) : (
                  availableFiles.map((f) => {
                    const title = f.title || f.filename || f.name || f.id;
                    const isCurrent = f.id === fileId;
                    const { icon: ItemFileIcon } = getFileIcon(title, { monochrome: true });
                    return (
                      <DropdownMenuItem
                        key={f.id}
                        onClick={() => onSelectFile?.(f.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 text-xs cursor-pointer duration-0',
                          isCurrent && 'font-semibold text-foreground bg-muted/60'
                        )}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <ItemFileIcon className="size-3.5 shrink-0 text-foreground" />
                          <span className="truncate">{title}</span>
                        </div>
                        {isCurrent && <Check className="size-3.5 shrink-0 text-foreground" />}
                      </DropdownMenuItem>
                    );
                  })
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {isDirty && (
              <span className="size-1.5 rounded-full bg-primary shrink-0" title="Unsaved changes" />
            )}
          </div>

          <div className="flex items-center gap-1">
            {onSwapPanes && (
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onSwapPanes();
                }}
                className="size-7 text-muted-foreground hover:text-foreground hover:bg-muted duration-0"
                title="Swap split panes"
                aria-label="Swap split panes"
              >
                <ArrowLeftRight className="size-3.5" />
              </Button>
            )}
            {onCloseSplit && (
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseSplit();
                }}
                className="size-7 text-muted-foreground hover:text-foreground hover:bg-muted duration-0"
                title="Close split pane"
                aria-label="Close split pane"
              >
                <X className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
      ) : showEditorTabs && fileId ? (
        <Tabs
          rootPageId={rootPageId || projectId}
          activeFileId={fileId}
          availableFiles={tabAvailableFiles}
        />
      ) : !showEditorTabs && fileId ? (
        <div className="flex items-center h-8 bg-surface border-b border-border px-3 shrink-0 gap-2">
          <span className="text-xs font-medium text-muted-foreground">{fileName}</span>
        </div>
      ) : null}

      {/* ── Editor Body Surface ────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-canvas overflow-hidden">
        {isAsset && file ? (
          <ImagePanel
            asset={
              'filename' in file
                ? file
                : {
                    id: file.id,
                    filename: file.title || 'asset',
                    size:
                      'size' in file && typeof file.size === 'number'
                        ? file.size
                        : undefined,
                    mimeType:
                      'mimeType' in file && typeof file.mimeType === 'string'
                        ? file.mimeType
                        : undefined,
                  }
            }
          />
        ) : fileId ? (
          <div onMouseDown={handleSyncFocus} className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-canvas overflow-hidden">
            <EditorToolbar readOnly={effectiveReadOnly} />
            <PageExperimentDriftBanner
              rootPageId={rootPageId}
              projectId={projectId}
              filePath={filePath}
              rawContent={rawContent}
              readOnly={effectiveReadOnly}
            />
            {isBibVisualMode && (
              <BibVisualEditor
                value={bibVisualValue}
                readOnly={effectiveReadOnly}
                onChange={handleBibVisualChange}
              />
            )}
            <div
              className={cn(
                'flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden',
                isBibVisualMode && 'hidden',
              )}
            >
              <EditorContextMenu>
                <CodeMirrorView
                  key={paneId || 'primary'}
                  fileId={fileId}
                  filePath={filePath}
                  value={rawContent}
                  readOnly={effectiveReadOnly}
                  yText={yText}
                  awareness={awareness}
                  isRealtimeConnected={isRealtimeConnected}
                  projectId={projectId}
                  isActive={isActivePane}
                  isSecondary={paneId === 'secondary'}
                />
              </EditorContextMenu>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full p-4 text-center">
            <p className="text-xs text-muted-foreground">No file open in this pane</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default EditorPane;
