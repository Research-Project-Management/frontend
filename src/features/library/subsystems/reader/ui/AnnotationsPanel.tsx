'use client';

import React, { useState, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import {
  Loader2,
  Highlighter,
  Search,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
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
  getStringField,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import {
  AnnotationsPanelCard,
  AnnotationsBottomSelectorDock,
} from '@/features/library/subsystems/reader/ui/AnnotationsPanelParts';
import {
  AnnotationsPanelToolbar,
  AnnotationsSelectionBar,
} from './AnnotationsPanelToolbar';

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
  authorFilter?: string;
  onAuthorFilterChange?: (author: string) => void;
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
  authorFilter: propAuthorFilter,
  onAuthorFilterChange,
  sortBy: propSortBy,
  onSortByChange,
}: AnnotationsPanelProps) {
  const effectiveAttachmentId =
    attachmentId ||
    getStringField(paper.primaryFile, 'attachmentId') ||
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

  const [internalAuthorFilter, setInternalAuthorFilter] = useState<string>('all');
  const authorFilter = propAuthorFilter !== undefined ? propAuthorFilter : internalAuthorFilter;
  const setAuthorFilter = useCallback(
    (author: string) => {
      if (onAuthorFilterChange) {
        onAuthorFilterChange(author);
      } else {
        setInternalAuthorFilter(author);
      }
    },
    [onAuthorFilterChange],
  );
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
      const patch = {
        comment: data.comment?.trim(),
        quoteText: data.quoteText?.trim(),
        color: data.color || annotation.color,
        pageLabel:
          data.pageLabel !== undefined
            ? data.pageLabel.trim() || null
            : annotation.pageLabel,
        tags: data.tags,
      };
      const updatedOk = await Promise.resolve(
        onUpdateAnnotation(annotation.id, annotation.version, patch),
      )
        .then(() => true)
        .catch(() => false);
      if (updatedOk) setEditingId(null);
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
      } catch (_err) {
        // Error toast handled in mutation hook
      }
    },
    [effectiveAttachmentId, onUpdateAnnotation],
  );

  const handleDelete = useCallback(
    async (annotation: ReaderAnnotation) => {
      if (!effectiveAttachmentId) return;
      const runDelete = async (): Promise<boolean> => {
        if (onDeleteAnnotation) {
          await onDeleteAnnotation(annotation.id, annotation.version);
        } else if (onBatchDelete) {
          await onBatchDelete([annotation.id]);
        }
        return true;
      };
      const deletedOk = await runDelete().catch(() => false);
      if (deletedOk) setDeletingId(null);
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
    const target = e.target instanceof HTMLElement ? e.target : null;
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
      void onBatchDelete?.(Array.from(selectedIds));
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
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
          isPanelActiveRef.current = false;
        }
      }}
      onKeyDown={handleContainerKeyDown}
      className="flex h-full flex-col bg-background min-h-0 select-none outline-none focus-visible:ring-0 font-sans"
    >
      {/* ── TOP HEADER: Search Bar & Actions (only when standalone, omitted when inside ReaderSidebar) ── */}
      {!hideSearchBar && (annotations.length > 0 || Boolean(onImportExternal)) && (
        <AnnotationsPanelToolbar
          paperId={paper.id}
          annotationsCount={annotations.length}
          filteredCount={filteredAnnotations.length}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          availableAuthors={availableAuthors}
          authorFilter={authorFilter}
          onAuthorFilterChange={setAuthorFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          sortBy={sortBy}
          onSortByChange={setSortBy}
          selectedIds={selectedIds}
          isImporting={isImporting}
          isExtracting={isExtracting}
          onImportExternal={onImportExternal}
          onBatchAddToNote={onBatchAddToNote}
          onExtractNotes={onExtractNotes}
        />
      )}

      <AnnotationsSelectionBar
        selectedIds={selectedIds}
        onBatchAddToNote={onBatchAddToNote}
        onBatchDelete={onBatchDelete}
        onClearSelection={() => onSelectIds?.(new Set())}
      />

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
          <WorkspaceErrorState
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

      {/* ── BOTTOM ANNOTATION SELECTOR DOCK (#selector) ── */}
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
