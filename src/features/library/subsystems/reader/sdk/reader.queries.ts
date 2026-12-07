'use client';

import { useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import { multiTabBus } from '@/shared/lib/multi-tab';
import { getErrorMessage } from '@/shared/lib/utils';
import { AnnotationsService } from '@/features/library/subsystems/reader/sdk/annotations.client';
import { NotesService, type ExtractNotesOptions } from '@/features/library/sdk/clients/notes.client';
import {
  StateService,
  SearchService,
  type ItemStateData,
} from '@/features/library/sdk/clients/search-state.client';
import {
  fetchPdfBlob,
  prefetchPdfBlob,
  invalidatePdfBlobCache,
  buildPdfBlobCacheKey,
} from '@/features/library/subsystems/reader/sdk/pdf-blob.client';
import { uuidv7 } from '@/shared/utils/uuid.util';
import { READER_TOAST_IDS } from '@/features/library/subsystems/reader/domain/reader';

export type { ExtractNotesOptions, ItemStateData };
export { buildPdfBlobCacheKey, READER_TOAST_IDS };

export const fetchReaderDocumentBlob = fetchPdfBlob;
export const prefetchReaderDocumentBlob = prefetchPdfBlob;
export const invalidateReaderDocumentBlob = invalidatePdfBlobCache;
export const fetchReaderItemState = StateService.getState;
export const updateReaderItemState = StateService.updateState;
export const markReaderItemAsRead = StateService.markAsRead;
export const searchReaderAttachmentAnchors = SearchService.searchAnchors;
import {
  itemKeys,
  readerQueryKeys,
  annotationKeys,
  noteKeys,
  normalizeSpaceId,
  waitForBootstrapCache,
  getReaderBootstrapScope,
} from '@/features/library/sdk/query-keys';
import {
  prefetchReaderBootstrap,
  useReaderBootstrap,
  useReaderFulltext,
  useReaderItem,
} from './reader-bootstrap.queries';

export { prefetchReaderBootstrap, useReaderBootstrap, useReaderFulltext, useReaderItem };
import { useDownloadAnnotatedPdfMutation } from '@/features/library/sdk/queries/attachments.queries';
import {
  invalidateLibraryCatalogDependencies,
  registerMultiTabQueryCacheSync,
} from '@/features/library/sdk/queries/cache-patcher.queries';
import { PdfAnnotationEngine } from '@/features/library/subsystems/reader/domain/reader';
import { buildClientAnnotationSortIndex } from '@/features/library/subsystems/reader/domain/search-outline';
import {
  ANNOTATION_HISTORY_HANDLERS,
  executeAnnotationBatchSync,
  pruneAnnotationHistoryEntry,
  runUndoAnnotationHistoryAction,
  runRedoAnnotationHistoryAction,
  type UndoAction,
  type HistoryEntry,
  type AnnotationHistoryEntry,
  type AnnotationHistoryContext,
  type AnnotationHistoryStrategy,
} from '@/features/library/subsystems/reader/sdk/annotation-history.queries';
import type {
  AnnotationRect,
  CreateAnnotationDto,
  UpdateAnnotationDto,
  ReaderAnnotation,
} from '@/features/library/subsystems/reader/types/reader.types';

type UpdateAnnotationPayload = UpdateAnnotationDto & {
  rects?: AnnotationRect[];
  boundingRect?: AnnotationRect;
};

// ── Annotations Queries & Mutations ──────────────────────────────────────────

export function useAnnotations(spaceId?: string, attachmentId?: string) {
  const queryClient = useQueryClient();
  const targetScope = normalizeSpaceId(spaceId);
  const cacheKey = annotationKeys.byAttachment(targetScope, attachmentId);

  useEffect(() => {
    return registerMultiTabQueryCacheSync(queryClient);
  }, [queryClient]);

  const query = useQuery({
    queryKey: annotationKeys.byAttachment(targetScope, attachmentId),
    queryFn: async ({ client, queryKey }) => {
      if (!attachmentId) return [];
      const seeded = await waitForBootstrapCache<ReaderAnnotation[]>(
        client,
        getReaderBootstrapScope(targetScope),
        queryKey,
      );
      if (seeded !== undefined) return seeded;
      return AnnotationsService.getByAttachment(targetScope, attachmentId);
    },
    enabled: Boolean(attachmentId),
    staleTime: 60 * 1000,
    gcTime: 3 * 60 * 1000,
  });

  const createMutation = useMutation({
    mutationFn: async (dto: CreateAnnotationDto) => {
      if (!attachmentId) throw new Error('Attachment ID required to create annotation.');
      const id = dto.id || uuidv7();
      return AnnotationsService.create(targetScope, attachmentId, { ...dto, id });
    },
    onMutate: async (dto: CreateAnnotationDto) => {
      if (!attachmentId) return undefined;
      const id = dto.id || uuidv7();
      const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
      await queryClient.cancelQueries({ queryKey });
      const firstRect = dto.rects?.[0];
      const optimisticAnnotation: ReaderAnnotation = {
        id,
        attachmentId,
        type: dto.type,
        pageIndex: dto.pageIndex,
        pageNumber: dto.pageNumber,
        pageLabel: dto.pageLabel ?? null,
        annotationSortIndex:
          dto.annotationSortIndex ??
          buildClientAnnotationSortIndex(
            dto.pageIndex ?? 0,
            firstRect?.y1 ?? dto.y ?? 0,
            firstRect?.x1 ?? dto.x ?? 0,
          ),
        color: dto.color,
        quoteText: dto.quoteText,
        comment: dto.comment,
        rects: dto.rects || [],
        boundingRect: dto.boundingRect,
        tags: dto.tags || [],
        version: 1,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old = []) => [
        ...old.filter((a) => a.id !== id),
        optimisticAnnotation,
      ]);
      return { optimisticId: id };
    },
    onSuccess: (created, _variables, context) => {
      const optimisticId = context?.optimisticId;
      if (attachmentId) {
        const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
        queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old = []) => {
          if (!created) return old;
          const targetId = optimisticId || created.id;
          if (old.some((a) => a.id === targetId || a.id === created.id)) {
            return old.map((a) => {
              if (a.id === targetId || a.id === created.id) {
                if (created.id !== targetId) {
                  return {
                    ...created,
                    color: a.color ?? created.color,
                    comment: a.comment ?? created.comment,
                    tags: a.tags && a.tags.length > 0 ? a.tags : created.tags,
                    rects: a.rects && a.rects.length > 0 ? a.rects : created.rects,
                  };
                }
                return created;
              }
              return a;
            });
          }
          return [...old, created];
        });
        queryClient.invalidateQueries({
          queryKey: annotationKeys.byAttachment(targetScope, attachmentId),
        });
        multiTabBus.publish({
          type: 'READER_ANNOTATIONS_CHANGED',
          spaceId: targetScope,
          attachmentId,
        });
      }
    },
    onError: (err: unknown, _variables, context) => {
      if (attachmentId && context?.optimisticId) {
        const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
        queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old = []) =>
          old.filter((a) => a.id !== context.optimisticId),
        );
      }
      toast.error('Could not save annotation', {
        description: getErrorMessage(err) || undefined,
        id: READER_TOAST_IDS.annotation,
      });
    },
  });

  const isConflictError = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const status =
      (err as { status?: number; response?: { status?: number } }).status ??
      (err as { response?: { status?: number } }).response?.status;
    if (status === 409) return true;
    const msg = getErrorMessage(err).toLowerCase();
    return msg.includes('conflict') || msg.includes('version mismatch');
  };

  const updateMutation = useMutation({
    mutationFn: async ({
      annotationId,
      expectedVersion,
      dto,
    }: {
      annotationId: string;
      expectedVersion?: number;
      dto: UpdateAnnotationPayload;
    }) => {
      if (!attachmentId) throw new Error('Attachment ID required to update annotation.');

      return AnnotationsService.update(
        targetScope,
        attachmentId,
        annotationId,
        expectedVersion,
        dto,
      );
    },
    onMutate: async (variables) => {
      if (!attachmentId) return { previousAnnotation: undefined };
      const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
      await queryClient.cancelQueries({ queryKey });
      const currentList = queryClient.getQueryData<ReaderAnnotation[]>(queryKey);
      const previousAnnotation = currentList?.find((a) => a.id === variables.annotationId);
      if (currentList) {
        queryClient.setQueryData<ReaderAnnotation[]>(
          queryKey,
          currentList.map((a) =>
            a.id === variables.annotationId ? ({ ...a, ...variables.dto } as ReaderAnnotation) : a,
          ),
        );
      }
      return { previousAnnotation };
    },
    onSuccess: (updatedAnnotation, variables) => {
      if (attachmentId) {
        const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
        queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old) => {
          if (!old) return old;
          return old.map((a) =>
            a.id === variables.annotationId
              ? updatedAnnotation ?? { ...a, ...variables.dto }
              : a,
          );
        });
      }
      queryClient.invalidateQueries({
        queryKey: annotationKeys.byAttachment(targetScope, attachmentId),
      });
      if (attachmentId) {
        multiTabBus.publish({
          type: 'READER_ANNOTATIONS_CHANGED',
          spaceId: targetScope,
          attachmentId,
        });
      }
    },
    onError: (err: unknown, variables, context) => {
      if (attachmentId) {
        const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
        if (context?.previousAnnotation) {
          const prev = context.previousAnnotation;
          queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old) =>
            old ? old.map((a) => (a.id === variables.annotationId ? prev : a)) : old,
          );
        }
        if (isConflictError(err)) {
          void queryClient.invalidateQueries({ queryKey });
          toast.error('Annotation changed elsewhere — synced latest version', {
            id: READER_TOAST_IDS.annotation,
          });
          return;
        }
      }
      toast.error('Could not update annotation', {
        description: getErrorMessage(err) || undefined,
        id: READER_TOAST_IDS.annotation,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({
      annotationId,
      expectedVersion,
    }: {
      annotationId: string;
      expectedVersion?: number;
    }) => {
      if (!attachmentId) throw new Error('Attachment ID required to delete annotation.');

      return AnnotationsService.delete(
        targetScope,
        attachmentId,
        annotationId,
        expectedVersion,
      );
    },
    onMutate: async ({ annotationId }) => {
      if (!attachmentId) return { deletedAnnotation: undefined };
      const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
      await queryClient.cancelQueries({ queryKey });
      const currentList = queryClient.getQueryData<ReaderAnnotation[]>(queryKey);
      const deletedAnnotation = currentList?.find((a) => a.id === annotationId);
      if (currentList) {
        queryClient.setQueryData<ReaderAnnotation[]>(
          queryKey,
          currentList.filter((a) => a.id !== annotationId),
        );
      }
      return { deletedAnnotation };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: annotationKeys.byAttachment(targetScope, attachmentId),
      });
      if (attachmentId) {
        multiTabBus.publish({
          type: 'READER_ANNOTATIONS_CHANGED',
          spaceId: targetScope,
          attachmentId,
        });
      }
    },
    onError: (err: unknown, _variables, context) => {
      if (attachmentId) {
        const queryKey = annotationKeys.byAttachment(targetScope, attachmentId);
        if (context?.deletedAnnotation) {
          const restored = context.deletedAnnotation;
          queryClient.setQueryData<ReaderAnnotation[]>(queryKey, (old = []) =>
            old.some((a) => a.id === restored.id) ? old : [...old, restored],
          );
        }
        if (isConflictError(err)) {
          void queryClient.invalidateQueries({ queryKey });
          toast.error('Annotation changed elsewhere — synced latest version', {
            id: READER_TOAST_IDS.annotation,
          });
          return;
        }
      }
      toast.error('Could not delete annotation', {
        description: getErrorMessage(err) || undefined,
        id: READER_TOAST_IDS.annotation,
      });
    },
  });

  const extractNotesMutation = useMutation({
    mutationFn: (
      params:
        | string
        | {
            paperId: string;
            options?: ExtractNotesOptions;
          },
    ) => {
      const paperId = typeof params === 'string' ? params : params.paperId;
      const options = typeof params === 'string' ? undefined : params.options;
      return NotesService.extractFromAnnotations(spaceId, paperId, options);
    },
    onSuccess: (res, params) => {
      const paperId = typeof params === 'string' ? params : params.paperId;
      if (paperId) {
        queryClient.invalidateQueries({ queryKey: noteKeys.list(spaceId, paperId) });
        queryClient.invalidateQueries({ queryKey: itemKeys.byId(spaceId, paperId) });
        queryClient.invalidateQueries({ queryKey: readerQueryKeys.item(spaceId, paperId) });
        invalidateLibraryCatalogDependencies(queryClient, normalizeSpaceId(spaceId), {
          itemId: paperId,
          itemsList: true,
          counts: true,
        });
      } else {
        queryClient.invalidateQueries({ queryKey: noteKeys.all(spaceId) });
      }
      const addedCount =
        (res as { addedCount?: number } | undefined)?.addedCount ?? res?.totalExtracted;
      if (!res || res.totalExtracted === 0) {
        toast.info('No annotations to extract', {
          id: READER_TOAST_IDS.annotation,
        });
      } else if (addedCount === 0) {
        toast.info('Notes already up to date', {
          id: READER_TOAST_IDS.annotation,
        });
      } else {
        const count = addedCount ?? res.totalExtracted;
        toast.success(`Synthesized ${count} highlight${count === 1 ? '' : 's'}`, {
          id: READER_TOAST_IDS.annotation,
        });
      }
    },
    onError: (err: unknown) => {
      toast.error('Could not synthesize notes', {
        description: getErrorMessage(err) || undefined,
        id: READER_TOAST_IDS.annotation,
      });
    },
  });

  const importExternalMutation = useMutation({
    mutationFn: () => {
      if (!attachmentId) throw new Error('Attachment ID required to import annotations.');
      return AnnotationsService.importExternal(spaceId, attachmentId);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({
        queryKey: annotationKeys.byAttachment(spaceId, attachmentId),
      });
      if (attachmentId) {
        multiTabBus.publish({
          type: 'READER_ANNOTATIONS_CHANGED',
          spaceId: targetScope,
          attachmentId,
        });
      }
      const count =
        res?.importedCount ??
        (res as { imported?: number } | undefined)?.imported ??
        0;
      const totalFound =
        (res as { totalFound?: number } | undefined)?.totalFound ?? count;
      if (totalFound === 0 && count === 0) {
        toast.info('No embedded annotations found', {
          id: READER_TOAST_IDS.annotation,
        });
      } else if (count === 0 && totalFound > 0) {
        toast.info('Annotations already imported', {
          id: READER_TOAST_IDS.annotation,
        });
      } else {
        toast.success(`Imported ${count} annotation${count === 1 ? '' : 's'}`, {
          id: READER_TOAST_IDS.annotation,
        });
      }
    },
    onError: (err: unknown) => {
      toast.error('Could not import annotations', {
        description: getErrorMessage(err) || undefined,
        id: READER_TOAST_IDS.annotation,
      });
    },
  });

  const annotations = useMemo(() => {
    return PdfAnnotationEngine.sortAnnotations(query.data || []);
  }, [query.data]);

  return {
    annotations,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    createAnnotation: (dto: CreateAnnotationDto) => {
      const id = dto.id || uuidv7();
      return createMutation.mutateAsync({ ...dto, id });
    },
    updateAnnotation: (
      annotationId: string,
      expectedVersion: number | undefined,
      dto: UpdateAnnotationPayload & {
        rects?: AnnotationRect[];
        boundingRect?: AnnotationRect;
      },
    ) => updateMutation.mutateAsync({ annotationId, expectedVersion, dto }),
    deleteAnnotation: (annotationId: string, expectedVersion?: number) =>
      deleteMutation.mutateAsync({ annotationId, expectedVersion }),
    extractNotes: (paperId: string, options?: ExtractNotesOptions) =>
      extractNotesMutation.mutateAsync({ paperId, options }),
    importExternal: importExternalMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isExtracting: extractNotesMutation.isPending,
    isImporting: importExternalMutation.isPending,
    refetch: query.refetch,
  };
}

