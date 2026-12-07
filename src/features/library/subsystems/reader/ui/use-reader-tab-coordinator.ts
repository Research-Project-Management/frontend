"use client";

import { useEffect, useCallback, useReducer } from "react";
import { openInNewTab } from "@/features/library/core/coordinator/citation.coordinator";
import {
  evictWarmObjectUrl,
  markReaderMounted,
  markReaderUnmounted,
  prefetchReaderDocumentBlob,
} from "@/features/library/subsystems/reader/core/use-reader";
import {
  buildReaderPaperUrl,
  warmViewerPool,
  type WarmViewerPoolItem,
} from "@/features/library/subsystems/reader/core/reader.view-model";
import type { ReaderTab } from "@/features/library/subsystems/reader/core/reader.store";

export interface UseReaderTabCoordinatorOptions {
  effectiveTabId: string | null | undefined;
  activeTabId: string | null;
  activeTab: ReaderTab | undefined;
  tabs: ReaderTab[];
  paperId?: string;
  paperTitle?: string;
  paperUrl?: string | null;
  pdfBlobUrl?: string | null;
  spaceId: string;
  effectiveAttachmentId?: string;
  isProject: boolean;
  rawProjectId?: string;
  openReader: (id: string, title: string, projectId?: string | null) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (keepId: string) => void;
  setActiveTab: (id: string) => void;
  updateTabState: (
    tabId: string,
    updates: Partial<Pick<ReaderTab, "fileUrl" | "projectId" | "attachmentId">>,
  ) => void;
  goBack: () => void;
  pushRoute: (url: string) => void;
}

export function useReaderTabCoordinator({
  effectiveTabId,
  activeTabId,
  activeTab,
  tabs,
  paperId,
  paperTitle,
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
}: UseReaderTabCoordinatorOptions) {
  const [, bumpPoolVersion] = useReducer((x: number) => x + 1, 0);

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
      pdfBlobUrl ??
      (existingWarm &&
      (!paperUrl || !existingWarm.fileUrl || existingWarm.fileUrl === paperUrl)
        ? existingWarm.blobUrl
        : null);
    warmViewerPool.put(
      effectiveTabId,
      {
        paperId: effectiveTabId,
        title: paperTitle || activeTab?.title || existingWarm?.title || "Document",
        blobUrl: resolvedBlobUrl,
        fileUrl: paperUrl ?? existingWarm?.fileUrl,
        spaceId,
        attachmentId: effectiveAttachmentId || existingWarm?.attachmentId || undefined,
        scrollTop: existingWarm?.scrollTop ?? activeTab?.scrollTop,
      },
      new Set(["library", effectiveTabId]),
    );
  }, [
    effectiveTabId,
    paperTitle,
    activeTab?.title,
    activeTab?.scrollTop,
    pdfBlobUrl,
    paperUrl,
    spaceId,
    effectiveAttachmentId,
  ]);

  useEffect(() => {
    if (!effectiveTabId || effectiveTabId === "library") return;
    const targetProjectId = isProject ? rawProjectId : null;
    const patch: { fileUrl?: string; projectId?: string | null } = {};
    if (paperUrl && activeTab?.fileUrl !== paperUrl) patch.fileUrl = paperUrl;
    if (activeTab && activeTab.projectId !== targetProjectId) patch.projectId = targetProjectId;
    if (Object.keys(patch).length > 0) updateTabState(effectiveTabId, patch);
  }, [effectiveTabId, paperUrl, activeTab, isProject, rawProjectId, updateTabState]);

  useEffect(() => {
    if (effectiveTabId && effectiveTabId !== "library" && effectiveAttachmentId) {
      updateTabState(effectiveTabId, { attachmentId: effectiveAttachmentId });
    }
  }, [effectiveTabId, effectiveAttachmentId, updateTabState]);

  useEffect(() => {
    if (paperId) {
      openReader(
        paperId,
        paperTitle || "Untitled Document",
        isProject ? rawProjectId : null,
      );
    }
  }, [paperId, paperTitle, isProject, rawProjectId, openReader]);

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
      else {
        setActiveTab(id);
        pushRoute(getPaperUrl(id));
      }
    },
    [goBack, setActiveTab, pushRoute, getPaperUrl],
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      const closingTab = tabs.find((t) => t.id === id);
      const closingWarm = warmViewerPool.peek(id);
      const closingUrl =
        closingTab?.fileUrl ||
        closingWarm?.fileUrl ||
        (paperId === id ? (paperUrl ?? undefined) : undefined);
      evictWarmObjectUrl(closingUrl, closingWarm?.spaceId ?? spaceId);
      warmViewerPool.delete(id);
      bumpPoolVersion();

      const closedIdx = tabs.findIndex((t) => t.id === id);
      const wasActive = activeTabId === id || paperId === id;
      closeTab(id);
      if (wasActive) {
        const remaining = tabs.filter((t) => t.id !== id);
        const next: { id: string; projectId?: string | null } =
          remaining[Math.min(Math.max(0, closedIdx), remaining.length - 1)] || { id: "library" };
        if (next.id === "library") goBack();
        else pushRoute(getPaperUrl(next.id, next.projectId));
      }
    },
    [tabs, activeTabId, paperId, paperUrl, spaceId, closeTab, goBack, pushRoute, getPaperUrl],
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
      bumpPoolVersion();

      closeOtherTabs(keepId);
      if (keepId === "library") {
        goBack();
      } else {
        const targetTab = tabs.find((t) => t.id === keepId);
        if (targetTab && activeTabId !== keepId) {
          pushRoute(getPaperUrl(keepId, targetTab.projectId));
        }
      }
    },
    [tabs, spaceId, closeOtherTabs, goBack, activeTabId, pushRoute, getPaperUrl],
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
    (index: number) => {
      if (index >= 0 && index < tabs.length) handleSelectTab(tabs[index].id);
    },
    [tabs, handleSelectTab],
  );

  const handleCloseCurrentActiveTab = useCallback(() => {
    if (effectiveTabId && effectiveTabId !== "library") handleCloseTab(effectiveTabId);
  }, [effectiveTabId, handleCloseTab]);

  const standbyViewers: WarmViewerPoolItem[] = warmViewerPool
    .getValuesMruOrder()
    .map((v) =>
      effectiveTabId && v.paperId === effectiveTabId
        ? {
            ...v,
            title: paperTitle || activeTab?.title || v.title,
            blobUrl: pdfBlobUrl ?? v.blobUrl,
            fileUrl: paperUrl ?? v.fileUrl,
            spaceId,
            attachmentId: effectiveAttachmentId || v.attachmentId,
          }
        : v,
    );
  if (
    effectiveTabId &&
    effectiveTabId !== "library" &&
    !standbyViewers.some((v) => v.paperId === effectiveTabId)
  ) {
    standbyViewers.unshift({
      paperId: effectiveTabId,
      title: paperTitle || activeTab?.title || "Document",
      blobUrl: pdfBlobUrl ?? null,
      fileUrl: paperUrl ?? undefined,
      spaceId,
      attachmentId: effectiveAttachmentId || undefined,
      scrollTop: activeTab?.scrollTop,
    });
  }

  return {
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
  };
}
