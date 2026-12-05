'use client';

import React, { useState, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import {
  X,
  Loader2,
  Highlighter,
  Search,
  RotateCcw,
  Check,
  FileText,
  Download,
  User,
  ArrowUpDown,
  Filter,
  Trash2,
  Palette,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type {
  ReaderDocument,
  ReaderAnnotation,
  AnnotationFormData,
  AnnotationType,
} from '@/features/library/subsystems/reader/types/reader.types';
import {
  extractAnnotationFacets,
  computeAnnotationRangeIds,
  filterAndSortAnnotations,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import {
  AnnotationsPanelCard,
  AnnotationsBottomSelectorDock,
} from '@/features/library/subsystems/reader/ui/AnnotationsPanelParts';

export { AnnotationsPanelCard, AnnotationsBottomSelectorDock };

interface AnnotationsPanelProps {
  paper: ReaderDocument;
  spaceId?: string;
  attachmentId?: string;
  annotations?: ReaderAnnotation[];
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  hideSearchBar?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  refetch?: () => Promise<unknown> | void;
  isUpdating?: boolean;
  isExtracting?: boolean;
  isImporting?: boolean;
  onImportExternal?: () => Promise<unknown> | void;
  onNavigateToPage?: (pageNumber: number, annotationId?: string) => void;
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  onAskAi?: (text: string, pageNumber?: number) => void;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: {
      type?: AnnotationType;
      color?: string;
      comment?: string;
      quoteText?: string;
      pageLabel?: string | null;
      tags?: string[];
    },
  ) => Promise<unknown>;
  onDeleteAnnotation?: (annotationId: string, expectedVersion?: number) => Promise<unknown>;
  onExtractNotes?: (itemId: string) => Promise<unknown> | void;
  selectedIds?: Set<string>;
  onSelectIds?: (ids: Set<string>) => void;
  onToggleSelect?: (id: string) => void;
  onBatchChangeColor?: (colorHex: string, targetIds?: string[]) => Promise<void>;
  onBatchDelete?: (targetIds?: string[]) => Promise<void>;
  onBatchAddToNote?: (targetIds?: string[]) => void;
  typeFilter?: string;
  onTypeFilterChange?: (filter: string) => void;
  sortBy?: 'position' | 'newest' | 'oldest' | 'color';
  onSortByChange?: (sort: 'position' | 'newest' | 'oldest' | 'color') => void;
}

const EMPTY_SELECTED_IDS = new Set<string>();
const EMPTY_ANNOTATIONS: ReaderAnnotation[] = [];

export function AnnotationsPanel({
  paper,
  spaceId,
  attachmentId,
  annotations: propAnnotations,
  searchQuery: propSearchQuery,
  onSearchQueryChange,
  hideSearchBar = false,
  isLoading = false,
  isError = false,
  refetch,
  isUpdating = false,
  isExtracting = false,
  isImporting = false,
  onImportExternal,
  onNavigateToPage,
  onAddToNote,
  onAskAi,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onExtractNotes,
  selectedIds = EMPTY_SELECTED_IDS,
  onSelectIds,
  onToggleSelect,
  onBatchChangeColor,
  onBatchDelete,
  onBatchAddToNote,
  typeFilter: propTypeFilter,
  onTypeFilterChange,
  sortBy: propSortBy,
  onSortByChange,
}: AnnotationsPanelProps) {
  const effectiveAttachmentId =
    attachmentId ||
    (paper.primaryFile as { attachmentId?: string } | null | undefined)?.attachmentId ||
    paper.attachments?.find((a) => a.attachmentType === 'primary_pdf')?.id ||
    paper.attachments?.[0]?.id ||
    undefined;

  const annotations = propAnnotations ?? EMPTY_ANNOTATIONS;

  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const searchQuery = propSearchQuery !== undefined ? propSearchQuery : internalSearchQuery;
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const setSearchQuery = onSearchQueryChange ?? setInternalSearchQuery;
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [internalTypeFilter, setInternalTypeFilter] = useState<string>('all');
  const typeFilter = propTypeFilter !== undefined ? propTypeFilter : internalTypeFilter;
  const setTypeFilter = onTypeFilterChange ?? setInternalTypeFilter;

  const [internalSortBy, setInternalSortBy] = useState<'position' | 'newest' | 'oldest' | 'color'>('position');
  const sortBy = propSortBy !== undefined ? propSortBy : internalSortBy;
  const setSortBy = onSortByChange ?? setInternalSortBy;

  const [authorFilter, setAuthorFilter] = useState<'all' | string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const panelContainerRef = useRef<HTMLDivElement | null>(null);
  const isPanelActiveRef = useRef<boolean>(false);

  const selectedIdsArray = useMemo(() => Array.from(selectedIds), [selectedIds]);

  const { existingColors, existingTags, availableAuthors } = useMemo(
    () => extractAnnotationFacets(annotations),
    [annotations],
  );

  const filteredAnnotations = useMemo(
    () =>
      filterAndSortAnnotations(annotations, {
        searchQuery: deferredSearchQuery,
        selectedColor,
        selectedTag,
        authorFilter,
        typeFilter,
        sortBy,
      }),
    [annotations, deferredSearchQuery, selectedColor, selectedTag, authorFilter, typeFilter, sortBy],
  );

  const handleSaveEdit = useCallback(
    async (annotation: ReaderAnnotation, data: AnnotationFormData) => {
      if (!effectiveAttachmentId || !onUpdateAnnotation) return;
      try {
        await onUpdateAnnotation(annotation.id, annotation.version, {
          comment: data.comment?.trim(),
          quoteText: data.quoteText?.trim(),
          color: data.color || annotation.color,
          pageLabel:
            data.pageLabel !== undefined
              ? data.pageLabel.trim() || null
              : annotation.pageLabel,
          tags: data.tags,
        });
        setEditingId(null);
      } catch {
        /* Handled in hook */
      }
    },
    [effectiveAttachmentId, onUpdateAnnotation],
  );

  const handleChangeType = useCallback(
    async (
      annotation: ReaderAnnotation,
      nextType: 'highlight' | 'underline' | 'strike',
    ) => {
      if (!effectiveAttachmentId || !onUpdateAnnotation) return;
      try {
        await onUpdateAnnotation(annotation.id, annotation.version, {
          type: nextType,
        });
      } catch {
        /* Handled in hook */
      }
    },
    [effectiveAttachmentId, onUpdateAnnotation],
  );

  const handleDelete = useCallback(
    async (annotation: ReaderAnnotation) => {
      if (!effectiveAttachmentId) return;
      try {
        if (onDeleteAnnotation)
          await onDeleteAnnotation(annotation.id, annotation.version);
        else if (onBatchDelete) await onBatchDelete([annotation.id]);
        setDeletingId(null);
      } catch {
        /* Handled in hook */
      }
    },
    [effectiveAttachmentId, onDeleteAnnotation, onBatchDelete],
  );

  const EMPTY_TARGET_IDS: string[] = useMemo(() => [], []);
  const singleTargetIdsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ann of filteredAnnotations) {
      map.set(ann.id, [ann.id]);
    }
    return map;
  }, [filteredAnnotations]);

  const handleJumpToPage = useCallback(
    (pageIndex?: number, annotationId?: string, pageNumber?: number) => {
      const targetPage =
        pageNumber !== undefined && pageNumber >= 1
          ? pageNumber
          : pageIndex !== undefined
            ? pageIndex + 1
            : 1;
      if (onNavigateToPage) onNavigateToPage(targetPage, annotationId);
    },
    [onNavigateToPage],
  );

  const handleCancelEdit = useCallback(() => setEditingId(null), []);
  const handleCancelDelete = useCallback(() => setDeletingId(null), []);

  const handleCardClick = useCallback(
    (e: React.MouseEvent, annotation: ReaderAnnotation) => {
      if (editingId && editingId !== annotation.id) {
        setEditingId(null);
      }
      if (editingId === annotation.id) return;
      if (e.ctrlKey || e.metaKey) {
        if (onToggleSelect) onToggleSelect(annotation.id);
        else if (onSelectIds) {
          const next = new Set(selectedIds);
          if (next.has(annotation.id)) next.delete(annotation.id);
          else next.add(annotation.id);
          onSelectIds(next);
        }
        setLastSelectedId(annotation.id);
      } else if (e.shiftKey && lastSelectedId && onSelectIds) {
        const next = computeAnnotationRangeIds(
          filteredAnnotations,
          selectedIds,
          lastSelectedId,
          annotation.id,
        );
        if (next) onSelectIds(next);
      } else {
        onSelectIds?.(new Set([annotation.id]));
        setLastSelectedId(annotation.id);
        handleJumpToPage(annotation.pageIndex, annotation.id, annotation.pageNumber);
      }
    },
    [
      editingId,
      onToggleSelect,
      onSelectIds,
      selectedIds,
      lastSelectedId,
      filteredAnnotations,
      handleJumpToPage,
    ],
  );

  const handleCardContextMenu = useCallback(
    (annotation: ReaderAnnotation) => {
      if (!selectedIds.has(annotation.id) && onSelectIds) {
        onSelectIds(new Set([annotation.id]));
        setLastSelectedId(annotation.id);
      }
    },
    [selectedIds, onSelectIds],
  );

  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    const container = panelContainerRef.current;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (
      !isPanelActiveRef.current &&
      (!container || !activeEl || !container.contains(activeEl))
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    if (e.key === 'Escape') {
      if (editingId) {
        e.preventDefault();
        setEditingId(null);
        return;
      }
      onSelectIds?.(new Set());
      return;
    }
    if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      onSelectIds?.(new Set(filteredAnnotations.map((a) => a.id)));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size > 0) {
      e.preventDefault();
      onBatchDelete?.(Array.from(selectedIds));
    }
  };

  const hasActiveFilters =
    selectedColor !== 'all' ||
    selectedTag !== null ||
    authorFilter !== 'all' ||
    typeFilter !== 'all' ||
    searchQuery.trim() !== '';

  const handleResetFilters = () => {
    setSelectedColor('all');
    setSelectedTag(null);
    setAuthorFilter('all');
    setTypeFilter('all');
    setSearchQuery('');
  };

  return (
    <div
      ref={panelContainerRef}
      tabIndex={0}
      onMouseDown={() => {
        isPanelActiveRef.current = true;
      }}
      onFocusCapture={() => {
        isPanelActiveRef.current = true;
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          isPanelActiveRef.current = false;
        }
      }}
      onKeyDown={handleContainerKeyDown}
      className="flex h-full flex-col bg-background min-h-0 select-none outline-none focus-visible:ring-0 font-sans"
    >
      {/* ── TOP HEADER: Search Bar & Actions (only when standalone, omitted when inside ReaderSidebar) ── */}
      {!hideSearchBar && (annotations.length > 0 || Boolean(onImportExternal)) && (
        <div className="border-b border-border p-2 bg-background space-y-1.5 shrink-0">
          {!hideSearchBar && (
            <div className="flex items-center gap-1">
              <div className="relative flex-1 flex items-center min-w-0">
                <Search
                  className="absolute left-2.5 size-3.5 text-foreground pointer-events-none shrink-0"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search highlights..."
                  className="h-7 w-full rounded-md border border-border bg-background pl-8 pr-7 text-11 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors font-sans"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 flex size-4 items-center justify-center text-foreground hover:bg-muted rounded cursor-pointer transition-colors"
                    aria-label="Clear search"
                  >
                    <X className="size-3 text-foreground" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              {onImportExternal && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => void onImportExternal()}
                      disabled={isImporting}
                      className="size-7 flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted/80 disabled:opacity-50 disabled:pointer-events-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-primary"
                      aria-label="Import embedded annotations"
                    >
                      {isImporting ? (
                        <Loader2 className="size-3.5 animate-spin text-foreground shrink-0" strokeWidth={1.5} />
                      ) : (
                        <Download className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={4} className="text-11">
                    Import embedded annotations from PDF
                  </TooltipContent>
                </Tooltip>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedIds.size > 0 && onBatchAddToNote) {
                        onBatchAddToNote(Array.from(selectedIds));
                      } else if (onExtractNotes) {
                        void onExtractNotes(paper.id);
                      }
                    }}
                    disabled={isExtracting || annotations.length === 0}
                    className="size-7 flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted/80 disabled:opacity-50 disabled:pointer-events-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-primary"
                    aria-label={
                      selectedIds.size > 0
                        ? `Add ${selectedIds.size} selected highlights to Note`
                        : 'Extract all highlights into a Literature Note'
                    }
                  >
                    {isExtracting ? (
                      <Loader2 className="size-3.5 animate-spin text-foreground shrink-0" strokeWidth={1.5} />
                    ) : (
                      <FileText className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={4} className="text-11">
                  {selectedIds.size > 0
                    ? `Add ${selectedIds.size} selected highlights to Note`
                    : 'Add all highlights to Notes'}
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* Sub-bar: Sort Menu & Count */}
          <div className="flex items-center justify-between gap-1 text-10 text-muted-foreground px-0.5">
            <span>
              {filteredAnnotations.length} of {annotations.length} highlight
              {annotations.length !== 1 ? 's' : ''}
            </span>

            <div className="flex items-center gap-1">
              {availableAuthors.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        'h-5 px-1.5 flex items-center gap-1 rounded text-10 font-sans border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary',
                        authorFilter !== 'all' && 'bg-muted font-medium',
                      )}
                    >
                      <User className="size-2.5 text-foreground shrink-0" strokeWidth={1.5} />
                      <span>{authorFilter === 'all' ? 'All' : 'Author'}</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-32 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans"
                  >
                    <DropdownMenuItem
                      onClick={() => setAuthorFilter('all')}
                      className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                    >
                      <span>All Authors</span>
                      {authorFilter === 'all' && (
                        <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                      )}
                    </DropdownMenuItem>
                    {availableAuthors.map((aid) => (
                      <DropdownMenuItem
                        key={aid}
                        onClick={() => setAuthorFilter(aid)}
                        className="cursor-pointer text-11 flex items-center justify-between font-mono text-foreground"
                      >
                        <span className="truncate max-w-[90px]">{aid.slice(0, 8)}</span>
                        {authorFilter === aid && (
                          <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          'size-5 flex items-center justify-center rounded text-10 font-sans text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary',
                          typeFilter !== 'all' && 'bg-muted font-medium',
                        )}
                        aria-label="Filter by annotation type"
                      >
                        <Filter className="size-3 text-foreground shrink-0" strokeWidth={1.5} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6} className="text-11">
                    Filter by type
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-lg z-50 font-sans"
                >
                  {(
                    [
                      ['all', 'All Types'],
                      ['highlight', 'Highlights'],
                      ['underline', 'Underlines'],
                      ['note', 'Sticky Notes'],
                      ['rect', 'Area / Image'],
                      ['ink', 'Freehand Ink'],
                      ['text', 'Text Notes'],
                    ] as const
                  ).map(([val, label]) => (
                    <DropdownMenuItem
                      key={val}
                      onClick={() => setTypeFilter(val)}
                      className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                    >
                      <span>{label}</span>
                      {typeFilter === val && (
                        <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="size-5 flex items-center justify-center text-10 font-sans text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                        aria-label="Sort annotations"
                      >
                        <ArrowUpDown className="size-3 text-foreground shrink-0" strokeWidth={1.5} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6} className="text-11">
                    Sort annotations
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-lg z-50 font-sans"
                >
                  {(
                    [
                      ['position', 'Document Order'],
                      ['newest', 'Newest First'],
                      ['oldest', 'Oldest First'],
                      ['color', 'By Color'],
                    ] as const
                  ).map(([val, label]) => (
                    <DropdownMenuItem
                      key={val}
                      onClick={() => setSortBy(val)}
                      className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                    >
                      <span>{label}</span>
                      {sortBy === val && (
                        <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      )}

      {/* Selection Status Bar (only shown when 2+ annotations are selected) */}
      {selectedIds.size > 1 && (
        <div className="flex items-center justify-between px-2.5 py-1.5 bg-muted/60 border-b border-border text-11 text-foreground shrink-0 gap-2">
          <div className="flex items-center gap-1.5 font-medium shrink-0">
            <span className="flex size-4 items-center justify-center rounded bg-primary text-10 font-semibold tabular-nums text-primary-foreground">
              {selectedIds.size}
            </span>
            <span>selected</span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {onBatchAddToNote && (
              <button
                type="button"
                onClick={() => onBatchAddToNote(Array.from(selectedIds))}
                className="h-6 px-1.5 rounded text-10 font-medium text-foreground hover:bg-background border border-border transition-colors flex items-center gap-1 cursor-pointer"
              >
                <FileText className="size-3 shrink-0" strokeWidth={1.5} />
                <span>Add to Note</span>
              </button>
            )}

            {onBatchDelete && (
              <button
                type="button"
                onClick={() => void onBatchDelete(Array.from(selectedIds))}
                className="h-6 px-1.5 rounded text-10 font-medium text-destructive hover:bg-destructive/10 border border-destructive/20 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="size-3 shrink-0 text-destructive" strokeWidth={1.5} />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectIds?.(new Set())}
              className="text-10 text-muted-foreground hover:text-foreground hover:underline cursor-pointer ml-0.5"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* ── MAIN CONTENT LIST (#annotations) ── */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && editingId) {
            setEditingId(null);
          }
        }}
        className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-0 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-4 animate-spin text-foreground" strokeWidth={1.5} />
          </div>
        ) : isError ? (
          <PlaneErrorState
            isCompact
            title="Unable to load annotations"
            description="Failed to load annotations for this document."
            action={
              refetch ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  className="h-7 text-11 gap-1 rounded-md border-border bg-background text-foreground hover:bg-muted cursor-pointer"
                >
                  Retry
                </Button>
              ) : undefined
            }
          />
        ) : !annotations || annotations.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center p-6">
            <div className="size-10 rounded-md bg-muted border border-border flex items-center justify-center text-muted-foreground mb-3">
              <Highlighter className="size-5" strokeWidth={1.5} />
            </div>
            <p className="text-13 font-semibold text-foreground">No highlights yet</p>
            <p className="mt-1 text-12 text-muted-foreground max-w-[200px] leading-relaxed">
              Select any text in the PDF to highlight and add notes.
            </p>
          </div>
        ) : filteredAnnotations.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center p-6 gap-2">
            <div className="size-10 rounded-md bg-muted border border-border flex items-center justify-center text-muted-foreground mb-1">
              <Search className="size-5" strokeWidth={1.5} />
            </div>
            <p className="text-13 font-semibold text-foreground">No matching highlights</p>
            <p className="text-12 text-muted-foreground max-w-[200px] leading-relaxed">
              No annotations match the current filters.
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="h-7 text-11 gap-1 rounded-md border-border bg-background text-foreground hover:bg-muted cursor-pointer mt-1"
              >
                <RotateCcw className="size-3" strokeWidth={1.5} />
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredAnnotations.map((annotation) => {
              const isSelected = selectedIds.has(annotation.id);
              const targetIds =
                isSelected && selectedIdsArray.length > 0
                  ? selectedIdsArray
                  : singleTargetIdsMap.get(annotation.id) ?? EMPTY_TARGET_IDS;

              return (
                <AnnotationsPanelCard
                  key={annotation.id}
                  annotation={annotation}
                  paper={paper}
                  spaceId={spaceId}
                  attachmentId={effectiveAttachmentId}
                  isEditing={editingId === annotation.id}
                  isDeletingCurrent={deletingId === annotation.id}
                  isSelected={isSelected}
                  isUpdating={isUpdating}
                  targetIds={targetIds}
                  onCardClick={handleCardClick}
                  onCardContextMenu={handleCardContextMenu}
                  onJumpToPage={handleJumpToPage}
                  onStartEdit={setEditingId}
                  onCancelEdit={handleCancelEdit}
                  onSaveEdit={handleSaveEdit}
                  onStartDelete={setDeletingId}
                  onCancelDelete={handleCancelDelete}
                  onConfirmDelete={handleDelete}
                  onAddToNote={onAddToNote}
                  onAskAi={onAskAi}
                  onBatchAddToNote={onBatchAddToNote}
                  onBatchChangeColor={onBatchChangeColor}
                  onChangeType={handleChangeType}
                  onBatchDelete={onBatchDelete}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* ── ZOTERO BOTTOM SELECTOR DOCK (#selector) ── */}
      <AnnotationsBottomSelectorDock
        existingColors={existingColors}
        existingTags={existingTags}
        selectedColor={selectedColor}
        selectedTag={selectedTag}
        onSelectColor={setSelectedColor}
        onSelectTag={setSelectedTag}
      />
    </div>
  );
}

export default AnnotationsPanel;
