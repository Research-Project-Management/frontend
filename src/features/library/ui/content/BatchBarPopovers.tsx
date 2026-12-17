'use client';

import React, { useMemo, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import {
  FolderMinus,
  Trash2,
  Folder,
  Quote,
  Download,
  RotateCcw,
  GitMerge,
  ShieldAlert,
  Star,
  Award,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';
import { executeDownloadFormatFile } from '@/features/library/core/coordinator/citation.coordinator';
import { getCollectionAncestorPath } from '@/features/library/core/view-models/library.view-model';
import type {
  Collection,
  CslStyle,
  Item,
} from '@/features/library/types/core.types';
import { Input } from '@/shared/components/ui/input';

interface BatchMoveCollectionPopoverProps {
  isUnfiledView?: boolean;
  isAllProcessingSelected: boolean;
  canMoveToRootUnfiled?: boolean;
  isProjectSpace?: boolean;
  rootLibraryName?: string;
  targetableCollections: Collection[];
  allCollections?: Collection[];
  onBatchMove: (collectionId: string | null) => void;
  onBatchAssign?: (collectionId: string, collectionName?: string) => void;
}

export function BatchMoveCollectionPopover({
  isUnfiledView: _isUnfiledView = false,
  isAllProcessingSelected,
  canMoveToRootUnfiled = false,
  isProjectSpace = false,
  rootLibraryName,
  targetableCollections,
  allCollections,
  onBatchMove,
  onBatchAssign,
}: BatchMoveCollectionPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const collectionBreadcrumbMap = useMemo(() => {
    const sourceList = allCollections && allCollections.length > 0 ? allCollections : targetableCollections;
    const byId = new Map<string, Collection>();
    for (const c of sourceList) {
      if (c.id) byId.set(c.id, c);
    }
    const memo = new Map<string, string>();
    const labels = new Map<string, string>();
    for (const c of targetableCollections) {
      const ancestor = getCollectionAncestorPath(c.id, byId, memo);
      labels.set(c.id, ancestor ? `${ancestor} / ${c.name}` : c.name);
    }
    return labels;
  }, [allCollections, targetableCollections]);

  const filteredTargetable = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return targetableCollections;
    return targetableCollections.filter((c) => {
      const fullLabel = collectionBreadcrumbMap.get(c.id) || c.name;
      return (
        c.name.toLowerCase().includes(normalized) ||
        fullLabel.toLowerCase().includes(normalized)
      );
    });
  }, [targetableCollections, collectionBreadcrumbMap, query]);

  if (targetableCollections.length === 0 && !canMoveToRootUnfiled) return null;

  const effectiveRootLabel =
    rootLibraryName || (isProjectSpace ? 'Project Library (Unfiled)' : 'My Library (Unfiled)');

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery('');
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none relative before:absolute before:-inset-1 md:before:hidden"
        >
          <Folder className="size-3.5 text-foreground shrink-0" />
          <span>Add to</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        side="top"
        sideOffset={8}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-64 p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 space-y-0.5 max-h-64 overflow-y-auto"
      >
        {targetableCollections.length > 5 && (
          <div
            className="flex items-center gap-1.5 px-2 h-7 mb-1 border-b border-border/60"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
                e.stopPropagation();
              }
            }}
          >
            <Search className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter collections..."
              aria-label="Filter collections"
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-11 text-foreground placeholder:text-muted-foreground outline-none border-none"
            />
            {query && (
              <Button variant="ghost"
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear collection filter"
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4 flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3" strokeWidth={1.5} />
              </Button>
            )}
          </div>
        )}
        {canMoveToRootUnfiled && !query.trim() && (
          <>
            <DropdownMenuItem
              onClick={() => onBatchMove(null)}
              className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
            >
              <Folder className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span className="truncate" title={effectiveRootLabel}>
                {effectiveRootLabel}
              </span>
            </DropdownMenuItem>
            {filteredTargetable.length > 0 && <div className="mx-1 h-px my-1 bg-border" />}
          </>
        )}
        {filteredTargetable.length === 0 ? (
          <div className="px-2 py-2.5 text-center text-11 text-muted-foreground">
            No matching collections
          </div>
        ) : (
          filteredTargetable.map((c) => {
            const fullLabel = collectionBreadcrumbMap.get(c.id) || c.name;
            return (
              <DropdownMenuItem
                key={c.id}
                onClick={() => {
                  if (onBatchAssign) {
                    onBatchAssign(c.id, c.name);
                  } else {
                    onBatchMove(c.id);
                  }
                }}
                className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
              >
                <Folder
                  className="size-4 text-foreground shrink-0"
                  strokeWidth={1.5}
                />
                <span className="truncate" title={fullLabel}>
                  {fullLabel}
                </span>
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface BatchCitationExportPopoversProps {
  citationStyles: Array<{ id: string; label: string }>;
  resolvedItems: Item[];
  effectiveSpaceId: string;
  retractedCount: number;
  onCopyMultiCite: (style: CslStyle) => void;
  onCopyInTextCite: (style: CslStyle) => void;
  onExportAllBibtex: () => void;
  onDownloadBibFile: () => void;
}

export function BatchCitationExportPopovers({
  citationStyles,
  resolvedItems,
  effectiveSpaceId,
  retractedCount,
  onCopyMultiCite,
  onCopyInTextCite,
  onExportAllBibtex,
  onDownloadBibFile,
}: BatchCitationExportPopoversProps) {
  return (
    <>
      {/* Copy Multi Citation Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
            aria-label="Copy citation"
          >
            <Quote className="size-3.5 shrink-0 text-foreground" />
            <span>Copy citation</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="center"
          side="top"
          sideOffset={8}
          className="w-auto min-w-[200px] max-w-[300px] p-1.5 space-y-0.5 bg-popover border border-border rounded-md shadow-raised-200 max-h-80 overflow-y-auto"
        >
          <div className="px-2.5 py-1 text-11 font-medium text-muted-foreground select-none">
            Bibliography
          </div>
          {citationStyles.map((style) => (
            <DropdownMenuItem
              key={style.id}
              onClick={() => onCopyMultiCite(style.id)}
              className="h-8 gap-2 px-2.5 text-13 cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors whitespace-nowrap"
            >
              <span>{style.label}</span>
            </DropdownMenuItem>
          ))}

          <div className="mx-1 h-px my-1 bg-border" />
          <div className="px-2.5 py-1 text-11 font-medium text-muted-foreground select-none">
            In-Text Citation
          </div>
          {citationStyles.slice(0, 4).map((style) => (
            <DropdownMenuItem
              key={`in-text-${style.id}`}
              onClick={() => onCopyInTextCite(style.id)}
              className="h-8 gap-2 px-2.5 text-13 cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors whitespace-nowrap"
            >
              <span>{style.label} (In-Text)</span>
            </DropdownMenuItem>
          ))}

          <div className="mx-1 h-px my-1 bg-border" />

          <DropdownMenuItem
            onClick={onExportAllBibtex}
            className="h-8 gap-2 px-2.5 text-13 cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors whitespace-nowrap font-mono text-11"
          >
            <span>BibTeX</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => onCopyMultiCite('latex')}
            className="h-8 gap-2 px-2.5 text-13 cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors whitespace-nowrap font-mono text-11"
          >
            <span>LaTeX \cite</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Export Dropdown (.bib, .ris, .json, .csv, .md) */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
          >
            <Download className="size-3.5 shrink-0 text-foreground" />
            <span>Export</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="center"
          side="top"
          sideOffset={8}
          className="w-48 p-1.5 space-y-0.5 bg-popover border border-border rounded-md shadow-raised-200"
        >
          <DropdownMenuItem
            onClick={onDownloadBibFile}
            className="h-8 gap-2 px-2.5 text-12 cursor-pointer text-foreground rounded-md hover:bg-muted"
          >
            <span>BibTeX (.bib)</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void executeDownloadFormatFile(
                resolvedItems,
                effectiveSpaceId,
                'ris',
                retractedCount,
              )
            }
            className="h-8 gap-2 px-2.5 text-12 cursor-pointer text-foreground rounded-md hover:bg-muted"
          >
            <span>RIS (.ris)</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void executeDownloadFormatFile(
                resolvedItems,
                effectiveSpaceId,
                'csl_json',
                retractedCount,
              )
            }
            className="h-8 gap-2 px-2.5 text-12 cursor-pointer text-foreground rounded-md hover:bg-muted"
          >
            <span>CSL-JSON (.json)</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void executeDownloadFormatFile(
                resolvedItems,
                effectiveSpaceId,
                'csv',
                retractedCount,
              )
            }
            className="h-8 gap-2 px-2.5 text-12 cursor-pointer text-foreground rounded-md hover:bg-muted"
          >
            <span>CSV Table (.csv)</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void executeDownloadFormatFile(
                resolvedItems,
                effectiveSpaceId,
                'markdown',
                retractedCount,
              )
            }
            className="h-8 gap-2 px-2.5 text-12 cursor-pointer text-foreground rounded-md hover:bg-muted"
          >
            <span>Markdown (.md)</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

interface BatchSmartViewActionsProps {
  effectiveIsTrash: boolean;
  isDuplicatesView: boolean;
  isStarredView: boolean;
  isMyPublicationsView: boolean;
  isRetractedView: boolean;
  canEdit: boolean;
  selectedCount: number;
  isAllProcessingSelected: boolean;
  isCheckingRetraction?: boolean;
  isUnflaggingRetraction?: boolean;
  onBatchMerge?: () => void;
  onBatchUnstar?: () => Promise<void> | void;
  onBatchRemoveFromMyPublications?: () => Promise<void> | void;
  onBatchRecheckRetraction?: () => Promise<void> | void;
  onBatchClearRetractionFlags?: () => Promise<void> | void;
}

export function BatchSmartViewActions({
  effectiveIsTrash,
  isDuplicatesView,
  isStarredView,
  isMyPublicationsView,
  isRetractedView,
  canEdit,
  selectedCount,
  isAllProcessingSelected,
  isCheckingRetraction,
  isUnflaggingRetraction,
  onBatchMerge,
  onBatchUnstar,
  onBatchRemoveFromMyPublications,
  onBatchRecheckRetraction,
  onBatchClearRetractionFlags,
}: BatchSmartViewActionsProps) {
  if (effectiveIsTrash || !canEdit) return null;

  return (
    <>
      {/* Merge Duplicates Button — Strictly ONLY on Duplicate Items page */}
      {isDuplicatesView && onBatchMerge && selectedCount >= 2 && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          onClick={onBatchMerge}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <GitMerge className="size-3.5 shrink-0 text-foreground" />
          <span>Merge {selectedCount} items</span>
        </Button>
      )}

      {/* Starred Items Page Action: Remove from Starred */}
      {isStarredView && onBatchUnstar && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          onClick={() => void onBatchUnstar()}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <Star className="size-3.5 shrink-0 text-foreground" />
          <span>Unstar</span>
        </Button>
      )}

      {/* My Publications Page Action: Remove from My Publications */}
      {isMyPublicationsView && onBatchRemoveFromMyPublications && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          onClick={() => void onBatchRemoveFromMyPublications()}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <Award className="size-3.5 shrink-0 text-foreground" />
          <span>Remove from Publications</span>
        </Button>
      )}

      {/* Retracted Items Page Action: Re-check Retraction Status */}
      {isRetractedView && onBatchRecheckRetraction && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected || isCheckingRetraction}
          onClick={() => void onBatchRecheckRetraction()}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <RotateCcw className={cn("size-3.5 shrink-0 text-foreground", isCheckingRetraction && "animate-spin")} />
          <span>Re-check retraction</span>
        </Button>
      )}

      {/* Retracted Items Page Action: Clear Flag */}
      {isRetractedView && onBatchClearRetractionFlags && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected || isUnflaggingRetraction}
          onClick={() => void onBatchClearRetractionFlags()}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <ShieldAlert className="size-3.5 shrink-0 text-foreground" />
          <span>Clear flag</span>
        </Button>
      )}
    </>
  );
}

