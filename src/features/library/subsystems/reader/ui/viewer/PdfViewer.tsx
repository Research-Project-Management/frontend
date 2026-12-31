"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Document, pdfjs } from "react-pdf";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { AllReferencesStackIllustration } from "@/features/library/ui/primitives/LibraryIllustrations";
import { ErrorState } from "@/shared/components/ui/ErrorState";
import type {
  DocumentFulltext, ReaderDocument, ReaderAnnotation, AnnotationRect, ReaderNavigationTarget, PdfOutlineItem,
} from "@/features/library/subsystems/reader/types/reader.types";
import type { ReaderAnnotationTool } from "@/features/library/subsystems/reader/core/reader.store";
import {
  ANNOTATION_PALETTE_COLORS,
  computeEffectivePdfPageWidth,
  computeSpreadPairs,
  isPageInVirtualWindow,
  isRecord,
  resolvePdfOutlineFromDoc,
  type PdfOutlineProxyDoc,
  type PdfPageProxyLike,
} from "@/features/library/subsystems/reader/core/reader.view-model";
import { useViewerSearch, ViewerSearchBar, type PdfSearchDocumentProxy } from "@/features/library/subsystems/reader/ui/viewer/ViewerSearchBar";
import {
  useViewerSmartHover,
  ViewerSmartHoverPopover,
} from "@/features/library/subsystems/reader/ui/viewer/ViewerSmartHover";
import { TextSelectionToolbar } from "@/features/library/subsystems/reader/ui/viewer/TextSelectionToolbar";
import { AnnotationQuickEditCard } from "@/features/library/subsystems/reader/ui/viewer/AnnotationQuickEditCard";
import { PdfSelectionOverlay } from "@/features/library/subsystems/reader/ui/viewer/PdfSelectionOverlay";
import { ViewerPageCanvas, DocumentPageSkeleton } from "@/features/library/subsystems/reader/ui/viewer/ViewerPageCanvas";
import { usePdfViewerInteraction } from "@/features/library/subsystems/reader/core/use-pdf-interaction";
import { usePdfViewerViewport } from "./use-pdf-viewer-viewport";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { cn } from "@/shared/lib/utils";
import { setupPdfWorker, getSharedPdfDocumentOptions, isPdfDocumentValid } from "@/shared/lib/pdfjs-worker";
import { Button } from "@/shared/components/ui/button";

export { ANNOTATION_PALETTE_COLORS, DocumentPageSkeleton };

if (typeof window !== "undefined" && pdfjs?.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `${window.location.origin}/pdf.worker.min.mjs`;
}
setupPdfWorker();
const SHARED_PDF_OPTIONS = getSharedPdfDocumentOptions();
const EMPTY_ANNOTATIONS: ReaderAnnotation[] = [];

type ViewerPdfPageProxy = PdfPageProxyLike & { getTextContent: () => Promise<{ items: unknown[] }>; cleanup?: () => Promise<void> | void };
type ViewerPdfDocProxy = Omit<PdfSearchDocumentProxy, "getPage"> & Omit<PdfOutlineProxyDoc, "getPage"> & {
  cleanup?: () => Promise<void> | void; destroy?: () => Promise<void> | void;
  getPageLabels?: () => Promise<Array<string | null> | null>; getPage?: (pageNumber: number) => Promise<ViewerPdfPageProxy>;
};
function isViewerPdfDocProxy(doc: unknown): doc is ViewerPdfDocProxy {
  return isPdfDocumentValid(doc) && isRecord(doc) && typeof doc.numPages === "number";
}
function isCreatedReaderAnnotation(val: unknown): val is ReaderAnnotation {
  return isRecord(val) && typeof val.id === "string" && typeof val.type === "string" && typeof val.color === "string";
}

