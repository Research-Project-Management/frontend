"use client";

import { resolveEpubOrSnapshot, warmViewerPool } from "@/features/library/subsystems/reader/core/reader.view-model";

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "@/shared/components/ui/error-boundary";
import { useRouter, useSearchParams } from "next/navigation";
import { openInNewTab } from "@/features/library/core/coordinator/citation.coordinator";
import {
  useReader,
  useExportAnnotatedPdf,
} from "@/features/library/subsystems/reader/core/use-reader";
import { useShallow } from "zustand/react/shallow";
import { useReaderStore } from "@/features/library/subsystems/reader/core/reader.store";
import { useLibraryUIStore } from "@/features/library/core/store/ui.store";
import {
  useAiCompanionStore,
  AiCompanionSidebar,
} from "@/features/library/core/adapters/external-features.adapter";
import { useLibraryPermissions, useActiveLibrarySpace } from "@/features/library/core/coordinator/navigation.coordinator";
import { ReaderInspector } from "@/features/library/ui/inspector/LibraryInspector";
import Topbar, { ReaderRetractionBanner } from "@/features/library/subsystems/reader/ui/ReaderTopbar";
import ReaderToolbar from "@/features/library/subsystems/reader/ui/ReaderToolbar";
import type { AnnotationRect, ReaderNavigationTarget, PdfOutlineItem } from "@/features/library/subsystems/reader/types/reader.types";
import {
  useReaderTabHistory, useReaderTabPresentation, useReaderKeyboardShortcuts,
} from "@/features/library/subsystems/reader/core/use-reader-tabs";
import { useReaderTabCoordinator } from "./use-reader-tab-coordinator";
import { ReaderMainCanvas } from "./ReaderMainCanvas";
import { isInputOrModalFocused } from "@/features/library/core/coordinator/shortcuts.coordinator";
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from "@/shared/hooks/use-media-query";
import { asRecord, getStringField } from "@/features/library/subsystems/reader/core/reader.view-model";

const Sidebar = dynamic(() => import("@/features/library/subsystems/reader/ui/ReaderSidebar"), { ssr: false });
const BibtexModal = dynamic(() => import("@/features/library/ui/modals/BibtexModal").then((m) => m.PaperBibtexDialog), { ssr: false });

interface ReaderPageProps { paperId?: string | null; onBack?: () => void; }