interface BatchLifecycleActionsProps {
  effectiveIsTrash: boolean;
  canEdit: boolean;
  canDelete?: boolean;
  canPurge?: boolean;
  isAllProcessingSelected: boolean;
  onBatchRestore?: () => void;
  onBatchDelete?: () => void;
  onBatchDetach?: () => void;
}

export function BatchLifecycleActions({
  effectiveIsTrash,
  canEdit,
  canDelete = canEdit,
  canPurge = canEdit,
  isAllProcessingSelected,
  onBatchRestore,
  onBatchDelete,
  onBatchDetach,
}: BatchLifecycleActionsProps) {
  if (!canEdit && !canDelete && !canPurge) return null;

  if (effectiveIsTrash) {
    return (
      <>
        {canEdit && onBatchRestore && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isAllProcessingSelected}
            onClick={onBatchRestore}
            className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
          >
            <RotateCcw className="size-3.5 shrink-0 text-foreground" />
            <span>Restore</span>
          </Button>
        )}
        {canPurge && onBatchDelete && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isAllProcessingSelected}
            onClick={onBatchDelete}
            className="h-8 px-2.5 gap-1.5 text-12 font-medium text-destructive hover:bg-destructive/10 hover:text-destructive rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
          >
            <Trash2 className="size-3.5 shrink-0 text-destructive" />
            <span>Delete permanently</span>
          </Button>
        )}
      </>
    );
  }

  return (
    <>
      {canEdit && onBatchDetach && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          onClick={() => onBatchDetach()}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <FolderMinus className="size-3.5 shrink-0 text-foreground" />
          <span>Remove from collection</span>
        </Button>
      )}
      {canDelete && onBatchDelete && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isAllProcessingSelected}
          onClick={onBatchDelete}
          className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
        >
          <Trash2 className="size-3.5 shrink-0 text-foreground" />
          <span>Move to trash</span>
        </Button>
      )}
    </>
  );
}
