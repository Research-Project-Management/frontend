"use client";

import React, { useState, useMemo, useRef, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/utils";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { AllReferencesStackIllustration } from "@/features/library/ui/primitives/LibraryIllustrations";
import type {
  DocumentFulltext,
  ReaderDocument,
  PdfOutlineItem,
} from "@/features/library/subsystems/reader/types/reader.types";
import {
  buildOutlineSections,
  extractAnnotationFacets,
  filterVisibleOutlineSections,
  resolveActiveOutlineSectionId,
} from "@/features/library/subsystems/reader/core/reader.view-model";
import AnnotationsPanel from "@/features/library/subsystems/reader/ui/AnnotationsPanel";
import { ReaderLeftRail, type ReaderSidebarTab } from "@/features/library/subsystems/reader/ui/ReaderLeftRail";
import {
  LazyThumbnailPage,
  ThumbnailsView,
  type ThumbnailsViewProps,
} from "@/features/library/subsystems/reader/ui/ReaderThumbnailsPanel";
import {
  OutlineNodeItem,
  OutlineTreeView,
  type OutlineNodeItemProps,
  type OutlineTreeViewProps,
} from "@/features/library/subsystems/reader/ui/ReaderOutlinePanel";
import { ReaderSidebarHeader } from "./ReaderSidebarHeader";
import { usePanelResize } from "@/shared/hooks/use-panel-resize";
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from "@/shared/hooks/use-media-query";

export {
  LazyThumbnailPage,
  ThumbnailsView,
  OutlineNodeItem,
  OutlineTreeView,
  type ThumbnailsViewProps,
  type OutlineNodeItemProps,
  type OutlineTreeViewProps,
};

interface ReaderSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleOpen?: () => void;
  currentPage: number;
  totalPages?: number;
  onJumpToPage: (page: number, annotationId?: string, yRatio?: number) => void;
  fulltext?: DocumentFulltext | null;
  paper?: ReaderDocument | null;
  spaceId?: string;
  attachmentId?: string;
  pdfBlobUrl?: string | null;
  pdfDocument?: unknown;
  selectedIds?: Set<string>;
  onSelectIds?: (ids: Set<string>) => void;
  onToggleSelect?: (id: string) => void;
  onBatchChangeColor?: (
    colorHex: string,
    targetIds?: string[],
  ) => Promise<void>;
  onBatchDelete?: (targetIds?: string[]) => Promise<void>;
  onBatchAddToNote?: (targetIds?: string[]) => void;
  annotations?: import("@/features/library/subsystems/reader/types/reader.types").ReaderAnnotation[];
  annotationsCount?: number;
  isLoadingAnnotations?: boolean;
  isAnnotationsError?: boolean;
  onRefetchAnnotations?: () => Promise<unknown> | void;
  isUpdatingAnnotation?: boolean;
  isExtractingNotes?: boolean;
  isImportingAnnotations?: boolean;
  onImportExternalAnnotations?: () => Promise<unknown> | void;
  pdfOutline?: PdfOutlineItem[];
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  onAskAi?: (text: string, pageNumber?: number) => void;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: {
      type?: import("@/features/library/subsystems/reader/types/reader.types").AnnotationType;
      color?: string;
      comment?: string;
      quoteText?: string;
      pageLabel?: string | null;
      tags?: string[];
    },
  ) => Promise<unknown>;
  onDeleteAnnotation?: (annotationId: string, expectedVersion?: number) => Promise<unknown>;
  onExtractNotes?: (itemId: string) => Promise<unknown> | void;
  onRotatePageRight?: (pageNum?: number) => void;
  onRotatePageLeft?: (pageNum?: number) => void;
}