// ── 3. PDF & OCR Action Hooks (Centralized Toasts) ───────────────────────────

export function useExportAnnotatedPdf(spaceId?: string) {
  const downloadMutation = useDownloadAnnotatedPdfMutation(spaceId);

  return {
    exportAnnotatedPdf: async (itemId: string, filename?: string, attachmentId?: string) => {
      const targetFilename = filename || 'annotated-document.pdf';
      toast.loading('Exporting PDF...', { id: READER_TOAST_IDS.exportPdf });
      try {
        await downloadMutation.mutateAsync({
          itemId,
          filename: targetFilename,
          attachmentId,
        });
        toast.success('PDF exported', {
          id: READER_TOAST_IDS.exportPdf,
        });
        return targetFilename;
      } catch (err: unknown) {
        toast.error('Could not export PDF', {
          description: getErrorMessage(err) || undefined,
          id: READER_TOAST_IDS.exportPdf,
        });
        throw err;
      }
    },
    isExporting: downloadMutation.isPending,
  };
}

// ── 4. Annotation Batch & Undo/Redo History Transport (SDK Layer) ────────────

export async function executeExtractAnnotationNotes(
  spaceId: string,
  paperId: string,
  options?: Parameters<typeof AnnotationsService.extractNotes>[2],
  queryClient?: ReturnType<typeof useQueryClient>,
): Promise<unknown> {
  const res = await AnnotationsService.extractNotes(spaceId, paperId, options);
  if (queryClient && paperId) {
    const effectiveSpaceId = normalizeSpaceId(spaceId);
    void queryClient.invalidateQueries({ queryKey: noteKeys.list(effectiveSpaceId, paperId) });
    void queryClient.invalidateQueries({ queryKey: itemKeys.byId(effectiveSpaceId, paperId) });
  }
  return res;
}

export {
  ANNOTATION_HISTORY_HANDLERS,
  executeAnnotationBatchSync,
  pruneAnnotationHistoryEntry,
  runUndoAnnotationHistoryAction,
  runRedoAnnotationHistoryAction,
  type UndoAction,
  type HistoryEntry,
  type AnnotationHistoryEntry,
  type AnnotationHistoryContext,
  type AnnotationHistoryStrategy,
};