export interface ViewerProps {
  blobUrl: string | null; isLoading: boolean; error: string | null; onRetry?: () => void; attachmentId?: string; spaceId?: string;
  onAskAi?: (selectedText: string, pageNumber?: number) => void;
  onAnnotate?: (
    selectedText: string, pageNumber: number, colorHex?: string, rects?: AnnotationRect[],
    type?: "highlight" | "underline" | "note" | "text" | "rect" | "area" | "ink", comment?: string, pageLabel?: string | null,
  ) => Promise<unknown> | void;
  onUpdateAnnotation?: (
    annotationId: string, expectedVersion: number | undefined,
    dto: { color?: string; comment?: string; tags?: string[]; rects?: AnnotationRect[]; type?: import("@/features/library/subsystems/reader/types/reader.types").AnnotationType },
  ) => Promise<unknown>;
  annotations?: ReaderAnnotation[]; onDeleteAnnotation?: (annotation: ReaderAnnotation) => void;
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  fulltext?: DocumentFulltext | null; targetPage?: ReaderNavigationTarget | null; paper?: ReaderDocument;
  onVisiblePageChange?: (page: number) => void; onNavigateWithHistory?: (page: number) => void;
  onTotalPagesChange?: (total: number) => void; onOutlineLoad?: (outline: PdfOutlineItem[]) => void;
  onDocumentLoad?: (doc: unknown) => void; onDocumentLoaded?: (doc: unknown) => void;
  sharedPdfDocument?: unknown; onOpenInSplitView?: (pageNumber: number) => void;
  zoom?: number; onZoomChange?: (nextZoom: number) => void;
  onSelectFitMode?: (mode: "fit-width" | "fit-page" | "auto" | "custom") => void;
  rotation?: number; themeMode?: "normal" | "sepia" | "dark" | "invert";
  interactionMode?: "select" | "hand"; activeColor?: string; activeTool?: ReaderAnnotationTool;
  onSelectColor?: (color: string) => void; onSelectTool?: (tool: ReaderAnnotationTool) => void;
  isSearchOpen?: boolean; onCloseSearch?: () => void; initialSearchQuery?: string;
  viewMode?: "single" | "continuous" | "spread"; fitMode?: "fit-width" | "fit-page" | "auto" | "custom";
  isSuspended?: boolean;
  initialScrollTop?: number;
  onScrollPositionChange?: (scrollTop: number) => void;
}

