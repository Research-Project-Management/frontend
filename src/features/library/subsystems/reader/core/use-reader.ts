'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getItemFileUrl, isProjectSpace } from '@/features/library/domain/identifiers';
import {
  prefetchReaderDocumentBlob,
  useReaderBootstrap,
  useReaderItem,
  useReaderFulltext,
  useAnnotations,
  useExportAnnotatedPdf,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import { normalizeSpaceId } from '@/features/library/sdk/query-keys';
import { useReadingProgress } from '@/features/library/subsystems/reader/core/use-reader-tabs';
import { useAnnotationBatch } from '@/features/library/subsystems/reader/core/use-annotation-batch';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { useSpaceStore } from '@/features/library/core/adapters/space.adapter';
import type {
  ReaderDocument,
  ReaderAnnotation,
  AnnotationRect,
  ReaderNavigationTarget,
  AnnotationType,
} from '@/features/library/subsystems/reader/types/reader.types';
import {
  DEFAULT_ANNOTATION_COLOR,
  formatAnnotationCitation,
} from '@/features/library/subsystems/reader/domain/reader';
import {
  cleanupReaderResourcesForItems,
  evictWarmObjectUrl,
  markReaderMounted,
  markReaderUnmounted,
  usePdf,
  useReaderClipboard,
  useReaderDocumentBlobLoader,
  useReaderFileDownload,
} from './use-reader-pdf-pool';

export {
  useExportAnnotatedPdf,
  prefetchReaderDocumentBlob,
  cleanupReaderResourcesForItems,
  evictWarmObjectUrl,
  markReaderMounted,
  markReaderUnmounted,
  usePdf,
  useReaderClipboard,
  useReaderDocumentBlobLoader,
  useReaderFileDownload,
};

export function useReader(overridePaperId?: string | null, onBackOverride?: () => void) {
  const params = useParams() as { paperId?: string; projectId?: string };
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const searchParams = useSearchParams();
  const queryProjectId = searchParams?.get('projectId') || undefined;
  const isProject =
    (activeSpace.type === 'project' && Boolean(activeSpace.spaceId)) ||
    Boolean(params?.projectId) ||
    Boolean(queryProjectId);
  const rawProjectId =
    (params?.projectId as string) ||
    queryProjectId ||
    (activeSpace.type === 'project' ? activeSpace.spaceId : undefined);
  const projectId = rawProjectId || 'user';
  const spaceId = normalizeSpaceId(projectId);

  const storeReadingId = useReaderStore((s) => s.readingPaperId);
  const closeReader = useReaderStore((s) => s.closeReader);
  const setActiveTab = useReaderStore((s) => s.setActiveTab);
  const effectivePaperId = overridePaperId || params?.paperId || storeReadingId || '';

  const requestedAttachmentId = searchParams?.get('attachmentId') || undefined;
  const activeTabAttachmentId = useReaderStore(
    (s) => s.tabs.find((t) => t.id === effectivePaperId)?.attachmentId,
  );
  const resolvedRequestedAttachmentId = requestedAttachmentId || activeTabAttachmentId || undefined;

  useReaderBootstrap(spaceId, effectivePaperId, resolvedRequestedAttachmentId);

  const paperQuery = useReaderItem(spaceId, effectivePaperId);
  const paper = (paperQuery.data ?? null) as ReaderDocument | null;
  const isLoadingPapers = paperQuery.isLoading;

  const effectiveSpaceId = useMemo(() => {
    if (isProjectSpace(spaceId)) return spaceId;
    if (paper?.projectId && isProjectSpace(String(paper.projectId))) {
      return String(paper.projectId);
    }
    return spaceId;
  }, [spaceId, paper?.projectId]);

  const fulltextQuery = useReaderFulltext(effectiveSpaceId, effectivePaperId);
  const fulltext = fulltextQuery.data ?? null;
  const isLoadingFulltext = fulltextQuery.isLoading;

  const selectedAttachment = useMemo(() => {
    if (!paper?.attachments || paper.attachments.length === 0) return null;
    if (resolvedRequestedAttachmentId) {
      const found = paper.attachments.find((a) => a.id === resolvedRequestedAttachmentId);
      if (found) return found;
    }
    return (
      paper.attachments.find((a) => a.attachmentType === 'primary_pdf') ||
      paper.attachments[0] ||
      null
    );
  }, [paper?.attachments, resolvedRequestedAttachmentId]);

  const effectiveAttachmentId = selectedAttachment?.id;

  const paperUrl = useMemo(() => {
    if (selectedAttachment) {
      const downloadUrl =
        (selectedAttachment as { fileUrl?: string; url?: string }).fileUrl ||
        selectedAttachment.url;
      if (downloadUrl) return downloadUrl;
    }
    return getItemFileUrl(paper, effectiveSpaceId);
  }, [selectedAttachment, paper, effectiveSpaceId]);

  const {
    blobUrl: pdfBlobUrl,
    isLoading: pdfLoading,
    error: pdfError,
    retry: handleRetryPdf,
  } = usePdf(paperUrl || null, effectiveSpaceId);

  const [pendingNoteText, setPendingNoteText] = useState('');
  const [bibtexOpen, setBibtexOpen] = useState(false);
  const [targetPage, setTargetPage] = useState<ReaderNavigationTarget | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [visiblePage, setVisiblePage] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [zoom, setZoom] = useState(1.0);

  const {
    annotations = [],
    isLoading: isLoadingAnnotations,
    isError: isAnnotationsError,
    refetch: refetchAnnotations,
    createAnnotation,
    updateAnnotation: rawUpdateAnnotation,
    deleteAnnotation: rawDeleteAnnotation,
    extractNotes,
    importExternal,
    isUpdating: isUpdatingAnnotation,
    isDeleting: isDeletingAnnotation,
    isExtracting: isExtractingNotes,
    isImporting: isImportingAnnotations,
  } = useAnnotations(effectiveSpaceId, effectiveAttachmentId);

  const annotationsRef = useRef<ReaderAnnotation[]>(annotations);
  annotationsRef.current = annotations;

  useReadingProgress({
    spaceId: effectiveSpaceId,
    paper,
    effectivePaperId,
    effectiveAttachmentId,
    visiblePage,
    setVisiblePage,
    setTargetPage,
  });

  const {
    selectedAnnotationIds,
    setSelectedAnnotationIds,
    isBatchProcessing,
    handleToggleSelectAnnotation,
    handleBatchChangeColor,
    handleBatchDelete,
    handleBatchAddToNote,
    pruneDeletedFromHistory,
    recordCreateAnnotation,
    recordUpdateAnnotation,
    recordSingleDeleteAnnotation,
    recordDeletedAnnotations,
    undo: handleUndoAnnotation,
    redo: handleRedoAnnotation,
    canUndo,
    canRedo,
  } = useAnnotationBatch({
    spaceId: effectiveSpaceId,
    effectiveAttachmentId,
    paper,
    extractNotes,
  });

  const updateAnnotation = useCallback(
    async (
      annotationId: string,
      expectedVersion: number | undefined,
      dto: {
        type?: AnnotationType;
        color?: string;
        comment?: string;
        quoteText?: string;
        pageLabel?: string | null;
        tags?: string[];
        rects?: AnnotationRect[];
        boundingRect?: AnnotationRect;
      },
    ) => {
      const target = (annotationsRef.current || []).find((a) => a.id === annotationId);
      const before: Partial<ReaderAnnotation> = target
        ? {
            ...(dto.type !== undefined ? { type: target.type } : {}),
            ...(dto.color !== undefined ? { color: target.color } : {}),
            ...(dto.comment !== undefined ? { comment: target.comment ?? '' } : {}),
            ...(dto.quoteText !== undefined ? { quoteText: target.quoteText } : {}),
            ...(dto.pageLabel !== undefined ? { pageLabel: target.pageLabel ?? null } : {}),
            ...(dto.tags !== undefined ? { tags: target.tags ?? [] } : {}),
            ...(dto.rects !== undefined ? { rects: target.rects } : {}),
            ...(dto.boundingRect !== undefined ? { boundingRect: target.boundingRect } : {}),
          }
        : {};
      const res = await rawUpdateAnnotation(annotationId, expectedVersion, dto);
      if (target && effectiveAttachmentId) {
        recordUpdateAnnotation({
          annotationId,
          attachmentId: effectiveAttachmentId,
          before,
          after: dto,
          version: (res as { version?: number } | undefined)?.version ?? target.version,
        });
      }
      return res;
    },
    [effectiveAttachmentId, rawUpdateAnnotation, recordUpdateAnnotation],
  );

  const deleteAnnotation = useCallback(
    async (annotationId: string, expectedVersion?: number) => {
      const target = (annotationsRef.current || []).find((a) => a.id === annotationId);
      const res = await rawDeleteAnnotation(annotationId, expectedVersion);
      pruneDeletedFromHistory([annotationId]);
      if (target) recordSingleDeleteAnnotation(target);
      return res;
    },
    [recordSingleDeleteAnnotation, rawDeleteAnnotation, pruneDeletedFromHistory],
  );

  useEffect(() => {
    setBibtexOpen(false);
  }, [paper?.id]);

  const handleNavigateToAnnotation = useCallback(
    (pageNumber: number, annotationId?: string, coords?: AnnotationRect, yRatio?: number) => {
      if (pageNumber >= 1) {
        setTargetPage({ pageNumber, annotationId, coords, yRatio, timestamp: Date.now() });
      }
    },
    [],
  );

  const handleNavigateToPage = useCallback(
    (pageNumber: number) => {
      handleNavigateToAnnotation(pageNumber);
    },
    [handleNavigateToAnnotation],
  );

  const handleAddToNote = useCallback(
    (text: string, pageNumber?: number, annotationId?: string) => {
      const targetAnn = annotationId
        ? (annotationsRef.current || []).find((a) => a.id === annotationId)
        : undefined;
      const trimmed = (
        text ||
        targetAnn?.quoteText ||
        targetAnn?.text ||
        targetAnn?.comment ||
        ''
      ).trim();

      const resolvedPage =
        pageNumber ??
        targetAnn?.pageNumber ??
        (targetAnn?.pageIndex !== undefined ? targetAnn.pageIndex + 1 : undefined);

      let citationLink = '';
      if (resolvedPage || annotationId) {
        const cit = formatAnnotationCitation(
          paper,
          effectiveAttachmentId,
          resolvedPage,
          annotationId,
          effectiveSpaceId,
          targetAnn?.pageLabel,
        );
        citationLink = trimmed ? ` ${cit.markdown}` : cit.markdown;
      }

      const commentLine =
        targetAnn?.comment && targetAnn.comment.trim() && targetAnn.comment.trim() !== trimmed
          ? `\n**Note:** ${targetAnn.comment.trim()}`
          : '';
      const quotedText = trimmed.replace(/\r?\n/g, '\n> ');
      const formatted = trimmed
        ? `> "${quotedText}"${citationLink}${commentLine}`
        : `${citationLink}${commentLine}`;

      if (!formatted.trim()) return;

      setPendingNoteText(formatted);
      useLibraryUIStore.getState().setIsInspectorOpen(true);
      useLibraryUIStore.getState().setActiveInspectorTab('notes');
    },
    [paper, effectiveAttachmentId, effectiveSpaceId],
  );

  const handleAnnotate = useCallback(
    async (
      text: string,
      pageNum?: number,
      colorHex: string = DEFAULT_ANNOTATION_COLOR,
      rects?: AnnotationRect[],
      type: 'highlight' | 'underline' | 'note' | 'text' | 'rect' | 'area' | 'ink' = 'highlight',
      comment?: string,
      pageLabel?: string | null,
    ) => {
      if (!effectiveAttachmentId) return;
      const quote = text?.trim();
      if (
        !quote &&
        type !== 'rect' &&
        type !== 'area' &&
        type !== 'text' &&
        type !== 'note' &&
        type !== 'ink'
      ) {
        return;
      }

      const pageIndex = pageNum !== undefined && pageNum > 0 ? pageNum - 1 : 0;
      const effectiveType = type === 'area' ? 'rect' : type;
      const payload = {
        type: effectiveType as AnnotationType,
        pageIndex,
        pageLabel: pageLabel ?? undefined,
        color: colorHex,
        quoteText: quote || undefined,
        comment: comment?.trim() || undefined,
        rects,
        tags: [] as string[],
      };
      let created: unknown;
      try {
        created = await createAnnotation(payload);
      } catch (_err) {
        // Error toast is handled centrally by createMutation.onError
        return undefined;
      }
      if (created && typeof created === 'object' && 'id' in created) {
        recordCreateAnnotation(created as ReaderAnnotation, effectiveAttachmentId);
      }
      return created;
    },
    [effectiveAttachmentId, createAnnotation, recordCreateAnnotation],
  );

  const goBack = useCallback(() => {
    if (onBackOverride) {
      onBackOverride();
      return;
    }
    setActiveTab('library');
    router.push(isProject && rawProjectId ? `/projects/${rawProjectId}/library` : '/library');
  }, [onBackOverride, setActiveTab, router, isProject, rawProjectId]);

  const state = useMemo(
    () => ({
      spaceId: effectiveSpaceId,
      projectId: isProject ? rawProjectId : undefined,
      isProject,
      rawProjectId,
      paperId: effectivePaperId,
      isLoadingPapers,
      paper,
      paperUrl,
      pdfBlobUrl,
      pdfLoading,
      pdfError,
      pendingNoteText,
      bibtexOpen,
      fulltext,
      isLoadingFulltext,
      targetPage,
      isSidebarOpen,
      visiblePage,
      numPages,
      zoom,
      selectedAnnotationIds,
      isBatchProcessing,
      annotations: annotations || [],
      isLoadingAnnotations,
      isAnnotationsError,
      isUpdatingAnnotation,
      isDeletingAnnotation,
      isExtractingNotes,
      isImportingAnnotations,
      effectiveAttachmentId,
      selectedAttachment,
      canUndo,
      canRedo,
    }),
    [
      effectiveSpaceId, isProject, rawProjectId, effectivePaperId, isLoadingPapers,
      paper, paperUrl, pdfBlobUrl, pdfLoading, pdfError, pendingNoteText, bibtexOpen,
      fulltext, isLoadingFulltext, targetPage, isSidebarOpen, visiblePage, numPages,
      zoom, selectedAnnotationIds, isBatchProcessing, annotations, isLoadingAnnotations,
      isAnnotationsError, isUpdatingAnnotation, isDeletingAnnotation, isExtractingNotes,
      isImportingAnnotations, effectiveAttachmentId, selectedAttachment, canUndo, canRedo,
    ],
  );

  const actions = useMemo(
    () => ({
      setBibtexOpen,
      handleAddToNote,
      handleAnnotate,
      handleNavigateToPage,
      handleNavigateToAnnotation,
      setPendingNoteText,
      handleRetryPdf,
      navigate: (href: string) => router.push(href),
      goBack,
      closeReader,
      setIsSidebarOpen,
      setVisiblePage,
      setNumPages,
      setZoom,
      setSelectedAnnotationIds,
      handleToggleSelectAnnotation,
      handleBatchChangeColor,
      handleBatchDelete,
      handleBatchAddToNote,
      handleUndoAnnotation,
      handleRedoAnnotation,
      recordCreateAnnotation,
      recordUpdateAnnotation,
      recordSingleDeleteAnnotation,
      recordDeletedAnnotations,
      updateAnnotation,
      deleteAnnotation,
      extractNotes,
      importExternal,
      refetchAnnotations,
    }),
    [
      handleAddToNote, handleAnnotate, handleNavigateToPage, handleNavigateToAnnotation,
      handleRetryPdf, router, goBack, closeReader, setSelectedAnnotationIds,
      handleToggleSelectAnnotation, handleBatchChangeColor, handleBatchDelete,
      handleBatchAddToNote, handleUndoAnnotation, handleRedoAnnotation,
      recordCreateAnnotation, recordUpdateAnnotation, recordSingleDeleteAnnotation,
      recordDeletedAnnotations, updateAnnotation, deleteAnnotation, extractNotes,
      importExternal, refetchAnnotations,
    ],
  );

  return useMemo(() => ({ state, actions }), [state, actions]);
}
