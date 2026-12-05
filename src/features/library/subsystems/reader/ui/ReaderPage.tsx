"use client";

import { buildReaderPaperUrl, resolveEpubOrSnapshot } from "@/features/library/subsystems/reader/core/reader.view-model";

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "@/shared/components/ui/error-boundary";
import { useRouter, useSearchParams } from "next/navigation";
import { openInNewTab } from "@/features/library/core/coordinator/citation.coordinator";
import { cn } from "@/shared/lib/utils";
import { PlaneEmptyState } from "@/shared/components/ui/PlaneEmptyState";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  useReader, useExportAnnotatedPdf, evictWarmObjectUrl, prefetchReaderDocumentBlob,
  markReaderMounted, markReaderUnmounted,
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
import { warmViewerPool, type WarmViewerPoolItem } from "@/features/library/subsystems/reader/core/reader.view-model";
import Topbar, { ReaderRetractionBanner } from "@/features/library/subsystems/reader/ui/ReaderTopbar";
import ReaderToolbar from "@/features/library/subsystems/reader/ui/ReaderToolbar";
import type { AnnotationRect, ReaderNavigationTarget, PdfOutlineItem } from "@/features/library/subsystems/reader/types/reader.types";
import {
  useReaderTabHistory, useReaderTabPresentation, useReaderKeyboardShortcuts,
} from "@/features/library/subsystems/reader/core/use-reader-tabs";
import { isInputOrModalFocused } from "@/features/library/core/coordinator/shortcuts.coordinator";
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from "@/shared/hooks/use-media-query";

const Sidebar = dynamic(() => import("@/features/library/subsystems/reader/ui/ReaderSidebar"), { ssr: false });
const BibtexModal = dynamic(() => import("@/features/library/ui/modals/BibtexModal").then((m) => m.PaperBibtexDialog), { ssr: false });

