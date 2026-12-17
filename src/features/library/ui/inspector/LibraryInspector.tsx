'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { Plus, X, FileText, Loader2, Upload, Link2, FolderSync } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type { Item } from '@/features/library/types/core.types';
import type { ReaderDocument } from '@/features/library/subsystems/reader/types/reader.types';
import { openInNewTab, buildReaderPaperUrl } from '@/features/library/core/coordinator/citation.coordinator';
import { mapBackendItem } from '@/features/library/core/view-models/library.view-model';
import { useLibraryUIStore, type InspectorSectionId } from '@/features/library/core/store/ui.store';
import { useRelations } from '@/features/library/core/coordinator/item-action.coordinator';
import { useInspectorItemResolver } from '@/features/library/core/coordinator/inspector.coordinator';
import { usePanelResize } from '@/shared/hooks/use-panel-resize';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { InspectorHeader, InspectorTabs, INSPECTOR_LEVELS, InspectorSection, type InspectorSectionProps } from './InspectorHeader';
import { Button } from '@/shared/components/ui/button';

export { INSPECTOR_LEVELS, InspectorSection, type InspectorSectionProps };

const InfoSection = dynamic(() => import('./InfoSection'), { ssr: false });
const AbstractSection = dynamic(() => import('./InfoSection').then((m) => m.AbstractSection), { ssr: false });
const AttachmentsSection = dynamic(() => import('./AttachmentsSection'), { ssr: false });
const CiteSection = dynamic(() => import('./CiteSection'), { ssr: false });
const NotesSection = dynamic(() => import('./NotesSection'), { ssr: false });
const TagsSection = dynamic(() => import('./TagsSection'), { ssr: false });
const CollectionsSection = dynamic(() => import('./CollectionsSection'), { ssr: false });
const CollectionPickerPopover = dynamic(() => import('./CollectionsSection').then((m) => m.CollectionPickerPopover), { ssr: false });
const RelatedSection = dynamic(() => import('./RelatedSection'), { ssr: false });

interface LibraryInspectorProps {
  item?: Item | null; spaceId?: string; canEdit?: boolean; onClose?: () => void;
  onSelectItem?: (itemId: string) => void; pendingNoteText?: string; onClearPendingText?: () => void;
  onNavigateToAnnotation?: (pageNumber: number, annotationId?: string) => void;
  hideRailToggle?: boolean; defaultOpen?: boolean; isReader?: boolean; hideHeader?: boolean; hideTabs?: boolean;
}

const emptySubscribe = () => () => {};

export function LibraryInspector(props: LibraryInspectorProps) {
  const storeIsInspectorOpen = useLibraryUIStore((s) => s.isInspectorOpen);
  const setIsInspectorOpen = useLibraryUIStore((s) => s.setIsInspectorOpen);
  const onCloseRef = useRef(props.onClose);
  useEffect(() => {
    onCloseRef.current = props.onClose;
  }, [props.onClose]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const closeDrawer = () => {
      setIsInspectorOpen(false);
      onCloseRef.current?.();
    };
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      closeDrawer();
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        closeDrawer();
      }
    });
  }, [setIsInspectorOpen]);

  const effectiveIsOpen = props.defaultOpen !== undefined ? props.defaultOpen : storeIsInspectorOpen;
  return effectiveIsOpen ? <LibraryInspectorContent {...props} /> : null;
}

