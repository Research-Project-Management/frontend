'use client';

/**
 * usePageTitleActions.ts
 *
 * Dedicated custom hook encapsulating topbar project actions and notifications:
 * - PDF download
 * - Source & arXiv ZIP export
 * - Word / Markdown / HTML single-document export
 * - Project renaming & duplication
 */

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { usePageActions } from '@/features/editor/core/queries/usePageActions';
import { useExport } from '@/features/editor/core/hooks/useExport';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { buildPageScopeHref } from '@/features/editor/core/coordinator/editor-scope';
import type { Page, PageFile } from '@/features/editor/domain/types/core.types';

export interface UseProjectTitleActionsOptions {
  effectiveProjectId: string;
  displayTitle: string;
  currentPage?: Pick<Page | PageFile, 'id' | 'title'> | null;
  activeFilePage?: Pick<Page | PageFile, 'id' | 'title'> | null;
  getContent: () => string;
  pdfUrl?: string | null;
  fallbackRootId?: string;
}

export function usePageTitleActions({
  effectiveProjectId,
  displayTitle,
  currentPage,
  activeFilePage,
  getContent,
  pdfUrl,
  fallbackRootId,
}: UseProjectTitleActionsOptions) {
  const router = useRouter();
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  const {
    isExporting,
    downloadPdf,
    downloadCopy,
    exportZip,
    exportArxiv,
    exportWord,
    exportMarkdown,
    exportHtml,
  } = useExport();
  const { updateTitle: updateTitleMutation, duplicatePage: duplicatePageMutation } = usePageActions();

  const resolveTargetDocId = useCallback((): string => {
    const store = usePageStore.getState();
    return (
      store.rootDocId ||
      activeFilePage?.id ||
      store.activeDocId ||
      currentPage?.id ||
      fallbackRootId ||
      ''
    );
  }, [activeFilePage?.id, currentPage?.id, fallbackRootId]);

  const handleDownloadPdf = useCallback(() => {
    void downloadPdf(pdfUrl, displayTitle);
  }, [downloadPdf, pdfUrl, displayTitle]);

  const handleDownloadZip = useCallback(() => {
    const pageId = currentPage?.id || fallbackRootId;
    const spaceId = effectiveProjectId || pageId;
    if (!spaceId && !pageId) {
      toast.error('Document is still loading — try again in a moment', { id: 'export-guard' });
      return;
    }
    void exportZip({
      spaceId: spaceId || undefined,
      pageId: pageId || undefined,
      title: displayTitle,
    });
  }, [effectiveProjectId, fallbackRootId, currentPage?.id, displayTitle, exportZip]);

  const handleDownloadArxiv = useCallback(() => {
    const pageId = currentPage?.id || fallbackRootId;
    const spaceId = effectiveProjectId || pageId;
    if (!spaceId && !pageId) {
      toast.error('Document is still loading — try again in a moment', { id: 'export-guard' });
      return;
    }
    void exportArxiv({
      spaceId: spaceId || undefined,
      pageId: pageId || undefined,
      title: displayTitle,
    });
  }, [effectiveProjectId, fallbackRootId, currentPage?.id, displayTitle, exportArxiv]);

  const handleExportWord = useCallback(() => {
    const docId = resolveTargetDocId();
    if (!docId) {
      toast.error('Document not ready for export', { id: 'export-guard' });
      return;
    }
    void exportWord({
      docId,
      spaceId: effectiveProjectId,
      title: displayTitle,
    });
  }, [resolveTargetDocId, effectiveProjectId, displayTitle, exportWord]);

  const handleExportMarkdown = useCallback(() => {
    const docId = resolveTargetDocId();
    if (!docId) {
      toast.error('Document not ready for export', { id: 'export-guard' });
      return;
    }
    void exportMarkdown({
      docId,
      spaceId: effectiveProjectId,
      title: displayTitle,
    });
  }, [resolveTargetDocId, effectiveProjectId, displayTitle, exportMarkdown]);

  const handleExportHtml = useCallback(() => {
    const docId = resolveTargetDocId();
    if (!docId) {
      toast.error('Document not ready for export', { id: 'export-guard' });
      return;
    }
    void exportHtml({
      docId,
      spaceId: effectiveProjectId,
      title: displayTitle,
    });
  }, [resolveTargetDocId, effectiveProjectId, displayTitle, exportHtml]);

  const handleApplyRename = useCallback(
    async (newName: string): Promise<boolean> => {
      const trimmed = newName.trim();
      if (!trimmed) return false;

      const targetPageId = currentPage?.id || fallbackRootId;
      if (!targetPageId) return false;

      setIsSubmittingAction(true);
      try {
        await updateTitleMutation.mutateAsync({
          pageId: targetPageId,
          title: trimmed,
          oldTitle: displayTitle,
        });
        return true;
      } catch (_err: unknown) {
        // Error toast is already displayed by updateTitleMutation.onError
        return false;
      } finally {
        setIsSubmittingAction(false);
      }
    },
    [currentPage?.id, fallbackRootId, displayTitle, updateTitleMutation],
  );

  const handleMakeCopy = useCallback(async () => {
    const targetPageId = currentPage?.id || fallbackRootId;
    if (targetPageId) {
      const toastId = toast.loading('Duplicating page…');
      setIsSubmittingAction(true);
      try {
        const res = await duplicatePageMutation.mutateAsync(targetPageId);
        const nestedPage =
          res && typeof res === 'object' && 'page' in res && res.page && typeof res.page === 'object'
            ? res.page
            : null;
        const nestedPageId =
          nestedPage && 'id' in nestedPage && typeof nestedPage.id === 'string'
            ? nestedPage.id
            : undefined;
        const newPageId = nestedPageId || res?.rootPageId || res?.id;
        toast.success('Page duplicated', { id: toastId });
        if (newPageId) {
          const storeState = usePageStore.getState();
          const isPersonal =
            storeState.spaceType === 'personal' ||
            !effectiveProjectId ||
            effectiveProjectId === 'personal' ||
            effectiveProjectId === targetPageId;
          router.push(
            buildPageScopeHref(newPageId, {
              spaceKind: isPersonal ? 'personal' : 'project',
              spaceId: isPersonal ? null : effectiveProjectId,
            }),
          );
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Could not duplicate page — downloaded a local backup copy instead.';
        toast.error(message, { id: toastId });
        downloadCopy(getContent(), activeFilePage?.title || displayTitle);
      } finally {
        setIsSubmittingAction(false);
      }
    } else {
      downloadCopy(getContent(), activeFilePage?.title || displayTitle);
    }
  }, [currentPage?.id, fallbackRootId, effectiveProjectId, duplicatePageMutation, router, downloadCopy, getContent, activeFilePage?.title, displayTitle]);

  return {
    isSubmittingAction,
    isCopying: isSubmittingAction,
    isExporting,
    handleDownloadPdf,
    handleDownloadZip,
    handleDownloadArxiv,
    handleExportWord,
    handleExportMarkdown,
    handleExportHtml,
    handleApplyRename,
    handleMakeCopy,
  };
}