const Viewer = dynamic<import("@/features/library/subsystems/reader/ui/viewer/PdfViewer").ViewerProps>(
  () => import("@/features/library/subsystems/reader/ui/viewer/PdfViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center overflow-auto p-4 bg-muted">
        <div className="flex flex-col gap-3 p-8 bg-canvas border border-border rounded-md select-none w-[calc(100vw-1.5rem)] sm:w-[600px] h-[848px] max-h-[85dvh]">
          <Skeleton className="h-4 w-3/4 rounded-sm mb-4" />
          <Skeleton className="h-2.5 w-1/2 rounded-sm mb-6" />
          <div className="space-y-2 flex-1">
            {[100, 100, 92, 100, 80].map((w, i) => (
              <Skeleton key={i} className="h-2 rounded-sm" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
    ),
  },
);

const EpubAndSnapshotViewer = dynamic<import("@/features/library/subsystems/reader/ui/viewer/EpubAndSnapshotViewer").EpubAndSnapshotViewerProps>(
  () => import("@/features/library/subsystems/reader/ui/viewer/EpubAndSnapshotViewer"),
  { ssr: false },
);

interface ReaderPageProps { paperId?: string | null; onBack?: () => void; }

export function ReaderPage({ paperId, onBack }: ReaderPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSearchQuery = searchParams.get("q") || searchParams.get("search") || undefined;
  const { name: activeSpaceName } = useActiveLibrarySpace();
  const { canEditItem: canEdit } = useLibraryPermissions();
  const { state, actions } = useReader(paperId, onBack);
  const {
    spaceId, isProject, rawProjectId, isLoadingPapers, paper, paperUrl, pdfBlobUrl,
    pdfLoading, pdfError, pendingNoteText, bibtexOpen, fulltext, targetPage,
    isSidebarOpen, visiblePage, numPages, zoom, selectedAnnotationIds,
    annotations = [], isLoadingAnnotations, isAnnotationsError, isUpdatingAnnotation,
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
  navigateToAnnotationRef.current = handleNavigateToAnnotation;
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

  // Tri-State Tab Memory Pool (Zotero 5-tab baseline, dynamically scaled 3..8 by device RAM)
  const [standbyViewers, setStandbyViewers] = useState<WarmViewerPoolItem[]>(() => warmViewerPool.getValuesMruOrder());

  useEffect(() => {
    markReaderMounted();
    return () => {
      markReaderUnmounted();
    };
  }, []);

  useEffect(() => {
    if (!effectiveTabId || effectiveTabId === "library") return;
    const existingWarm = warmViewerPool.peek(effectiveTabId);
    const resolvedBlobUrl =
      pdfBlobUrl ?? (existingWarm && (!paperUrl || !existingWarm.fileUrl || existingWarm.fileUrl === paperUrl) ? existingWarm.blobUrl : null);
    warmViewerPool.put(
      effectiveTabId,
      {
        paperId: effectiveTabId, title: paper?.title || activeTab?.title || existingWarm?.title || "Document",
        blobUrl: resolvedBlobUrl, fileUrl: paperUrl ?? existingWarm?.fileUrl, spaceId,
        attachmentId: effectiveAttachmentId || existingWarm?.attachmentId || undefined,
        scrollTop: existingWarm?.scrollTop ?? activeTab?.scrollTop,
      },
      new Set(["library", effectiveTabId]),
    );
    setStandbyViewers(warmViewerPool.getValuesMruOrder());
  }, [effectiveTabId, paper?.title, activeTab?.title, pdfBlobUrl, paperUrl, spaceId, effectiveAttachmentId]);

  // Persist resolved canonical PDF URL and scope projectId in ReaderTab so hover-prefetch & cross-scope tab switches stay accurate
  useEffect(() => {
    if (!effectiveTabId || effectiveTabId === "library") return;
    const targetProjectId = isProject ? rawProjectId : null;
    const patch: { fileUrl?: string; projectId?: string | null } = {};
    if (paperUrl && activeTab?.fileUrl !== paperUrl) patch.fileUrl = paperUrl;
    if (activeTab && activeTab.projectId !== targetProjectId) patch.projectId = targetProjectId;
    if (Object.keys(patch).length > 0) updateTabState(effectiveTabId, patch);
  }, [effectiveTabId, paperUrl, activeTab, isProject, rawProjectId, updateTabState]);

  // Reader inspector toggle backed directly by global library UI store
  const isGlobalInspectorOpen = useLibraryUIStore((s) => s.isInspectorOpen);
  const setIsGlobalInspectorOpen = useLibraryUIStore((s) => s.setIsInspectorOpen);
  const handleToggleInspector = useCallback(() => {
    const next = !isGlobalInspectorOpen;
    if (
      next &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches
    ) {
      setIsSidebarOpen(false);
    }
    setIsGlobalInspectorOpen(next);
  }, [isGlobalInspectorOpen, setIsGlobalInspectorOpen, setIsSidebarOpen]);
  const handleCloseInspector = useCallback(() => setIsGlobalInspectorOpen(false), [setIsGlobalInspectorOpen]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const closeDrawers = () => {
      setIsSidebarOpen(false);
      setIsGlobalInspectorOpen(false);
    };
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      closeDrawers();
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        closeDrawers();
      }
    });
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

  // Register opened paper into tab store
  useEffect(() => {
    if (paper?.id) {
      openReader(
        paper.id,
        paper.title || "Untitled Document",
        isProject ? rawProjectId : null,
      );
    }
  }, [paper?.id, paper?.title, isProject, rawProjectId, openReader]);

  const getPaperUrl = useCallback(
    (id: string, explicitProjectId?: string | null) => {
      const targetTab = tabs.find((t) => t.id === id);
      const resolvedProjId =
        explicitProjectId !== undefined
          ? explicitProjectId
          : targetTab?.projectId !== undefined
            ? targetTab.projectId
            : isProject
              ? rawProjectId
              : undefined;
      return buildReaderPaperUrl(id, { projectId: resolvedProjId || undefined });
    },
    [tabs, isProject, rawProjectId],
  );

  const handleSelectTab = useCallback(
    (id: string) => {
      if (id === "library") goBack();
      else { setActiveTab(id); router.push(getPaperUrl(id)); }
    },
    [goBack, setActiveTab, router, getPaperUrl],
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      const closingTab = tabs.find((t) => t.id === id);
      const closingWarm = warmViewerPool.peek(id);
      const closingUrl = closingTab?.fileUrl || closingWarm?.fileUrl || (paper?.id === id ? paperUrl : undefined);
      evictWarmObjectUrl(closingUrl, closingWarm?.spaceId ?? spaceId);
      warmViewerPool.delete(id);
      setStandbyViewers(warmViewerPool.getValuesMruOrder());

      const closedIdx = tabs.findIndex((t) => t.id === id);
      const wasActive = activeTabId === id || (paper && paper.id === id);
      closeTab(id);
      if (wasActive) {
        const remaining = tabs.filter((t) => t.id !== id);
        const next = remaining[Math.min(Math.max(0, closedIdx), remaining.length - 1)] || { id: "library" };
        if (next.id === "library") goBack();
        else router.push(getPaperUrl(next.id, (next as { projectId?: string | null }).projectId));
      }
    },
    [tabs, activeTabId, paper, paperUrl, spaceId, closeTab, goBack, router, getPaperUrl],
  );

  const handleCloseOtherTabs = useCallback(
    (keepId: string) => {
      const tabsToClose = tabs.filter((t) =>
        keepId === "library"
          ? t.id !== "library" && t.type !== "library"
          : t.id !== keepId && t.id !== "library" && t.type !== "library",
      );
      for (const t of tabsToClose) {
        const warm = warmViewerPool.peek(t.id);
        const url = t.fileUrl || warm?.fileUrl;
        evictWarmObjectUrl(url, warm?.spaceId ?? spaceId);
        warmViewerPool.delete(t.id);
      }
      setStandbyViewers(warmViewerPool.getValuesMruOrder());

      closeOtherTabs(keepId);
      if (keepId === "library") {
        goBack();
      } else {
        const targetTab = tabs.find((t) => t.id === keepId);
        if (targetTab && activeTabId !== keepId) {
          router.push(getPaperUrl(keepId, targetTab.projectId));
        }
      }
    },
    [tabs, spaceId, closeOtherTabs, goBack, activeTabId, router, getPaperUrl],
  );

  const handleMoveTabToNewWindow = useCallback(
    (id: string) => {
      const targetTab = tabs.find((t) => t.id === id);
      const url = getPaperUrl(id, targetTab?.projectId);
      openInNewTab(url);
      handleCloseTab(id);
    },
    [tabs, getPaperUrl, handleCloseTab],
  );

  const handlePrefetchTab = useCallback(
    (id: string) => {
      if (!id || id === "library") return;
      const targetTab = tabs.find((t) => t.id === id);
      const warmItem = warmViewerPool.peek(id);
      const resolvedUrl = targetTab?.fileUrl || warmItem?.fileUrl;
      if (!resolvedUrl) return;
      const targetScope =
        targetTab?.projectId ||
        warmItem?.spaceId ||
        (isProject && rawProjectId ? rawProjectId : undefined);
      void prefetchReaderDocumentBlob(resolvedUrl, { spaceId: targetScope });
    },
    [isProject, rawProjectId, tabs],
  );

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

  useEffect(() => {
    if (effectiveTabId && effectiveTabId !== "library" && effectiveAttachmentId) {
      updateTabState(effectiveTabId, { attachmentId: effectiveAttachmentId });
    }
  }, [effectiveTabId, effectiveAttachmentId, updateTabState]);

  const [secondaryScrollRequest, setSecondaryScrollRequest] = useState<ReaderNavigationTarget | null>(null);
  const [isReadingMode, setIsReadingMode] = useState<boolean>(false);
  const [isToolLocked, setIsToolLocked] = useState<boolean>(false);
  const [pdfOutline, setPdfOutline] = useState<PdfOutlineItem[]>([]);
  const [sharedPdfDocument, setSharedPdfDocument] = useState<unknown>(null);

  const activeTabDefaultsRef = useRef(activeTab);
  activeTabDefaultsRef.current = activeTab;

  useEffect(() => {
    const initialTab = activeTabDefaultsRef.current;
    setPdfOutline([]);
    setSharedPdfDocument(null);
    setFallbackViewMode(initialTab?.viewMode ?? "continuous");
    setFallbackInteractionMode(initialTab?.interactionMode ?? "select");
    setFallbackSplitMode(initialTab?.splitMode ?? "none");
    setFallbackSecondaryPage(initialTab?.secondaryPage ?? 1);
  }, [paper?.id, effectiveAttachmentId]);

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

  const handleSelectNextTab = useCallback(() => {
    if (tabs.length <= 1) return;
    const currentIndex = tabs.findIndex((t) => t.id === effectiveTabId);
    handleSelectTab(tabs[(currentIndex + 1) % tabs.length].id);
  }, [tabs, effectiveTabId, handleSelectTab]);

  const handleSelectPrevTab = useCallback(() => {
    if (tabs.length <= 1) return;
    const currentIndex = tabs.findIndex((t) => t.id === effectiveTabId);
    handleSelectTab(tabs[(currentIndex - 1 + tabs.length) % tabs.length].id);
  }, [tabs, effectiveTabId, handleSelectTab]);

  const handleSelectTabByIndex = useCallback(
    (index: number) => { if (index >= 0 && index < tabs.length) handleSelectTab(tabs[index].id); },
    [tabs, handleSelectTab],
  );

  const handleCloseCurrentActiveTab = useCallback(() => {
    if (effectiveTabId && effectiveTabId !== "library") handleCloseTab(effectiveTabId);
  }, [effectiveTabId, handleCloseTab]);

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

  // Zotero 7 behavior: If tool is not locked and is not 'select', revert back to 'select' after creating annotation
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
    } catch {
      // Handled in useExportAnnotatedPdf hook toast
    }
  }, [paper, activeTabId, effectiveAttachmentId, exportAnnotatedPdf]);

  const handleDeleteAnnotationProp = useCallback(
    (ann: { id: string; version?: number }) => { if (deleteAnnotation) deleteAnnotation(ann.id, ann.version); },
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
      if (
        next &&
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia(MEDIA_QUERY_TABLET).matches
      ) {
        setIsGlobalInspectorOpen(false);
      }
      return next;
    });
  }, [setIsSidebarOpen, setIsGlobalInspectorOpen]);
  const handleToggleToolLocked = useCallback(() => setIsToolLocked((v) => !v), []);
  const handleZoomIn = useCallback(() => {
    setFitMode("custom");
    setTabZoom((z) => Math.min(5.0, +(z + 0.15).toFixed(2)), "custom");
  }, [setFitMode, setTabZoom]);
  const handleZoomOut = useCallback(() => {
    setFitMode("custom");
    setTabZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)), "custom");
  }, [setFitMode, setTabZoom]);
  const handleSetCustomZoom = useCallback(
    (nextZoom: number) => {
      setFitMode("custom");
      setTabZoom(Math.min(5.0, Math.max(0.25, nextZoom)), "custom");
    },
    [setFitMode, setTabZoom],
  );
  const handleFitWidth = useCallback(() => {
    setFitMode("fit-width");
    setTabZoom(1.0, "fit-width");
  }, [setFitMode, setTabZoom]);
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
      }
    },
    [effectiveTabId],
  );

  const baseViewerProps = useMemo(
    () => ({
      blobUrl: pdfBlobUrl, isLoading: pdfLoading, error: pdfError,
      onRetry: actions.handleRetryPdf,
      attachmentId: effectiveAttachmentId || undefined, spaceId,
      onAskAi: handleAskAiWithSelection,
      onAddToNote: handleAddToNoteAndExitReadingMode,
      onAnnotate: handleAnnotateWithLock, annotations,
      onDeleteAnnotation: handleDeleteAnnotationProp, onUpdateAnnotation: handleUpdateAnnotationProp,
      fulltext, paper: paper || undefined, zoom, onZoomChange: handleSetCustomZoom,
      onSelectFitMode: setFitMode, rotation, themeMode, interactionMode, activeColor,
      activeTool, onSelectColor: setActiveColor, onSelectTool: setActiveTool,
      viewMode, fitMode,
    }),
    [
      pdfBlobUrl, pdfLoading, pdfError, actions.handleRetryPdf, effectiveAttachmentId, spaceId,
      handleAskAiWithSelection, handleAddToNoteAndExitReadingMode,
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
    [
      baseViewerProps,
      handleNavigateToPageWithHistory,
      initialTabScrollTop,
      handleScrollPositionChange,
    ],
  );

  const handleSecondaryNavigateToPage = useCallback(
    (pageNumber: number) => {
      setSecondaryPage(pageNumber);
      setSecondaryScrollRequest({ pageNumber, timestamp: Date.now() });
    },
    [setSecondaryPage],
  );

  const retractionDetails = paper?.retractionDetails as { reason?: string; noticeUrl?: string } | undefined;

  const epubOrSnapshotInfo = useMemo(
    () => resolveEpubOrSnapshot(paper, paperUrl, searchParams.get("attachmentId"), state.selectedAttachment),
    [paper, paperUrl, searchParams, state.selectedAttachment],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {/* 1. MULTI-PAPER TAB BAR (Row 1 - Full Width Across Screen) */}
      {!isReadingMode && (
        <Topbar
          paper={paper} tabs={tabs} activeTabId={paper?.id || activeTabId}
          scopeTitle={activeSpaceName} onSelectTab={handleSelectTab}
          onCloseTab={handleCloseTab} onCloseOtherTabs={handleCloseOtherTabs}
          onMoveTabToNewWindow={handleMoveTabToNewWindow} onReorderTabs={reorderTabs}
          onPrefetchTab={handlePrefetchTab} onBack={goBack}
          onExportAnnotatedPdf={handleExportAnnotatedPdf}
        />
      )}

      {/* 2. DEDICATED READER TOOLBAR (Row 2 - Full Width Across Screen) */}
      {(paperUrl || epubOrSnapshotInfo) && (
        <ReaderToolbar
          isSidebarOpen={isSidebarOpen} onToggleSidebar={handleToggleSidebar}
          visiblePage={visiblePage} numPages={numPages}
          onNavigateToPage={handleNavigateToPageWithHistory}
          canNavigateBack={pageHistory.length > 0} onNavigateBack={handleNavigateBack}
          canNavigateForward={forwardHistory.length > 0} onNavigateForward={handleNavigateForward}
          splitMode={splitMode} onSelectSplitMode={handleSelectSplitMode}
          interactionMode={interactionMode} onSelectInteractionMode={setInteractionMode}
          activeTool={activeTool} onSelectTool={setActiveTool}
          activeColor={activeColor} onSelectColor={setActiveColor}
          isToolLocked={isToolLocked} onToggleToolLocked={handleToggleToolLocked}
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

      {/* WORKSPACE VIEWPORT (Below both Topbar & ReaderToolbar: Sidebar | Canvas | Inspector | AI Companion) */}
      <div className="relative flex flex-1 min-w-0 min-h-0 w-full overflow-hidden bg-background">
        {/* 3. SIDEBAR (Activity Rail + Collapsible Resizable Panel) */}
        {!isReadingMode && (
          <Sidebar
            isOpen={isSidebarOpen} onClose={handleCloseSidebar} onToggleOpen={handleToggleSidebar}
            currentPage={visiblePage} totalPages={numPages} onJumpToPage={handleNavigateToPageWithHistory}
            fulltext={fulltext} paper={paper} spaceId={spaceId} attachmentId={effectiveAttachmentId}
            pdfBlobUrl={pdfBlobUrl} pdfDocument={sharedPdfDocument}
            selectedIds={selectedAnnotationIds} onSelectIds={setSelectedAnnotationIds}
            onToggleSelect={handleToggleSelectAnnotation} onBatchChangeColor={handleBatchChangeColor}
            onBatchDelete={handleBatchDelete} onBatchAddToNote={handleBatchAddToNote}
            annotations={annotations} annotationsCount={annotations.length}
            isLoadingAnnotations={isLoadingAnnotations} isAnnotationsError={isAnnotationsError}
            onRefetchAnnotations={refetchAnnotations} isUpdatingAnnotation={isUpdatingAnnotation}
            isExtractingNotes={isExtractingNotes} isImportingAnnotations={isImportingAnnotations}
            onImportExternalAnnotations={importExternal} pdfOutline={pdfOutline}
            onAddToNote={handleAddToNoteAndExitReadingMode} onAskAi={handleAskAiWithSelection}
            onUpdateAnnotation={handleUpdateAnnotationProp} onDeleteAnnotation={deleteAnnotation}
            onExtractNotes={extractNotes}
            onRotatePageRight={handleRotate} onRotatePageLeft={handleRotateCcw}
          />
        )}

        {/* 4. MAIN DOCUMENT CANVAS (PDF / EPUB / WEB SNAPSHOT) */}
        <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden relative">
          {isLoadingPapers ? (
            <div className="flex-1 flex items-center justify-center overflow-hidden p-4 bg-muted">
              <div className="flex flex-col gap-3 p-8 bg-canvas border border-border rounded-md select-none w-[calc(100vw-1.5rem)] sm:w-[600px] h-[848px] max-h-[85dvh]">
                <Skeleton className="h-5 w-3/4 rounded-sm mb-3" />
                <Skeleton className="h-3 w-1/2 rounded-sm mb-6" />
                <div className="space-y-2.5 flex-1">
                  {[100, 100, 92, 100, 80, 96, 88, 70].map((w, i) => (
                    <Skeleton key={i} className="h-2.5 rounded-sm" style={{ width: `${w}%` }} />
                  ))}
                </div>
              </div>
            </div>
          ) : !paper ? (
            <PlaneEmptyState variant="document" title="Document not found" description="The document could not be found or you do not have permission." />
          ) : epubOrSnapshotInfo ? (
            <EpubAndSnapshotViewer
              url={epubOrSnapshotInfo.url} mode={epubOrSnapshotInfo.mode} spaceId={spaceId}
              title={paper.title} sourceUrl={paper.url ?? undefined} themeMode={themeMode}
              zoom={zoom} activeColor={activeColor} onSelectColor={setActiveColor}
              annotations={annotations} onOutlineLoad={setPdfOutline} targetPage={targetPage}
              onVisiblePageChange={actions.setVisiblePage} onAddToNote={handleAddToNoteAndExitReadingMode}
              onAskAi={handleAskAiWithSelection} onAnnotate={handleAnnotateWithLock}
              onUpdateAnnotation={handleUpdateAnnotationProp} onDeleteAnnotation={handleDeleteAnnotationProp}
              onPageChange={handleEpubPageChange} isSearchOpen={isSearchOpen}
              onCloseSearch={handleCloseSearch} initialSearchQuery={initialSearchQuery}
            />
          ) : paperUrl ? (
            splitMode === "none" ? (
              <Viewer
                {...sharedViewerProps} targetPage={targetPage}
                onVisiblePageChange={actions.setVisiblePage} onTotalPagesChange={actions.setNumPages}
                onOutlineLoad={setPdfOutline} onDocumentLoad={setSharedPdfDocument}
                onOpenInSplitView={handleOpenInSplitView} isSearchOpen={isSearchOpen}
                onCloseSearch={handleCloseSearch} initialSearchQuery={initialSearchQuery}
              />
            ) : (
              <div className={cn("flex-1 flex min-w-0 min-h-0 overflow-hidden", splitMode === "vertical" ? "flex-row divide-x divide-border" : "flex-col divide-y divide-border")}>
                <div className="flex-1 min-w-0 min-h-0 overflow-hidden relative">
                  <Viewer
                    {...sharedViewerProps} targetPage={targetPage}
                    onVisiblePageChange={actions.setVisiblePage} onTotalPagesChange={actions.setNumPages}
                    onOutlineLoad={setPdfOutline} onDocumentLoad={setSharedPdfDocument}
                    onOpenInSplitView={handleOpenInSplitView}
                    isSearchOpen={isSearchOpen} onCloseSearch={handleCloseSearch}
                    initialSearchQuery={initialSearchQuery}
                  />
                </div>
                <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden relative" data-secondary-page={secondaryPage}>
                  <Viewer
                    {...baseViewerProps} sharedPdfDocument={sharedPdfDocument}
                    targetPage={secondaryScrollRequest} onVisiblePageChange={setSecondaryPage}
                    onNavigateWithHistory={handleSecondaryNavigateToPage}
                    onOpenInSplitView={handleOpenInSplitView}
                    isSearchOpen={false}
                  />
                </div>
              </div>
            )
          ) : (
            <PlaneEmptyState
              variant="document"
              title={paper.title || "Paper Reference"}
              description="No local PDF, EPUB, or Web Snapshot attached to this entry. You can review metadata and notes in the inspector panel, or upload a PDF file."
            />
          )}

          {/* WARM STANDBY VIEWERS (State 2: Suspended in DOM with 0 MB VRAM & ~35 DOM nodes per tab) */}
          {standbyViewers
            .filter(
              (item) =>
                item.paperId !== effectiveTabId &&
                Boolean(item.blobUrl) &&
                tabs.some((t) => t.id === item.paperId),
            )
            .map((item) => {
              const standbyTab = tabs.find((t) => t.id === item.paperId);
              return (
                <Viewer
                  key={`standby-${item.paperId}`}
                  isSuspended={true}
                  blobUrl={item.blobUrl ?? null}
                  isLoading={false}
                  error={null}
                  attachmentId={item.attachmentId ?? undefined}
                  spaceId={item.spaceId}
                  zoom={standbyTab?.zoom ?? 1}
                  rotation={standbyTab?.rotation ?? 0}
                  themeMode={standbyTab?.theme ?? "normal"}
                  viewMode={standbyTab?.viewMode ?? "continuous"}
                  fitMode={standbyTab?.fitMode ?? "fit-width"}
                  initialScrollTop={standbyTab?.scrollTop ?? item.scrollTop}
                />
              );
            })}
        </main>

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