export default function Viewer({
  blobUrl, isLoading, error, onRetry, attachmentId, spaceId, onAskAi, onAnnotate, onUpdateAnnotation,
  annotations = [], onDeleteAnnotation, onAddToNote, fulltext, targetPage, paper,
  onVisiblePageChange, onNavigateWithHistory, onTotalPagesChange, onOutlineLoad,
  onDocumentLoad, onDocumentLoaded, sharedPdfDocument, onOpenInSplitView,
  zoom: zoomProp, onZoomChange, onSelectFitMode, rotation = 0, themeMode = "normal",
  interactionMode = "select", activeColor, activeTool = "select",
  onSelectColor, onSelectTool,
  isSearchOpen = false, onCloseSearch, initialSearchQuery,
  viewMode = "continuous", fitMode = "fit-width",
  isSuspended = false,
  initialScrollTop,
  onScrollPositionChange,
}: ViewerProps) {
  const sharedPdfDocProxy = isViewerPdfDocProxy(sharedPdfDocument) ? sharedPdfDocument : null;
  const isSharedDocumentConsumer = Boolean(sharedPdfDocProxy);
  const [loadedNumPages, setLoadedNumPages] = useState<number>(0);
  const [docError, setDocError] = useState<string | null>(null);
  const [loadedPdfDocument, setLoadedPdfDocument] = useState<ViewerPdfDocProxy | null>(null);
  const [pageDimensions, setPageDimensions] = useState<Record<number, { width: number; height: number }>>({});
  const sourceKey = `${blobUrl ?? ""}::${attachmentId ?? ""}::${isSharedDocumentConsumer}`;
  const [prevSourceKey, setPrevSourceKey] = useState(sourceKey);
  if (prevSourceKey !== sourceKey) {
    setPrevSourceKey(sourceKey);
    setDocError(null);
    setLoadedNumPages(0);
    setLoadedPdfDocument(null);
    setPageDimensions({});
  }

  const pdfDocument = sharedPdfDocProxy ?? loadedPdfDocument;
  const numPages =
    sharedPdfDocProxy && sharedPdfDocProxy.numPages > 0
      ? sharedPdfDocProxy.numPages
      : loadedNumPages;

  const pageLabelsRef = useRef<Array<string | null>>([]);
  const pdfDocRef = useRef<{ cleanup?: () => Promise<void> | void; destroy?: () => Promise<void> | void } | null>(null);
  const currentZoom = Math.min(5.0, Math.max(0.25, zoomProp ?? 1.0));

  const {
    visiblePage, pulsingAnnotationId, scrollContainerRef, containerWidth, containerHeight, pageRefs,
    resetScrollState, clearProgrammaticScrollTarget, handleScroll, scrollToPage, handleRegisterPageRef,
  } = usePdfViewerViewport({
    numPages, isSuspended, viewMode, initialScrollTop, onScrollPositionChange, onVisiblePageChange,
    targetPage, blobUrl, attachmentId, currentZoom, onZoomChange, onSelectFitMode,
  });

  useEffect(() => {
    if (!sharedPdfDocProxy) return;
    pdfDocRef.current = sharedPdfDocProxy;
    if (sharedPdfDocProxy.numPages > 0) {
      onTotalPagesChange?.(sharedPdfDocProxy.numPages);
    }
    if (typeof sharedPdfDocProxy.getPageLabels === "function") {
      void sharedPdfDocProxy
        .getPageLabels()
        .then((labels) => {
          pageLabelsRef.current = Array.isArray(labels) ? labels : [];
        })
        .catch(() => {
          pageLabelsRef.current = [];
        });
    }
  }, [sharedPdfDocProxy, onTotalPagesChange]);

  const onDocumentLoadRef = useRef(onDocumentLoad);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);
  useEffect(() => {
    onDocumentLoadRef.current = onDocumentLoad;
    onDocumentLoadedRef.current = onDocumentLoaded;
  }, [onDocumentLoad, onDocumentLoaded]);

  const activeDocKeyRef = useRef("");
  useEffect(() => {
    activeDocKeyRef.current = `${blobUrl ?? ""}::${attachmentId ?? ""}`;
    resetScrollState();
    pageLabelsRef.current = [];
    return () => {
      if (!isSharedDocumentConsumer) {
        try {
          void pdfDocRef.current?.cleanup?.();
        } catch (_err) {
          // Ignore cleanup errors on unmount/blob transition
        }
        pdfDocRef.current = null;
        onDocumentLoadRef.current?.(null);
        onDocumentLoadedRef.current?.(null);
      }
    };
  }, [blobUrl, attachmentId, isSharedDocumentConsumer, resetScrollState]);

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, ReaderAnnotation[]>();
    for (const ann of annotations || []) {
      const p = ann.pageIndex !== undefined && ann.pageIndex !== null ? ann.pageIndex + 1 : ann.pageNumber || 1;
      const list = map.get(p);
      if (list) list.push(ann);
      else map.set(p, [ann]);
    }
    return map;
  }, [annotations]);

  const {
    searchQuery, setSearchQuery, matchCase, setMatchCase, wholeWords, setWholeWords,
    currentMatchIdx, searchMatches, pagesWithMatches, isSearchPending, searchInputRef, handleNextMatch, handlePrevMatch, customTextRenderer,
  } = useViewerSearch({
    isSearchOpen, initialSearchQuery, attachmentId, spaceId, fulltext, numPages, pageRefs, pdfDocument, scrollToPage,
  });

  const handleAnnotateWithPageLabel = useCallback(
    (
      selectedText: string, pageNumber: number, colorHex?: string, rects?: AnnotationRect[],
      type?: "highlight" | "underline" | "note" | "text" | "rect" | "area" | "ink", comment?: string,
    ): Promise<ReaderAnnotation | undefined | void> | void => {
      const resolvedLabel = pageLabelsRef.current[pageNumber - 1] ?? undefined;
      const result = onAnnotate?.(selectedText, pageNumber, colorHex, rects, type, comment, resolvedLabel);
      return result instanceof Promise ? result.then((r) => (isCreatedReaderAnnotation(r) ? r : undefined)) : undefined;
    },
    [onAnnotate],
  );

  const interaction = usePdfViewerInteraction({
    scrollContainerRef, visiblePage, activeTool, activeColor, interactionMode, rotation, isSuspended,
    onAnnotate: handleAnnotateWithPageLabel,
  });

  const handleNavigateOrScrollToPage = useCallback(
    (pageNumber: number) => {
      if (onNavigateWithHistory) onNavigateWithHistory(pageNumber);
      else scrollToPage(pageNumber);
    },
    [onNavigateWithHistory, scrollToPage],
  );

  const smartHover = useViewerSmartHover({
    scrollContainerRef, fulltext, numPages, pdfDocument,
    rotation, visiblePage, onNavigatePage: handleNavigateOrScrollToPage,
  });

  const onDocumentLoadSuccess = (rawDoc: unknown) => {
    if (!isViewerPdfDocProxy(rawDoc)) return;
    const doc = rawDoc;
    pdfDocRef.current = doc;
    setLoadedPdfDocument(doc);
    onDocumentLoad?.(doc);
    onDocumentLoaded?.(doc);
    setLoadedNumPages(doc.numPages);
    onTotalPagesChange?.(doc.numPages);
    setDocError(null);

    if (typeof doc.getPageLabels === "function") {
      void doc
        .getPageLabels()
        .then((labels) => {
          if (pdfDocRef.current !== doc) return;
          pageLabelsRef.current = Array.isArray(labels) ? labels : [];
        })
        .catch(() => {
          if (pdfDocRef.current !== doc) return;
          pageLabelsRef.current = [];
        });
    }

    if (typeof doc.getPage === "function") {
      void doc
        .getPage(1)
        .then((firstPage) => {
          try {
            if (pdfDocRef.current !== doc) return;
            const vp = firstPage?.getViewport?.({ scale: 1 });
            const vpWidth = vp?.width;
            const vpHeight = vp?.height;
            if (
              typeof vpWidth === "number" &&
              typeof vpHeight === "number" &&
              Number.isFinite(vpWidth) &&
              Number.isFinite(vpHeight) &&
              vpWidth > 0 &&
              vpHeight > 0
            ) {
              setPageDimensions((prev) => {
                if (prev[1]) return prev;
                return { ...prev, 1: { width: vpWidth, height: vpHeight } };
              });
            }
          } finally {
            void firstPage?.cleanup?.();
          }
        })
        .catch(() => {});
    }

    if (onOutlineLoad && typeof doc.getOutline === "function") {
      void resolvePdfOutlineFromDoc(doc)
        .then((resolvedOutline) => {
          if (pdfDocRef.current !== doc) return;
          onOutlineLoad(resolvedOutline);
        })
        .catch(() => {
          if (pdfDocRef.current !== doc) return;
          onOutlineLoad([]);
        });
    }
  };

  const onDocumentLoadError = () => {
    setDocError("Failed to render PDF. The file may be corrupted.");
  };

  const normalizedFitMode =
    fitMode === "fit-page" || fitMode === "auto" || fitMode === "custom"
      ? fitMode
      : "fit-width";
  const effectivePageWidth = computeEffectivePdfPageWidth({
    containerWidth,
    containerHeight,
    zoom: currentZoom,
    fitMode: normalizedFitMode,
    viewMode,
  });
  const renderedRowWidth =
    viewMode === "spread" && numPages > 1
      ? effectivePageWidth * 2 + 16
      : effectivePageWidth;
  const needsHorizontalScroll =
    currentZoom > 1.0 || renderedRowWidth > containerWidth;

  const spreadPairs = useMemo(() => computeSpreadPairs(numPages), [numPages]);

  const handlePageDimensionsLoad = useCallback(
    (pageNum: number, origW: number, origH: number) => {
      setPageDimensions((prev) => {
        const existing = prev[pageNum];
        if (existing && existing.width === origW && existing.height === origH) {
          return prev;
        }
        return { ...prev, [pageNum]: { width: origW, height: origH } };
      });
    },
    [],
  );

  const { handlePageOverlayClick } = smartHover;
  const { handlePageClick } = interaction;
  const handleViewerPageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, clickedPageNum: number) => {
      if (
        interactionMode !== "hand" &&
        activeTool === "select" &&
        handlePageOverlayClick(e, clickedPageNum)
      ) {
        return;
      }
      void handlePageClick(e, clickedPageNum);
    },
    [interactionMode, activeTool, handlePageOverlayClick, handlePageClick],
  );

  const renderPageCard = (pageNum: number) => {
    const inWindow =
      !isSuspended &&
      (numPages <= 6 ||
        viewMode === "single" ||
        interaction.areaSelection?.pageNum === pageNum ||
        interaction.inlineTextInput?.pageNum === pageNum ||
        isPageInVirtualWindow({
          pageNum,
          visiblePage,
          totalPages: numPages,
          viewMode,
          pinnedPage: targetPage?.pageNumber,
        }));

    const pageAnns = annotationsByPage.get(pageNum) ?? EMPTY_ANNOTATIONS;
    const pagePulsingId =
      pulsingAnnotationId && pageAnns.some((a) => a.id === pulsingAnnotationId)
        ? pulsingAnnotationId
        : null;
    const rawActiveAnnotationId = interaction.activeHighlightTooltip?.id;
    const pageActiveAnnotationId =
      rawActiveAnnotationId && pageAnns.some((a) => a.id === rawActiveAnnotationId)
        ? rawActiveAnnotationId
        : undefined;
    const pageInlineInput =
      interaction.inlineTextInput?.pageNum === pageNum
        ? interaction.inlineTextInput
        : null;
    const pageAreaSelection =
      interaction.areaSelection?.pageNum === pageNum
        ? interaction.areaSelection
        : null;
    const pageInkDrawing =
      interaction.inkDrawing?.pageNum === pageNum
        ? interaction.inkDrawing
        : null;

    const pageSemanticOverlays = smartHover.overlaysByPage[pageNum];
    const pageHoveredOverlayId =
      smartHover.hoveredOverlayId &&
      pageSemanticOverlays?.some((o) => o.id === smartHover.hoveredOverlayId)
        ? smartHover.hoveredOverlayId
        : null;

    return (
      <ViewerPageCanvas
        key={pageNum} pageNum={pageNum} inWindow={inWindow}
        effectivePageWidth={effectivePageWidth} rotation={rotation} themeMode={themeMode}
        activeTool={activeTool} activeColor={activeColor} cachedDim={pageDimensions[pageNum] || pageDimensions[1]}
        pdfDocument={sharedPdfDocProxy || pdfDocument} pageAnnotations={pageAnns}
        semanticOverlays={pageSemanticOverlays}
        hoveredSemanticOverlayId={pageHoveredOverlayId}
        pulsingAnnotationId={pagePulsingId} activeAnnotationId={pageActiveAnnotationId} inlineTextInput={pageInlineInput}
        areaSelection={pageAreaSelection} inkDrawing={pageInkDrawing}
        customTextRenderer={!wholeWords || pagesWithMatches.has(pageNum) ? customTextRenderer : undefined} onRegisterPageRef={handleRegisterPageRef}
        onPageDimensionsLoad={handlePageDimensionsLoad}
        onPageClick={handleViewerPageClick}
        onPageMouseDown={interaction.handlePageMouseDown} onPageMouseMove={interaction.handlePageMouseMove}
        onPageMouseUp={interaction.handlePageMouseUp} onInlineTextChange={interaction.setInlineTextInput}
        onSaveInlineText={interaction.handleSaveInlineText} onOpenAnnotationCard={interaction.openAnnotationCard}
        onHoverExternalLink={smartHover.showExternalLinkPopup}
        onLeaveLink={smartHover.scheduleDismissSmartHover}
        onNavigatePage={handleNavigateOrScrollToPage}
        onDeleteAnnotation={onDeleteAnnotation} onUpdateAnnotation={onUpdateAnnotation}
      />
    );
  };

  const renderPagesLayout = () => {
    if (viewMode === "spread") {
      return (
        <div className="min-w-full flex flex-col items-center gap-4 pb-8 max-w-[1920px] mx-auto">
          {spreadPairs.map(([p1, p2]) => (
            <div key={p1} className="flex flex-row justify-center items-start gap-4">
              {renderPageCard(p1)}
              {p2 && renderPageCard(p2)}
            </div>
          ))}
        </div>
      );
    }
    if (viewMode === "single") {
      return (
        <div className="min-w-full flex flex-col items-center min-h-full justify-center">
          {renderPageCard(Math.min(Math.max(1, visiblePage), numPages || 1))}
        </div>
      );
    }
    return (
      <div className="min-w-full flex flex-col items-center gap-0 pb-8">
        {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => renderPageCard(pageNum))}
      </div>
    );
  };

  return (
    <div
      className={cn(
        "relative flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-canvas",
        isSuspended && "invisible pointer-events-none select-none",
      )}
      style={isSuspended ? { contentVisibility: "hidden" } : undefined}
    >
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onWheel={clearProgrammaticScrollTarget}
        onTouchMove={clearProgrammaticScrollTarget}
        onTouchEnd={interaction.handleMouseUpCombined}
        onMouseUp={interaction.handleMouseUpCombined}
        onMouseDown={(e) => {
          clearProgrammaticScrollTarget();
          smartHover.cancelHoverOpen();
          smartHover.setSmartHoverCard(null);
          interaction.handleMouseDown(e);
        }}
        onMouseMove={(e) => {
          interaction.handleMouseMove(e);
          smartHover.handleContainerMouseMove(e);
        }}
        onMouseOver={smartHover.handleContainerMouseOver}
        onMouseLeave={() => {
          smartHover.scheduleDismissSmartHover();
        }}
        className={cn(
          "flex-1 w-full relative bg-canvas pdf-custom-selection",
          needsHorizontalScroll
            ? "overflow-x-auto overflow-y-auto"
            : "overflow-y-auto overflow-x-hidden",
          interactionMode === "hand"
            ? "cursor-grab active:cursor-grabbing select-none"
            : smartHover.hoveredOverlayId && activeTool === "select"
              ? "!cursor-pointer select-text [&_.textLayer]:!cursor-pointer [&_.textLayer_*]:!cursor-pointer [&_.react-pdf__Page__textLayer]:!cursor-pointer [&_.react-pdf__Page__textLayer_*]:!cursor-pointer"
              : "select-text",
        )}
      >
        <PdfSelectionOverlay scrollContainerRef={scrollContainerRef} />
        {isSearchOpen && (
          <ViewerSearchBar
            searchInputRef={searchInputRef} searchQuery={searchQuery} onSearchQueryChange={setSearchQuery}
            matchCase={matchCase} onToggleMatchCase={() => setMatchCase((v) => !v)}
            wholeWords={wholeWords} onToggleWholeWords={() => setWholeWords((v) => !v)}
            matchCount={searchMatches.length} currentMatchIdx={currentMatchIdx}
            isSearchPending={isSearchPending}
            onNextMatch={handleNextMatch} onPrevMatch={handlePrevMatch} onClose={onCloseSearch}
          />
        )}

        {error || docError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 gap-4">
            <ErrorState
              title="Unable to load document"
              error={error || docError || "An error occurred while loading this document."}
              action={
                onRetry ? (
                  <Button variant="ghost"
                    type="button"
                    onClick={() => {
                      setDocError(null);
                      onRetry();
                    }}
                    className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-3 text-inherit hover:bg-transparent hover:bg-card mt-2 inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 text-12 font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    Try again
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : !blobUrl && !sharedPdfDocProxy ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 p-6 text-center">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center gap-4 py-6">
                <DocumentPageSkeleton width={effectivePageWidth} />
              </div>
            ) : (
              <EmptyState
        illustration={AllReferencesStackIllustration}
        title="Document file not found"
        description="No valid PDF document path found for this entry."
      />
            )}
          </div>
        ) : sharedPdfDocProxy && isPdfDocumentValid(sharedPdfDocProxy) ? (
          <div className="w-max min-w-full flex flex-col items-center">
            {renderPagesLayout()}
          </div>
        ) : (
          <Document
            key={blobUrl} file={blobUrl} options={SHARED_PDF_OPTIONS}
            externalLinkTarget="_blank" externalLinkRel="noopener noreferrer"
            onItemClick={({ pageNumber }) => {
              if (pageNumber >= 1) {
                if (onNavigateWithHistory) onNavigateWithHistory(pageNumber);
                else scrollToPage(pageNumber);
              }
            }}
            className="w-max min-w-full flex flex-col items-center"
            onLoadSuccess={onDocumentLoadSuccess} onLoadError={onDocumentLoadError}
            loading={<div className="min-w-full flex flex-col items-center pb-8"><DocumentPageSkeleton width={effectivePageWidth} /></div>}
          >
            {pdfDocument && numPages > 0 ? renderPagesLayout() : null}
          </Document>
        )}

        {interaction.activeHighlightTooltip && (
          <AnnotationQuickEditCard
            tooltip={interaction.activeHighlightTooltip} visiblePage={visiblePage}
            onUpdateAnnotation={onUpdateAnnotation} onDeleteAnnotation={onDeleteAnnotation}
            onAddToNote={onAddToNote}
            onAskAi={onAskAi}
            onUpdateTooltip={interaction.setActiveHighlightTooltip}
            onClose={() => interaction.setActiveHighlightTooltip(null)}
          />
        )}

        {interaction.showFloatingMenu && interaction.selectedText && (
          <TextSelectionToolbar
            selectedText={interaction.selectedText} selectedPageNum={interaction.selectedPageNum}
            selectedRects={interaction.selectedRects} selectedPageSegments={interaction.selectedPageSegments}
            menuPosition={interaction.menuPosition}
            activeColor={activeColor} activeTool={activeTool} paper={paper} visiblePage={visiblePage}
            onAnnotate={handleAnnotateWithPageLabel} onUpdateAnnotation={onUpdateAnnotation} onSelectColor={onSelectColor} onSelectTool={onSelectTool}
            onOpenAnnotationCard={interaction.openAnnotationCard} onAskAi={onAskAi}
            onClose={() => interaction.setShowFloatingMenu(false)}
          />
        )}

        {smartHover.smartHoverCard && (
          <ViewerSmartHoverPopover
            card={smartHover.smartHoverCard} onCancelDismiss={smartHover.cancelHoverDismiss}
            onScheduleDismiss={smartHover.scheduleDismissSmartHover}
            onPopoverHoverChange={smartHover.setPopoverHovered}
            onDismiss={() => smartHover.setSmartHoverCard(null)}
            onJumpToPage={handleNavigateOrScrollToPage} onOpenInSplitView={onOpenInSplitView}
          />
        )}
      </div>
    </div>
  );
}