function LibraryInspectorContent({
  item: propItem,
  spaceId,
  canEdit = true,
  onClose: propOnClose,
  onSelectItem,
  pendingNoteText,
  onClearPendingText,
  onNavigateToAnnotation,
  hideRailToggle = false,
  defaultOpen,
  isReader = false,
  hideHeader,
  hideTabs,
}: LibraryInspectorProps) {
  const shouldHideHeader = hideHeader ?? false;
  const shouldHideTabs = hideTabs ?? false;
  // Sidebar & View store state
  const storeIsInspectorOpen = useLibraryUIStore((s) => s.isInspectorOpen);
  const isInspectorOpen =
    defaultOpen !== undefined ? defaultOpen : storeIsInspectorOpen;
  const setIsInspectorOpen = useLibraryUIStore((s) => s.setIsInspectorOpen);
  const toggleInspector = useLibraryUIStore((s) => s.toggleInspector);
  const activeInspectorTab = useLibraryUIStore((s) => s.activeInspectorTab);
  const setActiveInspectorTab = useLibraryUIStore((s) => s.setActiveInspectorTab);

  const selectOnly = useLibraryUIStore((s) => s.selectOnly);
  const handleSelectItem = onSelectItem || selectOnly;
  const width = useLibraryUIStore((s) => s.inspectorWidth);
  const setInspectorWidth = useLibraryUIStore((s) => s.setInspectorWidth);
  const { isDragging, handleMouseDown } = usePanelResize({
    width,
    setWidth: setInspectorWidth,
    direction: 'left',
    minWidth: 260,
    maxWidth: 640,
  });
  const setWidth = useCallback(
    (nextWidth: number) => setInspectorWidth(Math.min(Math.max(nextWidth, 260), 640)),
    [setInspectorWidth],
  );
  const resetWidth = useCallback(() => setInspectorWidth(320), [setInspectorWidth]);

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const isTablet = useIsTablet();

  // Collapsible section state: All 8 sections expanded by default
  const [expandedSections, setExpandedSections] = useState<Record<InspectorSectionId, boolean>>({
    info: true,
    abstract: true,
    files: true,
    notes: true,
    collections: true,
    tags: true,
    relations: true,
    cite: true,
  });

  // Progressive disclosure levels: INSPECTOR_LEVELS defines sections revealed per level
  const activeLevelIndex = useMemo(() => {
    const idx = INSPECTOR_LEVELS.indexOf(activeInspectorTab);
    return idx >= 0 ? idx : INSPECTOR_LEVELS.length - 1;
  }, [activeInspectorTab]);

  const visibleSections = useMemo(() => {
    const set = new Set<InspectorSectionId>();
    for (let i = 0; i <= activeLevelIndex; i++) {
      set.add(INSPECTOR_LEVELS[i]);
    }
    return set;
  }, [activeLevelIndex]);

  const needsFullDetail =
    (visibleSections.has('info') && expandedSections.info) ||
    (visibleSections.has('abstract') && expandedSections.abstract) ||
    (visibleSections.has('files') && expandedSections.files) ||
    (visibleSections.has('notes') && expandedSections.notes);

  // Scope & Item resolution via Repository / Resolver Pattern
  const {
    effectiveItem,
    targetScope,
    isLoading,
    effectiveCanEdit,
    attachmentCount,
    noteCount,
    tagsList,
    itemCollectionIds,
    handleUpdateItem,
  } = useInspectorItemResolver({ propItem, spaceId, canEdit, needsFullDetail });

  const handleClose = propOnClose || toggleInspector;

  const toggleSection = (id: InspectorSectionId) => {
    setExpandedSections((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Add / action states for configured sections
  const attachmentsAddRef = useRef<(() => void) | null>(null);
  const attachmentsAddLinkRef = useRef<(() => void) | null>(null);
  const attachmentsFindOaPdfRef = useRef<(() => void) | null>(null);
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [isAddRelatedOpen, setIsAddRelatedOpen] = useState(false);
  const [prevEffectiveItemId, setPrevEffectiveItemId] = useState(effectiveItem?.id);
  if (prevEffectiveItemId !== effectiveItem?.id) {
    setPrevEffectiveItemId(effectiveItem?.id);
    setIsAddingNote(false);
    setIsAddingTag(false);
    setIsAddRelatedOpen(false);
  }

  const [prevPendingNoteText, setPrevPendingNoteText] = useState(pendingNoteText);
  if (prevPendingNoteText !== pendingNoteText) {
    setPrevPendingNoteText(pendingNoteText);
    if (pendingNoteText && !expandedSections.notes) {
      setExpandedSections((prev) => ({ ...prev, notes: true }));
    }
  }

  // When pending text is passed from PDF viewer (e.g. "Add to Note"), open inspector and activate notes tab
  useEffect(() => {
    if (pendingNoteText) {
      setIsInspectorOpen(true);
      setActiveInspectorTab('notes');
    }
  }, [pendingNoteText, setIsInspectorOpen, setActiveInspectorTab]);

  const handleAddRelatedOpenChange = useCallback((open: boolean) => {
    setIsAddRelatedOpen(open);
    if (open) {
      setExpandedSections((prev) => ({ ...prev, relations: true }));
    }
  }, []);

  // Debounce secondary inspector queries so rapid keyboard/click switching
  // across rows does not fire a burst of cancelled HTTP requests.
  const currentEffectiveItemId = effectiveItem?.id || '';
  const [rawDebouncedItemId, setRawDebouncedItemId] = useState<string>(currentEffectiveItemId);
  useEffect(() => {
    if (!currentEffectiveItemId) {
      return undefined;
    }
    const timer = window.setTimeout(() => setRawDebouncedItemId(currentEffectiveItemId), 150);
    return () => window.clearTimeout(timer);
  }, [currentEffectiveItemId]);
  const debouncedItemId = currentEffectiveItemId ? rawDebouncedItemId : '';

  // Relations data
  const { relatedItems } = useRelations(targetScope, debouncedItemId, {
    enabled: Boolean(
      debouncedItemId && visibleSections.has('relations') && expandedSections.relations,
    ),
  });

  // Section emptiness flags (to prevent empty padding when clean/empty)
  const [extractNotesState, setExtractNotesState] = useState<{
    extract: (() => Promise<void>) | null;
    isExtracting: boolean;
  }>({ extract: null, isExtracting: false });
  const handleRegisterExtract = useCallback(
    (action: { extract: (() => Promise<void>) | null; isExtracting: boolean }) => {
      setExtractNotesState((prev) => {
        if (
          prev.extract === action.extract &&
          prev.isExtracting === action.isExtracting
        ) {
          return prev;
        }
        return action;
      });
    },
    [],
  );

  const hasAbstract = Boolean(
    effectiveItem?.abstractNote
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Tab change: Clicking a tab in the vertical rail activates progressive disclosure up to that level, ensures sections are expanded, and scrolls to it
  const handleTabChange = (tabId: InspectorSectionId) => {
    setActiveInspectorTab(tabId);
    const targetIdx = INSPECTOR_LEVELS.indexOf(tabId);
    if (targetIdx !== -1) {
      setExpandedSections((prev) => {
        const next = { ...prev };
        for (let i = 0; i <= targetIdx; i++) {
          next[INSPECTOR_LEVELS[i]] = true;
        }
        return next;
      });
    }

    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const sectionEl = document.getElementById(`inspector-section-${tabId}`);
      if (container && sectionEl) {
        const containerRect = container.getBoundingClientRect();
        const sectionRect = sectionEl.getBoundingClientRect();
        const targetTop = Math.max(
          0,
          container.scrollTop + (sectionRect.top - containerRect.top),
        );
        container.scrollTo({ top: targetTop, behavior: 'smooth' });
      } else if (sectionEl) {
        sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (container) {
        container.scrollTop = 0;
      }
    });
  };

  const inspectorContent = (
    <>
      {effectiveItem ? (
            <>
              {(!shouldHideHeader || isTablet) && (
                <InspectorHeader
                  key={effectiveItem.id}
                  item={effectiveItem}
                  spaceId={targetScope}
                  canEdit={effectiveCanEdit}
                  onUpdateItem={handleUpdateItem}
                  onClose={handleClose}
                />
              )}

              {/* Scrollable Collapsible Sections */}
              <div
                ref={scrollContainerRef}
                className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-6 bg-background inspector-scrollbar scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {/* Details */}
                {visibleSections.has('info') && (
                  <InspectorSection
                    id="info"
                    title="Details"
                    isExpanded={expandedSections.info}
                    onToggleExpand={() => toggleSection('info')}
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-1"
                    canEdit={effectiveCanEdit}
                  >
                    <InfoSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      onUpdateItem={handleUpdateItem}
                      canEdit={effectiveCanEdit}
                      spaceId={targetScope}
                    />
                  </InspectorSection>
                )}

                {/* Abstract */}
                {visibleSections.has('abstract') && (
                  <InspectorSection
                    id="abstract"
                    title="Abstract"
                    isExpanded={expandedSections.abstract}
                    onToggleExpand={() => toggleSection('abstract')}
                    onAdd={
                      !hasAbstract && effectiveCanEdit
                        ? () => {
                            setExpandedSections((prev) => ({ ...prev, abstract: true }));
                          }
                        : undefined
                    }
                    contentClassName={hasAbstract ? "px-2.5 pt-1 pb-2.5 flex flex-col gap-2" : "px-2.5 pt-1 pb-2.5"}
                    canEdit={effectiveCanEdit}
                  >
                    <AbstractSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      onUpdateItem={handleUpdateItem}
                      canEdit={effectiveCanEdit}
                      hideHeader
                    />
                  </InspectorSection>
                )}

                {/* Attachments */}
                {visibleSections.has('files') && (
                  <InspectorSection
                    id="files"
                    title="Attachments"
                    count={attachmentCount}
                    isExpanded={expandedSections.files}
                    onToggleExpand={() => toggleSection('files')}
                    actionSlot={
                      effectiveCanEdit ? (
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost"
                              type="button"
                              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 rounded flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors relative before:absolute before:-inset-2.5 md:before:hidden"
                              aria-label="Add attachment"
                            >
                              <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56 text-12">
                            <DropdownMenuItem
                              onClick={() => {
                                setExpandedSections((prev) => ({ ...prev, files: true }));
                                attachmentsAddRef.current?.();
                              }}
                              className="cursor-pointer gap-2"
                            >
                              <Upload className="size-3.5 shrink-0 text-muted-foreground" />
                              <span>Attach Stored File...</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setExpandedSections((prev) => ({ ...prev, files: true }));
                                attachmentsAddLinkRef.current?.();
                              }}
                              className="cursor-pointer gap-2"
                            >
                              <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                              <span>Attach Link to URI...</span>
                            </DropdownMenuItem>
                            {effectiveItem.id && (
                              <DropdownMenuItem
                                onClick={() => {
                                  setExpandedSections((prev) => ({ ...prev, files: true }));
                                  attachmentsFindOaPdfRef.current?.();
                                }}
                                className="cursor-pointer gap-2"
                              >
                                <FolderSync className="size-3.5 shrink-0 text-muted-foreground" />
                                <span>Find Available Open Access PDF...</span>
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : undefined
                    }
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-2"
                    canEdit={effectiveCanEdit}
                    keepMounted
                  >
                    <AttachmentsSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                      hideHeader
                      canEdit={effectiveCanEdit}
                      onRegisterAdd={(fn) => {
                        attachmentsAddRef.current = fn;
                      }}
                      onRegisterAddLink={(fn) => {
                        attachmentsAddLinkRef.current = fn;
                      }}
                      onRegisterFindOaPdf={(fn) => {
                        attachmentsFindOaPdfRef.current = fn;
                      }}
                    />
                  </InspectorSection>
                )}

                {/* Notes */}
                {visibleSections.has('notes') && (
                  <InspectorSection
                    id="notes"
                    title="Notes"
                    count={noteCount}
                    isExpanded={expandedSections.notes}
                    onToggleExpand={() => toggleSection('notes')}
                    onAdd={
                      isReader
                        ? undefined
                        : () => {
                            setExpandedSections((prev) => ({ ...prev, notes: true }));
                            setIsAddingNote(true);
                          }
                    }
                    actionSlot={
                      isReader && effectiveCanEdit ? (
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost"
                              type="button"
                              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 rounded flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors relative before:absolute before:-inset-2.5 md:before:hidden"
                              aria-label="Add note"
                            >
                              {extractNotesState.isExtracting ? (
                                <Loader2 className="size-3.5 animate-spin text-foreground shrink-0" />
                              ) : (
                                <Plus
                                  className="size-3.5 text-foreground shrink-0"
                                  strokeWidth={1.5}
                                />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-60 text-12">
                            <DropdownMenuItem
                              onClick={() => {
                                setExpandedSections((prev) => ({ ...prev, notes: true }));
                                setIsAddingNote(true);
                              }}
                              className="cursor-pointer gap-2"
                            >
                              <Plus className="size-3.5 shrink-0 text-muted-foreground" />
                              <span>Add Item Note</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={extractNotesState.isExtracting}
                              onClick={() => {
                                setExpandedSections((prev) => ({ ...prev, notes: true }));
                                void extractNotesState.extract?.();
                              }}
                              className="cursor-pointer gap-2"
                            >
                              <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                              <span>Add Item Note from Annotations</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : undefined
                    }
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-0.5"
                    canEdit={effectiveCanEdit}
                    keepMounted
                  >
                    <NotesSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                      hideHeader
                      forceAdding={isAddingNote || Boolean(pendingNoteText)}
                      pendingText={pendingNoteText}
                      onClearPendingText={onClearPendingText}
                      onNavigateToAnnotation={onNavigateToAnnotation}
                      onCancelAdding={() => setIsAddingNote(false)}
                      canEdit={effectiveCanEdit}
                      isReader={isReader}
                      onRegisterExtract={handleRegisterExtract}
                    />
                  </InspectorSection>
                )}

                {/* Libraries and Collections */}
                {visibleSections.has('collections') && (
                  <InspectorSection
                    id="collections"
                    title="Libraries and Collections"
                    count={itemCollectionIds.length}
                    isExpanded={expandedSections.collections}
                    onToggleExpand={() => toggleSection('collections')}
                    actionSlot={
                      effectiveCanEdit && effectiveItem ? (
                        <CollectionPickerPopover
                          item={effectiveItem}
                          spaceId={targetScope}
                          canEdit={effectiveCanEdit}
                          align="end"
                          onUpdateItem={handleUpdateItem}
                        >
                          <Button variant="ghost"
                            type="button"
                            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 rounded flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors relative before:absolute before:-inset-2.5 md:before:hidden"
                            aria-label="Add or remove from collections"
                          >
                            <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          </Button>
                        </CollectionPickerPopover>
                      ) : null
                    }
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-0.5"
                    canEdit={effectiveCanEdit}
                  >
                    <CollectionsSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                      hideHeader
                      canEdit={effectiveCanEdit}
                      onUpdateItem={handleUpdateItem}
                    />
                  </InspectorSection>
                )}

                {/* Tags / Labels */}
                {visibleSections.has('tags') && (
                  <InspectorSection
                    id="tags"
                    title="Labels"
                    count={tagsList.length}
                    isExpanded={expandedSections.tags}
                    onToggleExpand={() => toggleSection('tags')}
                    onAdd={() => {
                      setExpandedSections((prev) => ({ ...prev, tags: true }));
                      setIsAddingTag(true);
                    }}
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-0.5"
                    canEdit={effectiveCanEdit}
                  >
                    <TagsSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                      precomputedTags={tagsList}
                      onUpdateItem={handleUpdateItem}
                      hideHeader
                      forceAdding={isAddingTag}
                      onCancelAdding={() => setIsAddingTag(false)}
                      canEdit={effectiveCanEdit}
                    />
                  </InspectorSection>
                )}

                {/* Related */}
                {visibleSections.has('relations') && (
                  <InspectorSection
                    id="relations"
                    title="Related"
                    count={relatedItems.length}
                    isExpanded={expandedSections.relations}
                    onToggleExpand={() => toggleSection('relations')}
                    onAdd={() => {
                      handleAddRelatedOpenChange(true);
                    }}
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-0.5"
                    canEdit={effectiveCanEdit}
                  >
                    <RelatedSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                      onSelectItem={handleSelectItem}
                      hideHeader
                      isAddOpen={isAddRelatedOpen}
                      onAddOpenChange={handleAddRelatedOpenChange}
                      canEdit={effectiveCanEdit}
                    />
                  </InspectorSection>
                )}

                {/* Citation */}
                {visibleSections.has('cite') && (
                  <InspectorSection
                    id="cite"
                    title="Citation"
                    isExpanded={expandedSections.cite}
                    onToggleExpand={() => toggleSection('cite')}
                    contentClassName="px-2.5 pt-1 pb-2.5 flex flex-col gap-2"
                    canEdit={effectiveCanEdit}
                  >
                    <CiteSection
                      key={effectiveItem.id}
                      item={effectiveItem}
                      spaceId={targetScope}
                    />
                  </InspectorSection>
                )}
              </div>
            </>
          ) : (
            /* Empty State */
            <>
              {(!shouldHideHeader || isTablet) && (
                <div className="sticky top-0 z-10 h-11 px-2.5 flex items-center justify-between gap-1.5 border-b border-border bg-background shrink-0 select-none">
                  <span className="text-12 font-semibold text-foreground px-1">Inspector</span>
                  {isTablet && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost"
                          type="button"
                          onClick={handleClose}
                          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-7 flex items-center justify-center rounded-md hover:bg-muted text-foreground cursor-pointer shrink-0"
                          aria-label="Close inspector"
                        >
                          <X className="size-4 shrink-0 text-foreground" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Close inspector
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              )}
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-foreground gap-2">
                {isLoading ? (
                  <div className="w-full space-y-3 text-left">
                    <Skeleton className="h-5 w-3/4 rounded-sm" />
                    <Skeleton className="h-3.5 w-1/2 rounded-sm opacity-70" />
                    <div className="space-y-2 pt-2">
                      <Skeleton className="h-3.5 w-full rounded-sm" />
                      <Skeleton className="h-3.5 w-5/6 rounded-sm" />
                      <Skeleton className="h-3.5 w-2/3 rounded-sm" />
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-13 font-semibold text-foreground">No item selected</p>
                    <p className="text-13 text-foreground leading-relaxed max-w-[240px]">
                      Select an item from the list to view its details, attachments, and citation metadata.
                    </p>
                  </>
                )}
              </div>
            </>
          )}
    </>
  );

  const mobileDrawer =
    isTablet && isMounted && typeof document !== 'undefined'
      ? createPortal(
          <div className="lg:hidden">
            {/* Mobile/Tablet Backdrop */}
            <div
              onClick={handleClose}
              className="fixed inset-0 bg-black/50 z-40"
              aria-hidden="true"
            />

            {/* Mobile/Tablet Drawer (includes tab rail inside the drawer so w-10 never leaks into background) */}
            <aside
              aria-label="Library Inspector"
              className="fixed inset-y-0 right-0 z-50 w-[calc(100vw-24px)] max-w-md h-full border-l border-border bg-background flex flex-row select-text shadow-raised-200"
            >
              <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
                {inspectorContent}
              </div>
              {!shouldHideTabs && (
                <InspectorTabs
                  activeTab={activeInspectorTab}
                  onTabChange={handleTabChange}
                  attachmentCount={attachmentCount}
                  noteCount={noteCount}
                  tagsCount={tagsList.length}
                  isInspectorOpen={isInspectorOpen}
                  onToggleInspector={handleClose}
                  hideRailToggle={true}
                />
              )}
            </aside>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {mobileDrawer}
      {!isTablet && (
        <div className="hidden lg:flex h-full min-h-full self-stretch shrink-0 select-none">
          {/* Desktop In-Flow Inspector Pane */}
          {isInspectorOpen && (
            <aside
              style={{ width: `${width}px` }}
              className={cn(
                'relative h-full min-h-full self-stretch border-l border-border bg-background flex flex-col shrink-0 select-text',
                isDragging && 'select-none transition-none',
              )}
            >
              {/* Draggable left-border resize handle */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-valuenow={width}
                aria-valuemin={260}
                aria-valuemax={640}
                aria-label="Resize library inspector"
                tabIndex={0}
                onMouseDown={handleMouseDown}
                onDoubleClick={resetWidth}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') { e.preventDefault(); setWidth(width + 20); }
                  else if (e.key === 'ArrowRight') { e.preventDefault(); setWidth(width - 20); }
                  else if (e.key === 'Home') { e.preventDefault(); setWidth(260); }
                  else if (e.key === 'End') { e.preventDefault(); setWidth(640); }
                  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); resetWidth(); }
                }}
                className="absolute top-0 bottom-0 -left-1.5 w-3 cursor-col-resize z-30 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
              >
                <div
                  className={cn(
                    'w-0.5 h-full transition-colors duration-150 group-hover:bg-primary',
                    isDragging && 'bg-primary',
                  )}
                />
              </div>

              {inspectorContent}
            </aside>
          )}

          {/* ── Right Part: Vertical Icon Panel Bar ── */}
          {!shouldHideTabs && (
            <InspectorTabs
              activeTab={activeInspectorTab}
              onTabChange={handleTabChange}
              attachmentCount={attachmentCount}
              noteCount={noteCount}
              tagsCount={tagsList.length}
              isInspectorOpen={isInspectorOpen}
              onToggleInspector={toggleInspector}
              hideRailToggle={hideRailToggle}
            />
          )}
        </div>
      )}
    </>
  );
}

interface ReaderInspectorProps extends Omit<LibraryInspectorProps, 'item'> {
  item?: Item | ReaderDocument | null;
}

export function ReaderInspector({ item, onSelectItem, ...rest }: ReaderInspectorProps) {
  const defaultSelectItem = useCallback(
    (itemId: string) => {
      const targetSpaceId = item?.projectId || rest.spaceId;
      openInNewTab(buildReaderPaperUrl(itemId, { spaceId: targetSpaceId }));
    },
    [item, rest.spaceId],
  );

  const normalizedItem = useMemo(
    () => (item ? mapBackendItem(item) : null),
    [item],
  );

  return (
    <LibraryInspector
      {...rest}
      item={normalizedItem}
      onSelectItem={onSelectItem || defaultSelectItem}
      hideRailToggle={rest.hideRailToggle ?? false}
      defaultOpen={rest.defaultOpen}
      isReader={true}
    />
  );
}

export default LibraryInspector;