const emptySubscribe = () => () => {};
function useIsHydrated(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

export function ReaderSidebar({
  isOpen,
  onClose,
  onToggleOpen,
  currentPage,
  totalPages = 1,
  onJumpToPage,
  fulltext,
  paper,
  spaceId,
  attachmentId,
  pdfBlobUrl,
  pdfDocument,
  selectedIds,
  onSelectIds,
  onToggleSelect,
  onBatchChangeColor,
  onBatchDelete,
  onBatchAddToNote,
  annotations,
  annotationsCount = 0,
  isLoadingAnnotations = false,
  isAnnotationsError = false,
  onRefetchAnnotations,
  isUpdatingAnnotation = false,
  isExtractingNotes = false,
  isImportingAnnotations = false,
  onImportExternalAnnotations,
  pdfOutline = [],
  onAddToNote,
  onAskAi,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onExtractNotes,
  onRotatePageRight,
  onRotatePageLeft,
}: ReaderSidebarProps) {
  const [activeTab, setActiveTab] = useState<ReaderSidebarTab>("outline");
  const [outlineFilter, setOutlineFilter] = useState("");
  const [isOutlineSearchExpanded, setIsOutlineSearchExpanded] = useState(false);
  const [annotationsSearchQuery, setAnnotationsSearchQuery] = useState("");
  const [isAnnotationsSearchExpanded, setIsAnnotationsSearchExpanded] =
    useState(false);
  const [annotationsTypeFilter, setAnnotationsTypeFilter] = useState<string>("all");
  const [annotationsAuthorFilter, setAnnotationsAuthorFilter] = useState<string>("all");
  const [annotationsSortBy, setAnnotationsSortBy] = useState<
    "position" | "newest" | "oldest" | "color"
  >("position");
  const availableAuthors = useMemo(
    () => extractAnnotationFacets(annotations ?? []).availableAuthors,
    [annotations],
  );
  const effectiveAuthorFilter =
    annotationsAuthorFilter !== "all" && availableAuthors.includes(annotationsAuthorFilter)
      ? annotationsAuthorFilter
      : "all";
  const outlineKey = `${paper?.id ?? ""}::${attachmentId ?? ""}`;
  const [prevOutlineKey, setPrevOutlineKey] = useState(outlineKey);
  const [selectedOutlineId, setSelectedOutlineId] = useState<string | null>(
    null,
  );
  const [collapsedOutlineIds, setCollapsedOutlineIds] = useState<Set<string>>(
    () => new Set(),
  );
  if (prevOutlineKey !== outlineKey) {
    setPrevOutlineKey(outlineKey);
    setSelectedOutlineId(null);
    setCollapsedOutlineIds(new Set());
  }
  const outlineSearchInputRef = useRef<HTMLInputElement | null>(null);
  const annotationsSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [width, setWidth] = useState(288);
  const thumbContainerRef = useRef<HTMLDivElement | null>(null);
  const isMounted = useIsHydrated();
  const isTablet = useIsTablet();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      onCloseRef.current();
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        onCloseRef.current();
      }
    });
  }, []);

  const { isDragging, handleMouseDown } = usePanelResize({
    width,
    setWidth,
    direction: "right",
    minWidth: 240,
    maxWidth: 520,
  });

  const sections = useMemo(
    () => buildOutlineSections(fulltext?.sections, pdfOutline, outlineFilter),
    [fulltext?.sections, pdfOutline, outlineFilter],
  );

  const hasAnyOutline =
    (fulltext?.sections?.length ?? 0) > 0 || (pdfOutline?.length ?? 0) > 0;

  const isFulltextFallbackOutline =
    !(pdfOutline && pdfOutline.length > 0) && (fulltext?.sections?.length ?? 0) > 0;

  const filteredSections = useMemo(
    () =>
      filterVisibleOutlineSections(
        sections,
        outlineFilter,
        isFulltextFallbackOutline,
        collapsedOutlineIds,
      ),
    [sections, outlineFilter, isFulltextFallbackOutline, collapsedOutlineIds],
  );

  const activeOutlineSectionId = useMemo(
    () =>
      resolveActiveOutlineSectionId(
        filteredSections,
        selectedOutlineId,
        currentPage,
      ),
    [filteredSections, selectedOutlineId, currentPage],
  );

  const toggleOutlineCollapse = (sectionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setCollapsedOutlineIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const panelTitle = useMemo(() => {
    switch (activeTab) {
      case "outline":
        return "Document Outline";
      case "pages":
        return "Thumbnails";
      case "annotations":
      default:
        return "Annotations";
    }
  }, [activeTab]);

  const handleToggle = onToggleOpen || onClose;
  const isOutlineSearchOpen =
    activeTab === "outline" &&
    (isOutlineSearchExpanded || Boolean(outlineFilter));
  const isAnnotationsSearchOpen =
    activeTab === "annotations" &&
    (isAnnotationsSearchExpanded || Boolean(annotationsSearchQuery));

  if (!isOpen) return null;

  const sidebarInner = (
    <>
      {/* ── Leftmost Vertical Panel Bar (Activity Rail: w-10) ── */}
      <ReaderLeftRail
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
        }}
        isOpen={isOpen}
        onToggleOpen={handleToggle}
        annotationsCount={annotationsCount}
      />

      {/* ── Expandable Content Panel (w-72 or resized) ── */}
      <aside
        aria-label="Document navigation panel"
        style={isTablet ? undefined : { width: `${width}px` }}
        className={cn(
          "relative h-full min-h-full self-stretch border-r border-border bg-background flex flex-col shrink-0 select-text",
          isTablet && "w-[min(288px,calc(100vw-4rem))]",
          isDragging && "select-none transition-none",
        )}
      >
        <ReaderSidebarHeader
          activeTab={activeTab}
          panelTitle={panelTitle}
          isTablet={isTablet}
          onClose={onClose}
          hasAnyOutline={hasAnyOutline}
          isOutlineSearchOpen={isOutlineSearchOpen}
          outlineFilter={outlineFilter}
          onOutlineFilterChange={setOutlineFilter}
          onExpandOutlineSearch={() => {
            setIsOutlineSearchExpanded(true);
            setTimeout(() => outlineSearchInputRef.current?.focus(), 50);
          }}
          onCollapseOutlineSearch={() => setIsOutlineSearchExpanded(false)}
          outlineSearchInputRef={outlineSearchInputRef}
          isAnnotationsSearchOpen={isAnnotationsSearchOpen}
          annotationsSearchQuery={annotationsSearchQuery}
          onAnnotationsSearchQueryChange={setAnnotationsSearchQuery}
          onExpandAnnotationsSearch={() => {
            setIsAnnotationsSearchExpanded(true);
            setTimeout(() => annotationsSearchInputRef.current?.focus(), 50);
          }}
          onCollapseAnnotationsSearch={() => setIsAnnotationsSearchExpanded(false)}
          annotationsSearchInputRef={annotationsSearchInputRef}
          annotationsCount={annotations?.length ?? 0}
          annotationsTypeFilter={annotationsTypeFilter}
          onAnnotationsTypeFilterChange={setAnnotationsTypeFilter}
          availableAuthors={availableAuthors}
          annotationsAuthorFilter={effectiveAuthorFilter}
          onAnnotationsAuthorFilterChange={setAnnotationsAuthorFilter}
          annotationsSortBy={annotationsSortBy}
          onAnnotationsSortByChange={setAnnotationsSortBy}
          paperId={paper?.id}
          isExtractingNotes={isExtractingNotes}
          isImportingAnnotations={isImportingAnnotations}
          onExtractNotes={onExtractNotes}
          onImportExternalAnnotations={onImportExternalAnnotations}
        />

        {/* Content Body */}
        <div
          ref={thumbContainerRef}
          className={cn(
            "flex-1 min-h-0",
            activeTab === "annotations"
              ? "overflow-hidden"
              : activeTab === "outline"
                ? "overflow-y-auto px-1.5 py-2 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                : "overflow-y-auto p-2 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
          )}
        >
          {activeTab === "outline" ? (
            <OutlineTreeView
              filteredSections={filteredSections} activeOutlineSectionId={activeOutlineSectionId}
              collapsedOutlineIds={collapsedOutlineIds} outlineFilter={outlineFilter}
              onToggleCollapse={toggleOutlineCollapse}
              onSelectSection={(s) => {
                setSelectedOutlineId(s.id);
                onJumpToPage(s.page || 1, undefined, s.yRatio);
                if (isTablet) onClose();
              }}
            />
          ) : activeTab === "annotations" ? (
            paper ? (
              <AnnotationsPanel
                paper={paper} spaceId={spaceId || ""} attachmentId={attachmentId}
                annotations={annotations} searchQuery={annotationsSearchQuery}
                onSearchQueryChange={setAnnotationsSearchQuery} typeFilter={annotationsTypeFilter}
                onTypeFilterChange={setAnnotationsTypeFilter} authorFilter={effectiveAuthorFilter}
                onAuthorFilterChange={setAnnotationsAuthorFilter} sortBy={annotationsSortBy}
                onSortByChange={setAnnotationsSortBy} hideSearchBar={true}
                isLoading={isLoadingAnnotations} isError={isAnnotationsError}
                refetch={onRefetchAnnotations} isUpdating={isUpdatingAnnotation}
                isExtracting={isExtractingNotes} isImporting={isImportingAnnotations}
                onImportExternal={onImportExternalAnnotations} onNavigateToPage={onJumpToPage}
                selectedIds={selectedIds} onSelectIds={onSelectIds} onToggleSelect={onToggleSelect}
                onBatchChangeColor={onBatchChangeColor} onBatchDelete={onBatchDelete}
                onBatchAddToNote={onBatchAddToNote} onAddToNote={onAddToNote} onAskAi={onAskAi}
                onUpdateAnnotation={onUpdateAnnotation} onDeleteAnnotation={onDeleteAnnotation}
                onExtractNotes={onExtractNotes}
              />
            ) : (
              <EmptyState
                illustration={AllReferencesStackIllustration}
                title="No document loaded"
                description="Load a document to view annotations and highlights."
                isCompact
              />
            )
          ) : (
            <ThumbnailsView
              scrollContainerRef={thumbContainerRef} totalPages={totalPages} currentPage={currentPage}
              isEnabled={activeTab === "pages" && isOpen} pdfDocument={pdfDocument} pdfBlobUrl={pdfBlobUrl}
              onJumpToPage={onJumpToPage}
              onRotatePageRight={onRotatePageRight} onRotatePageLeft={onRotatePageLeft}
            />
          )}
        </div>

        {/* Right edge drag resize handle (desktop only) */}
        {!isTablet && (
          <div
            role="separator" aria-orientation="vertical" aria-valuenow={width} aria-valuemin={240} aria-valuemax={520}
            aria-label="Resize document navigation panel" tabIndex={0}
            onMouseDown={handleMouseDown} onDoubleClick={() => setWidth(288)}
            className="absolute top-0 bottom-0 -right-1.5 w-3 cursor-col-resize z-30 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          >
            <div className={cn("w-0.5 h-full transition-colors duration-150 group-hover:bg-primary", isDragging && "bg-primary")} />
          </div>
        )}
      </aside>
    </>
  );

  const mobileDrawer =
    isTablet && isMounted && typeof document !== "undefined"
      ? createPortal(
          <div className="lg:hidden">
            <div
              onClick={onClose}
              className="fixed inset-0 z-40 bg-black/50"
              aria-hidden="true"
            />
            <div className="fixed inset-y-0 left-0 z-50 flex h-full select-none shadow-raised-200 bg-background">
              {sidebarInner}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {mobileDrawer}
      {!isTablet && (
        <div className="hidden lg:flex h-full min-h-full self-stretch shrink-0 select-none z-20">
          {sidebarInner}
        </div>
      )}
    </>
  );
}

export default ReaderSidebar;