export function ReaderPage({ paperId, onBack }: ReaderPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSearchQuery = searchParams.get("q") || searchParams.get("search") || undefined;
  const { name: activeSpaceName } = useActiveLibrarySpace();
  const { canEditItem: canEdit, canAnnotate = false } = useLibraryPermissions();
  const { state, actions } = useReader(paperId, onBack);
  const {
    spaceId, isProject, rawProjectId, isLoadingPapers, paper, paperUrl, pdfBlobUrl,
    pdfLoading, pdfError, pendingNoteText, bibtexOpen, fulltext, targetPage,
    isSidebarOpen, visiblePage, numPages, zoom, selectedAnnotationIds,
    annotations, isLoadingAnnotations, isAnnotationsError, isUpdatingAnnotation,
    isExtractingNotes, isImportingAnnotations, effectiveAttachmentId,
  } = state;

  const {
    setBibtexOpen, handleAddToNote, handleAnnotate, handleNavigateToPage,
    handleNavigateToAnnotation, setPendingNoteText, goBack,
    setIsSidebarOpen, setZoom, setSelectedAnnotationIds, handleToggleSelectAnnotation,
    handleBatchChangeColor, handleBatchDelete, handleBatchAddToNote,
    deleteAnnotation, updateAnnotation, extractNotes, importExternal, refetchAnnotations,
  } = actions;

  // Standard URL citation jumping: ?page=X&annotation=Y (only fires when URL params change and paper is loaded)
  const lastHandledDeepLinkRef = useRef<string>("");
  const navigateToAnnotationRef = useRef(handleNavigateToAnnotation);
  useEffect(() => {
    navigateToAnnotationRef.current = handleNavigateToAnnotation;
  }, [handleNavigateToAnnotation]);
  useEffect(() => {
    if (!paper?.id) return;
    const pageParam = searchParams.get("page");
    const annParam = searchParams.get("annotation") || undefined;
    const linkKey = `${paper.id}:${effectiveAttachmentId || ""}:${pageParam || ""}:${annParam || ""}`;
    if (lastHandledDeepLinkRef.current === linkKey) return;
    lastHandledDeepLinkRef.current = linkKey;
    if (pageParam) {
      const p = parseInt(pageParam, 10);
      if (!isNaN(p) && p >= 1) navigateToAnnotationRef.current(p, annParam);
    }
  }, [searchParams, paper?.id, effectiveAttachmentId]);

  // Multi-Tab Store
  const {
    tabs, activeTabId, openReader, closeTab, closeOtherTabs, reorderTabs, setActiveTab, updateTabState,
    activeColor, setActiveColor, activeTool, setActiveTool,
    pendingCitationNav, clearCitationNavigate,
  } = useReaderStore(
    useShallow((s) => ({
      tabs: s.tabs, activeTabId: s.activeTabId, openReader: s.openReader,
      closeTab: s.closeTab, closeOtherTabs: s.closeOtherTabs, reorderTabs: s.reorderTabs, setActiveTab: s.setActiveTab, updateTabState: s.updateTabState,
      activeColor: s.activeColor, setActiveColor: s.setActiveColor,
      activeTool: s.activeTool, setActiveTool: s.setActiveTool,
      pendingCitationNav: s.pendingCitationNav, clearCitationNavigate: s.clearCitationNavigate,
    })),
  );

  const effectiveTabId = paper?.id || activeTabId;
  const activeTab = tabs.find((t) => t.id === effectiveTabId);

  const pushRoute = useCallback((url: string) => router.push(url), [router]);

  const {
    standbyViewers,
    getPaperUrl,
    handleSelectTab,
    handleCloseTab,
    handleCloseOtherTabs,
    handleMoveTabToNewWindow,
    handlePrefetchTab,
    handleSelectNextTab,
    handleSelectPrevTab,
    handleSelectTabByIndex,
    handleCloseCurrentActiveTab,
  } = useReaderTabCoordinator({
    effectiveTabId,
    activeTabId,
    activeTab,
    tabs,
    paperId: paper?.id,
    paperTitle: paper?.title,
    paperUrl,
    pdfBlobUrl,
    spaceId,
    effectiveAttachmentId,
    isProject,
    rawProjectId,
    openReader,
    closeTab,
    closeOtherTabs,
    setActiveTab,
    updateTabState,
    goBack,
    pushRoute,
  });

  // Reader inspector toggle backed directly by global library UI store
  const isGlobalInspectorOpen = useLibraryUIStore((s) => s.isInspectorOpen);
  const setIsGlobalInspectorOpen = useLibraryUIStore((s) => s.setIsInspectorOpen);
  const handleToggleInspector = useCallback(() => {
    const next = !isGlobalInspectorOpen;
    if (next && typeof window !== "undefined" && window.matchMedia?.(MEDIA_QUERY_TABLET).matches) {
      setIsSidebarOpen(false);
    }
    setIsGlobalInspectorOpen(next);
  }, [isGlobalInspectorOpen, setIsGlobalInspectorOpen, setIsSidebarOpen]);
  const handleCloseInspector = useCallback(() => setIsGlobalInspectorOpen(false), [setIsGlobalInspectorOpen]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const closeDrawers = () => { setIsSidebarOpen(false); setIsGlobalInspectorOpen(false); };
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) closeDrawers();
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => { if (matches) closeDrawers(); });
  }, [setIsSidebarOpen, setIsGlobalInspectorOpen]);

  // In-Document Search
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(Boolean(initialSearchQuery));

  // Page Presentation Mode (Continuous Scroll, Single Page, Two Pages/Spread)
  const [fallbackViewMode, setFallbackViewMode] = useState<"single" | "continuous" | "spread">(() => activeTab?.viewMode ?? "continuous");
  const viewMode: "single" | "continuous" | "spread" = activeTab?.viewMode ?? fallbackViewMode;

  const setViewMode = useCallback(
    (next: "single" | "continuous" | "spread") => {
      setFallbackViewMode(next);
      if (effectiveTabId && effectiveTabId !== "library") updateTabState(effectiveTabId, { viewMode: next });
    },
    [effectiveTabId, updateTabState],
  );

  const { fitMode, setFitMode, rotation, setRotation, themeMode, setThemeMode, setTabZoom } = useReaderTabPresentation({
    effectiveTabId, activeTab, zoom, visiblePage, setZoom, updateTabState,
  });

  // Global keyboard shortcut: Ctrl+F / Cmd+F to toggle document search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        if (isInputOrModalFocused(e.target)) return;
        e.preventDefault();
        setIsSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Academic Reader States (Pan/Select, Split View, Reading Mode, Lock Tool)
  const [fallbackInteractionMode, setFallbackInteractionMode] = useState<"select" | "hand">(() => activeTab?.interactionMode ?? "select");
  const [fallbackSplitMode, setFallbackSplitMode] = useState<"none" | "horizontal" | "vertical">(() => activeTab?.splitMode ?? "none");
  const [fallbackSecondaryPage, setFallbackSecondaryPage] = useState<number>(() => activeTab?.secondaryPage ?? 1);
  const interactionMode: "select" | "hand" = activeTab?.interactionMode ?? fallbackInteractionMode;
  const splitMode: "none" | "horizontal" | "vertical" = activeTab?.splitMode ?? fallbackSplitMode;
  const secondaryPage: number = activeTab?.secondaryPage ?? fallbackSecondaryPage;

  const setInteractionMode = useCallback(
    (next: "select" | "hand") => {
      setFallbackInteractionMode(next);
      if (effectiveTabId && effectiveTabId !== "library") updateTabState(effectiveTabId, { interactionMode: next });
    },
    [effectiveTabId, updateTabState],
  );

  const setSecondaryPage = useCallback(
    (next: number) => {
      setFallbackSecondaryPage(next);
      if (effectiveTabId && effectiveTabId !== "library") updateTabState(effectiveTabId, { secondaryPage: next });
    },
    [effectiveTabId, updateTabState],
  );

  const [secondaryScrollRequest, setSecondaryScrollRequest] = useState<ReaderNavigationTarget | null>(null);
  const [isReadingMode, setIsReadingMode] = useState<boolean>(false);
  const [isToolLocked, setIsToolLocked] = useState<boolean>(false);
  const [pdfOutline, setPdfOutline] = useState<PdfOutlineItem[]>([]);
  const [sharedPdfDocument, setSharedPdfDocument] = useState<unknown>(null);

  const docResetKey = `${paper?.id ?? ""}::${effectiveAttachmentId ?? ""}`;
  const [prevDocResetKey, setPrevDocResetKey] = useState(docResetKey);
  if (prevDocResetKey !== docResetKey) {
    setPrevDocResetKey(docResetKey);
    setPdfOutline([]);
    setSharedPdfDocument(null);
    setFallbackViewMode(activeTab?.viewMode ?? "continuous");
    setFallbackInteractionMode(activeTab?.interactionMode ?? "select");
    setFallbackSplitMode(activeTab?.splitMode ?? "none");
    setFallbackSecondaryPage(activeTab?.secondaryPage ?? 1);
  }

  const handleToggleReadingMode = useCallback(() => setIsReadingMode((v) => !v), []);

  const handleOpenInSplitView = useCallback(
    (targetPageNum: number) => {
      const nextSplit = splitMode === "none" ? "vertical" : splitMode;
      setFallbackSplitMode(nextSplit);
      setFallbackSecondaryPage(targetPageNum);
      if (effectiveTabId && effectiveTabId !== "library") {
        updateTabState(effectiveTabId, { splitMode: nextSplit, secondaryPage: targetPageNum });
      }
      setSecondaryScrollRequest({ pageNumber: targetPageNum, timestamp: Date.now() });
    },
    [splitMode, effectiveTabId, updateTabState],
  );

  const handleSelectSplitMode = useCallback(
    (nextMode: "none" | "horizontal" | "vertical") => {
      setFallbackSplitMode(nextMode);
      if (splitMode === "none" && nextMode !== "none") {
        setFallbackSecondaryPage(visiblePage);
        if (effectiveTabId && effectiveTabId !== "library") {
          updateTabState(effectiveTabId, { splitMode: nextMode, secondaryPage: visiblePage });
        }
        setSecondaryScrollRequest({ pageNumber: visiblePage, timestamp: Date.now() });
      } else if (effectiveTabId && effectiveTabId !== "library") {
        updateTabState(effectiveTabId, { splitMode: nextMode });
      }
    },
    [splitMode, visiblePage, effectiveTabId, updateTabState],
  );

  const { pageHistory, forwardHistory, handleNavigateToPageWithHistory, handleNavigateBack, handleNavigateForward } = useReaderTabHistory({
    effectiveTabId, visiblePage, onNavigateToPage: handleNavigateToPage, onNavigateToAnnotation: actions.handleNavigateToAnnotation,
  });

  useEffect(() => {
    if (!pendingCitationNav) return;
    if (paper?.id === pendingCitationNav.paperId) {
      handleNavigateToPageWithHistory(pendingCitationNav.pageNumber);
      clearCitationNavigate();
      return;
    }
    const routeTargetId = paperId || (effectiveTabId !== "library" ? effectiveTabId : undefined);
    if (routeTargetId !== pendingCitationNav.paperId) {
      router.push(getPaperUrl(pendingCitationNav.paperId));
    }
  }, [
    pendingCitationNav, paper?.id, paperId, effectiveTabId,
    handleNavigateToPageWithHistory, clearCitationNavigate, router, getPaperUrl,
  ]);

  useReaderKeyboardShortcuts({
    activeTool: activeTool || "select", setActiveTool, setInteractionMode,
    onNavigateBack: handleNavigateBack, onNavigateForward: handleNavigateForward,
    onNavigatePage: handleNavigateToPageWithHistory, visiblePage, totalPages: numPages,
    setTabZoom, setFitMode, setRotation,
    onSelectNextTab: handleSelectNextTab, onSelectPrevTab: handleSelectPrevTab,
    onCloseActiveTab: handleCloseCurrentActiveTab, onSelectTabByIndex: handleSelectTabByIndex,
  });

  // Escape key exits distraction-free reading mode or resets active annotation tool to 'select'
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isInputOrModalFocused(e.target)) return;
      if (isReadingMode) { setIsReadingMode(false); return; }
      if (activeTool && activeTool !== "select") setActiveTool("select");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isReadingMode, activeTool, setActiveTool]);

  const handleRotate = useCallback(() => setRotation((r) => (r + 90) % 360), [setRotation]);
  const handleRotateCcw = useCallback(() => setRotation((r) => (r + 270) % 360), [setRotation]);

  const handleToggleThemeMode = useCallback(
    (mode?: "normal" | "dark" | "sepia" | "invert") => {
      if (mode) setThemeMode(mode);
      else setThemeMode((m) => (m === "normal" ? "sepia" : m === "sepia" ? "dark" : "normal"));
    },
    [setThemeMode],
  );

  const handleEpubPageChange = useCallback(
    (curr: number, total: number) => { actions.setVisiblePage(curr); actions.setNumPages(total); },
    [actions],
  );

  const handleAddToNoteAndExitReadingMode = useCallback(
    (text: string, pageNumber?: number, annotationId?: string) => {
      if (isReadingMode) setIsReadingMode(false);
      handleAddToNote(text, pageNumber, annotationId);
    },
    [isReadingMode, handleAddToNote],
  );

  const setQuotedPassage = useAiCompanionStore((s) => s.setQuotedPassage);

  const handleAskAiWithSelection = useCallback(
    (selectedText: string, pageNumber?: number) => {
      const cleaned = selectedText.trim();
      if (!cleaned) return;
      if (isReadingMode) setIsReadingMode(false);
      setQuotedPassage({
        text: cleaned, pageNumber: pageNumber || visiblePage,
        paperId: paper?.id, paperTitle: paper?.title || "Current Paper",
      });
    },
    [isReadingMode, setQuotedPassage, visiblePage, paper?.id, paper?.title],
  );

  // If tool is not locked and is not 'select', revert back to 'select' after creating annotation
  const handleAnnotateWithLock = useCallback(
    async (
      text: string, pageNum?: number, colorHex?: string, rects?: AnnotationRect[],
      type?: "highlight" | "underline" | "note" | "text" | "rect" | "area" | "ink",
      comment?: string, pageLabel?: string | null,
    ) => {
      const res = await handleAnnotate(text, pageNum, colorHex, rects, type, comment, pageLabel);
      if (!isToolLocked && activeTool !== "select") setActiveTool("select");
      return res;
    },
    [handleAnnotate, isToolLocked, activeTool, setActiveTool],
  );

  const { exportAnnotatedPdf } = useExportAnnotatedPdf(spaceId || "user");

  const handleExportAnnotatedPdf = useCallback(async () => {
    const currentPaperId = paper?.id || activeTabId;
    if (!currentPaperId || currentPaperId === "library") return;
    try {
      await exportAnnotatedPdf(currentPaperId, `${paper?.title || "document"}-annotated.pdf`, effectiveAttachmentId);
    } catch (_err) {
      // Handled in useExportAnnotatedPdf hook toast
    }
  }, [paper, activeTabId, effectiveAttachmentId, exportAnnotatedPdf]);

  const inFlightDeletedIdsRef = useRef<Set<string>>(new Set());
  const handleDeleteAnnotationProp = useCallback(
    (ann: { id: string; version?: number }) => {
      if (!deleteAnnotation) return;
      if (inFlightDeletedIdsRef.current.has(ann.id)) return;
      inFlightDeletedIdsRef.current.add(ann.id);
      void Promise.resolve(deleteAnnotation(ann.id, ann.version))
        .catch(() => undefined)
        .finally(() => {
          inFlightDeletedIdsRef.current.delete(ann.id);
        });
    },
    [deleteAnnotation],
  );

  const handleUpdateAnnotationProp = useCallback(
    (
      id: string, version: number | undefined,
      dto: {
        type?: import("@/features/library/subsystems/reader/types/reader.types").AnnotationType;
        color?: string; comment?: string; quoteText?: string; pageLabel?: string | null;
        tags?: string[]; rects?: AnnotationRect[];
      },
    ) => (updateAnnotation ? updateAnnotation(id, version, dto) : Promise.resolve()),
    [updateAnnotation],
  );

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== "undefined" && window.matchMedia?.(MEDIA_QUERY_TABLET).matches) {
        setIsGlobalInspectorOpen(false);
      }
      return next;
    });
  }, [setIsSidebarOpen, setIsGlobalInspectorOpen]);
  const handleToggleToolLocked = useCallback(() => setIsToolLocked((v) => !v), []);
  const handleZoomIn = useCallback(() => { setFitMode("custom"); setTabZoom((z) => Math.min(5.0, +(z + 0.15).toFixed(2)), "custom"); }, [setFitMode, setTabZoom]);
  const handleZoomOut = useCallback(() => { setFitMode("custom"); setTabZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)), "custom"); }, [setFitMode, setTabZoom]);
  const handleSetCustomZoom = useCallback((nextZoom: number) => { setFitMode("custom"); setTabZoom(Math.min(5.0, Math.max(0.25, nextZoom)), "custom"); }, [setFitMode, setTabZoom]);
  const handleFitWidth = useCallback(() => { setFitMode("fit-width"); setTabZoom(1.0, "fit-width"); }, [setFitMode, setTabZoom]);
  const handleToggleSearch = useCallback(() => setIsSearchOpen((v) => !v), []);
  const handleCloseSearch = useCallback(() => setIsSearchOpen(false), []);
  const handleCloseSidebar = useCallback(() => setIsSidebarOpen(false), [setIsSidebarOpen]);
  const handleClearPendingText = useCallback(() => setPendingNoteText(""), [setPendingNoteText]);
  const handleSelectItem = useCallback((id: string) => openInNewTab(getPaperUrl(id)), [getPaperUrl]);

  const handleScrollPositionChange = useCallback(
    (top: number) => {
      if (effectiveTabId && effectiveTabId !== "library") {
        const existingWarm = warmViewerPool.peek(effectiveTabId);
        if (existingWarm) {
          existingWarm.scrollTop = top;
        }
        updateTabState(effectiveTabId, { scrollTop: top });
      }
    },
    [effectiveTabId, updateTabState],
  );

  const baseViewerProps = useMemo(
    () => ({
      blobUrl: pdfBlobUrl, isLoading: pdfLoading, error: pdfError,
      onRetry: actions.handleRetryPdf,
      attachmentId: effectiveAttachmentId || undefined, spaceId,
      onAskAi: handleAskAiWithSelection,
      onAddToNote: canEdit ? handleAddToNoteAndExitReadingMode : undefined,
      onAnnotate: canAnnotate ? handleAnnotateWithLock : undefined, annotations,
      onDeleteAnnotation: canAnnotate ? handleDeleteAnnotationProp : undefined,
      onUpdateAnnotation: canAnnotate ? handleUpdateAnnotationProp : undefined,
      fulltext, paper: paper || undefined, zoom, onZoomChange: handleSetCustomZoom,
      onSelectFitMode: setFitMode, rotation, themeMode, interactionMode, activeColor,
      activeTool,
      onSelectColor: canAnnotate ? setActiveColor : undefined,
      onSelectTool: canAnnotate ? setActiveTool : undefined,
      viewMode, fitMode,
    }),
    [
      pdfBlobUrl, pdfLoading, pdfError, actions.handleRetryPdf, effectiveAttachmentId, spaceId,
      handleAskAiWithSelection, handleAddToNoteAndExitReadingMode, canEdit, canAnnotate,
      handleAnnotateWithLock, annotations, handleDeleteAnnotationProp, handleUpdateAnnotationProp,
      fulltext, paper, zoom, handleSetCustomZoom, setFitMode, rotation, themeMode, interactionMode,
      activeColor, activeTool, setActiveColor, setActiveTool,
      viewMode, fitMode,
    ],
  );

  const initialTabScrollTop = useMemo(
    () => (effectiveTabId ? warmViewerPool.peek(effectiveTabId)?.scrollTop : undefined),
    [effectiveTabId],
  );

  const sharedViewerProps = useMemo(
    () => ({
      ...baseViewerProps,
      onNavigateWithHistory: handleNavigateToPageWithHistory,
      initialScrollTop: initialTabScrollTop,
      onScrollPositionChange: handleScrollPositionChange,
    }),
    [baseViewerProps, handleNavigateToPageWithHistory, initialTabScrollTop, handleScrollPositionChange],
  );

  const handleSecondaryNavigateToPage = useCallback((pageNumber: number) => {
    setSecondaryPage(pageNumber);
    setSecondaryScrollRequest({ pageNumber, timestamp: Date.now() });
  }, [setSecondaryPage]);

  const retractionRec = asRecord(paper?.retractionDetails);
  const retractionDetails = retractionRec
    ? {
        reason: getStringField(retractionRec, "reason"),
        noticeUrl: getStringField(retractionRec, "noticeUrl"),
      }
    : undefined;
  const epubOrSnapshotInfo = useMemo(
    () => resolveEpubOrSnapshot(paper, paperUrl, searchParams.get("attachmentId"), state.selectedAttachment),
    [paper, paperUrl, searchParams, state.selectedAttachment],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {!isReadingMode && (
        <Topbar
          paper={paper} tabs={tabs} activeTabId={paper?.id || activeTabId}
          spaceTitle={activeSpaceName} onSelectTab={handleSelectTab}
          onCloseTab={handleCloseTab} onCloseOtherTabs={handleCloseOtherTabs}
          onMoveTabToNewWindow={handleMoveTabToNewWindow} onReorderTabs={reorderTabs}
          onPrefetchTab={handlePrefetchTab} onBack={goBack}
          onExportAnnotatedPdf={handleExportAnnotatedPdf} onOpenBibtex={() => setBibtexOpen(true)}
        />
      )}
      {(paperUrl || epubOrSnapshotInfo) && (
        <ReaderToolbar
          isSidebarOpen={isSidebarOpen} onToggleSidebar={handleToggleSidebar}
          visiblePage={visiblePage} numPages={numPages}
          onNavigateToPage={handleNavigateToPageWithHistory}
          canNavigateBack={pageHistory.length > 0} onNavigateBack={handleNavigateBack}
          canNavigateForward={forwardHistory.length > 0} onNavigateForward={handleNavigateForward}
          splitMode={splitMode} onSelectSplitMode={handleSelectSplitMode}
          interactionMode={interactionMode} onSelectInteractionMode={setInteractionMode}
          activeTool={activeTool} onSelectTool={canAnnotate ? setActiveTool : undefined}
          activeColor={activeColor} onSelectColor={canAnnotate ? setActiveColor : undefined}
          isToolLocked={isToolLocked} onToggleToolLocked={canAnnotate ? handleToggleToolLocked : undefined}
          canAnnotate={canAnnotate}
          zoom={zoom} onZoomIn={handleZoomIn} onZoomOut={handleZoomOut}
          onSetZoom={handleSetCustomZoom} onFitWidth={handleFitWidth}
          rotation={rotation} onRotate={handleRotate} onRotateCcw={handleRotateCcw}
          themeMode={themeMode} onToggleThemeMode={handleToggleThemeMode} onSelectThemeMode={setThemeMode}
          viewMode={viewMode} onSelectViewMode={setViewMode}
          fitMode={fitMode} onSelectFitMode={setFitMode}
          onToggleSearch={handleToggleSearch} isInspectorOpen={isGlobalInspectorOpen}
          onToggleInspector={handleToggleInspector}
          isReadingMode={isReadingMode} onToggleReadingMode={handleToggleReadingMode}
        />
      )}
      <ReaderRetractionBanner paper={paper} retractionDetails={retractionDetails} />
      <div className="relative flex flex-1 min-w-0 min-h-0 w-full overflow-hidden bg-background">
        {!isReadingMode && (
          <Sidebar
            isOpen={isSidebarOpen} onClose={handleCloseSidebar} onToggleOpen={handleToggleSidebar}
            currentPage={visiblePage} totalPages={numPages} onJumpToPage={handleNavigateToPageWithHistory}
            fulltext={fulltext} paper={paper} spaceId={spaceId} attachmentId={effectiveAttachmentId}
            pdfBlobUrl={pdfBlobUrl} pdfDocument={sharedPdfDocument}
            selectedIds={selectedAnnotationIds} onSelectIds={setSelectedAnnotationIds}
            onToggleSelect={handleToggleSelectAnnotation} onBatchChangeColor={canAnnotate ? handleBatchChangeColor : undefined}
            onBatchDelete={canAnnotate ? handleBatchDelete : undefined} onBatchAddToNote={canEdit ? handleBatchAddToNote : undefined}
            annotations={annotations} annotationsCount={annotations.length}
            isLoadingAnnotations={isLoadingAnnotations} isAnnotationsError={isAnnotationsError}
            onRefetchAnnotations={refetchAnnotations} isUpdatingAnnotation={isUpdatingAnnotation}
            isExtractingNotes={isExtractingNotes} isImportingAnnotations={isImportingAnnotations}
            onImportExternalAnnotations={canEdit ? importExternal : undefined} pdfOutline={pdfOutline}
            onAddToNote={canEdit ? handleAddToNoteAndExitReadingMode : undefined} onAskAi={handleAskAiWithSelection}
            onUpdateAnnotation={canAnnotate ? handleUpdateAnnotationProp : undefined} onDeleteAnnotation={canAnnotate ? deleteAnnotation : undefined}
            onExtractNotes={canEdit ? extractNotes : undefined}
            onRotatePageRight={handleRotate} onRotatePageLeft={handleRotateCcw}
          />
        )}
        <ReaderMainCanvas
          isLoadingPapers={isLoadingPapers} paper={paper} paperUrl={paperUrl}
          epubOrSnapshotInfo={epubOrSnapshotInfo} spaceId={spaceId} themeMode={themeMode}
          zoom={zoom} activeColor={activeColor} onSelectColor={setActiveColor}
          annotations={annotations} onOutlineLoad={setPdfOutline} targetPage={targetPage}
          onVisiblePageChange={actions.setVisiblePage} onTotalPagesChange={actions.setNumPages}
          onAddToNote={canEdit ? handleAddToNoteAndExitReadingMode : undefined} onAskAi={handleAskAiWithSelection}
          onAnnotate={canAnnotate ? handleAnnotateWithLock : undefined} onUpdateAnnotation={canAnnotate ? handleUpdateAnnotationProp : undefined}
          onDeleteAnnotation={canAnnotate ? handleDeleteAnnotationProp : undefined} onEpubPageChange={handleEpubPageChange}
          isSearchOpen={isSearchOpen} onCloseSearch={handleCloseSearch} initialSearchQuery={initialSearchQuery}
          splitMode={splitMode} sharedViewerProps={sharedViewerProps} baseViewerProps={baseViewerProps}
          sharedPdfDocument={sharedPdfDocument} onDocumentLoad={setSharedPdfDocument}
          onOpenInSplitView={handleOpenInSplitView} secondaryPage={secondaryPage}
          onSecondaryVisiblePageChange={setSecondaryPage} secondaryScrollRequest={secondaryScrollRequest}
          onSecondaryNavigateToPage={handleSecondaryNavigateToPage}
          standbyViewers={standbyViewers} effectiveTabId={effectiveTabId} tabs={tabs}
        />

        {/* 5. UNIFIED INSPECTOR PANEL */}
        {!isReadingMode && (
          <ReaderInspector
            item={paper} spaceId={spaceId} canEdit={canEdit}
            defaultOpen={isGlobalInspectorOpen} hideHeader={true} hideRailToggle={true}
            onClose={handleCloseInspector} onSelectItem={handleSelectItem}
            onNavigateToAnnotation={handleNavigateToPageWithHistory}
            pendingNoteText={pendingNoteText} onClearPendingText={handleClearPendingText}
          />
        )}

        {/* 6. AI COMPANION SIDEBAR (Inside Workspace Viewport — same level as Sidebar & Inspector) */}
        <ErrorBoundary fallback={null} featureName="AI Companion">
          <Suspense fallback={null}>
            <AiCompanionSidebar />
          </Suspense>
        </ErrorBoundary>
      </div>

      {/* BibTeX / RIS Export Modal */}
      {paper && bibtexOpen && (
        <BibtexModal paper={paper} open={bibtexOpen} onOpenChange={setBibtexOpen} />
      )}
    </div>
  );
}

export default ReaderPage;
