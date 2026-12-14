'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getErrorMessage } from '@/shared/lib/utils';
import { annotationKeys } from '@/features/library/sdk/query-keys';
import {
  executeAnnotationBatchSync,
  executeExtractAnnotationNotes,
  READER_TOAST_IDS,
  type ExtractNotesOptions,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import {
  ANNOTATION_HISTORY_HANDLERS,
  pruneAnnotationHistoryEntry,
  runUndoAnnotationHistoryAction,
  runRedoAnnotationHistoryAction,
  type UndoAction,
  type HistoryEntry,
  type AnnotationHistoryEntry,
  type AnnotationHistoryContext,
  type AnnotationHistoryStrategy,
} from '@/features/library/subsystems/reader/sdk/annotation-history.queries';
import { DEFAULT_ANNOTATION_COLOR } from '@/features/library/subsystems/reader/domain/reader';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import {
  dispatchContextualOrCommandUndo,
  dispatchContextualOrCommandRedo,
} from '@/features/library/core/manager/command.manager';
import type {
  ReaderAnnotation,
  ReaderDocument,
} from '@/features/library/subsystems/reader/types/reader.types';

export {
  ANNOTATION_HISTORY_HANDLERS,
  pruneAnnotationHistoryEntry,
  runUndoAnnotationHistoryAction,
  runRedoAnnotationHistoryAction,
  type UndoAction,
  type HistoryEntry,
  type AnnotationHistoryEntry,
  type AnnotationHistoryContext,
  type AnnotationHistoryStrategy,
};

interface UseAnnotationBatchOptions {
  spaceId: string;
  effectiveAttachmentId?: string;
  paper: ReaderDocument | null;
  extractNotes?: (paperId: string, options?: ExtractNotesOptions) => Promise<unknown>;
}

/**
 * Manages native multi-annotation selection, batch operations,
 * context actions, and undo/redo inside the PDF Reader.
 */
export function useAnnotationBatch({
  spaceId,
  effectiveAttachmentId,
  paper,
  extractNotes,
}: UseAnnotationBatchOptions) {
  const qc = useQueryClient();
  const attKey = effectiveAttachmentId ? `${spaceId || 'user'}:${effectiveAttachmentId}` : null;
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<Set<string>>(new Set());
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [undoStack, setUndoStackState] = useState<UndoAction[]>([]);
  const [redoStack, setRedoStackState] = useState<UndoAction[]>([]);
  const [prevAttKey, setPrevAttKey] = useState<string | null>(attKey);
  const undoStackRef = useRef<UndoAction[]>([]);
  const redoStackRef = useRef<UndoAction[]>([]);
  const historyByAttachmentRef = useRef<
    Map<string, { undoStack: UndoAction[]; redoStack: UndoAction[] }>
  >(new Map());
  const currentAttachmentKeyRef = useRef<string | null>(null);
  const isProcessingRef = useRef(false);
  const attachmentEpochRef = useRef(0);

  if (prevAttKey !== attKey) {
    setPrevAttKey(attKey);
    setIsBatchProcessing(false);
    setSelectedAnnotationIds(new Set());
    setUndoStackState([]);
    setRedoStackState([]);
  }

  const updateUndoStack = useCallback(
    (updater: UndoAction[] | ((prev: UndoAction[]) => UndoAction[])) => {
      const next =
        typeof updater === 'function' ? updater(undoStackRef.current) : updater;
      undoStackRef.current = next;
      const activeKey = currentAttachmentKeyRef.current;
      if (activeKey) {
        const existing = historyByAttachmentRef.current.get(activeKey) ?? {
          undoStack: [],
          redoStack: redoStackRef.current,
        };
        historyByAttachmentRef.current.set(activeKey, {
          ...existing,
          undoStack: next,
        });
      }
      setUndoStackState(next);
    },
    [],
  );

  const updateRedoStack = useCallback(
    (updater: UndoAction[] | ((prev: UndoAction[]) => UndoAction[])) => {
      const next =
        typeof updater === 'function' ? updater(redoStackRef.current) : updater;
      redoStackRef.current = next;
      const activeKey = currentAttachmentKeyRef.current;
      if (activeKey) {
        const existing = historyByAttachmentRef.current.get(activeKey) ?? {
          undoStack: undoStackRef.current,
          redoStack: [],
        };
        historyByAttachmentRef.current.set(activeKey, {
          ...existing,
          redoStack: next,
        });
      }
      setRedoStackState(next);
    },
    [],
  );

  useEffect(() => {
    attachmentEpochRef.current += 1;
    isProcessingRef.current = false;
    currentAttachmentKeyRef.current = attKey;
    const saved = attKey ? historyByAttachmentRef.current.get(attKey) : undefined;
    const restoredUndo = saved?.undoStack ?? [];
    const restoredRedo = saved?.redoStack ?? [];
    undoStackRef.current = restoredUndo;
    redoStackRef.current = restoredRedo;
    if (restoredUndo.length > 0 || restoredRedo.length > 0) {
      Promise.resolve()
        .then(() => {
          if (currentAttachmentKeyRef.current === attKey) {
            setUndoStackState(restoredUndo);
            setRedoStackState(restoredRedo);
          }
        })
        .catch(() => undefined);
    }
  }, [attKey]);

  const handleToggleSelectAnnotation = useCallback((id: string) => {
    setSelectedAnnotationIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback((allIds: string[]) => {
    setSelectedAnnotationIds(new Set(allIds));
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedAnnotationIds(new Set());
  }, []);

  const pruneDeletedFromHistory = useCallback((deletedIds: string[]) => {
    if (!deletedIds || deletedIds.length === 0) return;
    const deletedSet = new Set(deletedIds);
    const filterAction = (action: UndoAction): UndoAction | null =>
      pruneAnnotationHistoryEntry(action, deletedSet);
    updateUndoStack((prev) => prev.map(filterAction).filter((a): a is UndoAction => a !== null));
    updateRedoStack((prev) => prev.map(filterAction).filter((a): a is UndoAction => a !== null));
  }, [updateUndoStack, updateRedoStack]);

  const undo = useCallback(async () => {
    const currentStack = undoStackRef.current;
    if (!effectiveAttachmentId || currentStack.length === 0 || isProcessingRef.current || isBatchProcessing) return;
    const action = currentStack[currentStack.length - 1];
    if (!action) return;

    const startEpoch = attachmentEpochRef.current;
    isProcessingRef.current = true;
    setIsBatchProcessing(true);
    try {
      await runUndoAnnotationHistoryAction(action, {
        spaceId,
        effectiveAttachmentId,
        qc,
        updateUndoStack: (updater) => {
          if (attachmentEpochRef.current !== startEpoch) return;
          updateUndoStack(updater);
        },
        updateRedoStack: (updater) => {
          if (attachmentEpochRef.current !== startEpoch) return;
          updateRedoStack(updater);
        },
      });
    } catch (err) {
      if (attachmentEpochRef.current === startEpoch) {
        toast.error('Undo failed', {
          description: getErrorMessage(err) || undefined,
          id: READER_TOAST_IDS.batch,
        });
      }
    } finally {
      if (attachmentEpochRef.current === startEpoch) {
        isProcessingRef.current = false;
        setIsBatchProcessing(false);
      }
    }
  }, [effectiveAttachmentId, spaceId, qc, isBatchProcessing, updateUndoStack, updateRedoStack]);

  const redo = useCallback(async () => {
    const currentStack = redoStackRef.current;
    if (!effectiveAttachmentId || currentStack.length === 0 || isProcessingRef.current || isBatchProcessing) return;
    const action = currentStack[currentStack.length - 1];
    if (!action) return;

    const startEpoch = attachmentEpochRef.current;
    isProcessingRef.current = true;
    setIsBatchProcessing(true);
    try {
      await runRedoAnnotationHistoryAction(action, {
        spaceId,
        effectiveAttachmentId,
        qc,
        updateUndoStack: (updater) => {
          if (attachmentEpochRef.current !== startEpoch) return;
          updateUndoStack(updater);
        },
        updateRedoStack: (updater) => {
          if (attachmentEpochRef.current !== startEpoch) return;
          updateRedoStack(updater);
        },
      });
    } catch (err) {
      if (attachmentEpochRef.current === startEpoch) {
        toast.error('Redo failed', {
          description: getErrorMessage(err) || undefined,
          id: READER_TOAST_IDS.batch,
        });
      }
    } finally {
      if (attachmentEpochRef.current === startEpoch) {
        isProcessingRef.current = false;
        setIsBatchProcessing(false);
      }
    }
  }, [effectiveAttachmentId, spaceId, qc, isBatchProcessing, updateUndoStack, updateRedoStack]);

  // Keyboard shortcut for Undo (Ctrl+Z) / Redo (Ctrl+Y or Ctrl+Shift+Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const keyLower = e.key.toLowerCase();
        const contextualSource = {
          latestUndoTimestamp: undoStackRef.current[undoStackRef.current.length - 1]?.timestamp ?? 0,
          latestRedoTimestamp: redoStackRef.current[redoStackRef.current.length - 1]?.timestamp ?? 0,
          undo,
          redo,
        };
        if (keyLower === 'z' && !e.shiftKey) {
          if (dispatchContextualOrCommandUndo(contextualSource)) {
            e.preventDefault();
          }
        } else if ((keyLower === 'z' && e.shiftKey) || keyLower === 'y') {
          if (dispatchContextualOrCommandRedo(contextualSource)) {
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const handleBatchChangeColor = useCallback(
    async (colorHex: string, targetIds?: string[]) => {
      const ids = targetIds && targetIds.length > 0 ? targetIds : Array.from(selectedAnnotationIds);
      if (!effectiveAttachmentId || ids.length === 0 || isProcessingRef.current || isBatchProcessing) return;
      const startEpoch = attachmentEpochRef.current;
      isProcessingRef.current = true;
      setIsBatchProcessing(true);
      try {
        const existing =
          qc.getQueryData<ReaderAnnotation[]>(annotationKeys.byAttachment(spaceId, effectiveAttachmentId)) || [];
        const existingMap = new Map(existing.map((a) => [a.id, a]));
        const historyItems: {
          id: string;
          prevColor: string;
          newColor: string;
          version: number;
          previousData: ReaderAnnotation;
        }[] = [];

        const upserts = ids.flatMap((id) => {
          const found = existingMap.get(id);
          if (!found) return [];
          historyItems.push({
            id,
            prevColor: found.color || DEFAULT_ANNOTATION_COLOR,
            newColor: colorHex,
            version: found.version ?? 1,
            previousData: { ...found },
          });
          return [
            {
              id,
              pageIndex: found.pageIndex,
              pageLabel: found.pageLabel ?? undefined,
              annotationSortIndex: found.annotationSortIndex ?? undefined,
              boundingRect: found.boundingRect,
              type: found.type,
              rects: found.rects,
              quoteText: found.quoteText,
              comment: found.comment,
              color: colorHex,
              tags: found.tags,
              expectedVersion: found.version ?? 1,
            },
          ];
        });

        if (upserts.length === 0) return;

        await executeAnnotationBatchSync(qc, spaceId, effectiveAttachmentId, {
          upserts,
          deletes: [],
        });

        if (attachmentEpochRef.current !== startEpoch) return;

        updateUndoStack((prev) => [
          ...prev.slice(-19),
          { type: 'color', items: historyItems, timestamp: Date.now() },
        ]);
        updateRedoStack([]);
      } catch (err) {
        if (attachmentEpochRef.current === startEpoch) {
          toast.error('Could not update highlights', {
            description: getErrorMessage(err) || undefined,
            id: READER_TOAST_IDS.batch,
          });
        }
      } finally {
        if (attachmentEpochRef.current === startEpoch) {
          isProcessingRef.current = false;
          setIsBatchProcessing(false);
        }
      }
    },
    [effectiveAttachmentId, selectedAnnotationIds, qc, spaceId, isBatchProcessing, updateUndoStack, updateRedoStack],
  );

  const handleBatchDelete = useCallback(
    async (targetIds?: string[]) => {
      const ids = targetIds && targetIds.length > 0 ? targetIds : Array.from(selectedAnnotationIds);
      if (!effectiveAttachmentId || ids.length === 0 || isProcessingRef.current || isBatchProcessing) return;
      const startEpoch = attachmentEpochRef.current;
      isProcessingRef.current = true;
      setIsBatchProcessing(true);
      try {
        const existing =
          qc.getQueryData<ReaderAnnotation[]>(annotationKeys.byAttachment(spaceId, effectiveAttachmentId)) || [];
        const targetSet = new Set(ids);
        const deletedItems = existing.filter((a) => targetSet.has(a.id));

        await executeAnnotationBatchSync(qc, spaceId, effectiveAttachmentId, {
          upserts: [],
          deletes: ids,
        });

        if (attachmentEpochRef.current !== startEpoch) return;

        pruneDeletedFromHistory(ids);
        updateUndoStack((prev) => [
          ...prev.slice(-19),
          { type: 'delete', items: deletedItems, timestamp: Date.now() },
        ]);
        updateRedoStack([]);

        setSelectedAnnotationIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });

        if (ids.length > 1) {
          toast.success(`Deleted ${ids.length} highlights`, {
            id: READER_TOAST_IDS.batch,
          });
        }
      } catch (err) {
        if (attachmentEpochRef.current === startEpoch) {
          toast.error('Could not delete highlights', {
            description: getErrorMessage(err) || undefined,
            id: READER_TOAST_IDS.batch,
          });
        }
      } finally {
        if (attachmentEpochRef.current === startEpoch) {
          isProcessingRef.current = false;
          setIsBatchProcessing(false);
        }
      }
    },
    [effectiveAttachmentId, selectedAnnotationIds, qc, spaceId, isBatchProcessing, pruneDeletedFromHistory, updateUndoStack, updateRedoStack],
  );

  const recordDeletedAnnotations = useCallback((items: ReaderAnnotation[]) => {
    if (!items || items.length === 0) return;
    updateUndoStack((prev) => [...prev.slice(-19), { type: 'delete', items, timestamp: Date.now() }]);
    updateRedoStack([]);
  }, [updateUndoStack, updateRedoStack]);

  const recordSingleDeleteAnnotation = useCallback((annotation: ReaderAnnotation) => {
    if (!annotation) return;
    updateUndoStack((prev) => [
      ...prev.slice(-19),
      { type: 'delete', items: [annotation], timestamp: Date.now() },
    ]);
    updateRedoStack([]);
  }, [updateUndoStack, updateRedoStack]);

  const recordCreateAnnotation = useCallback(
    (createdAnnotation: ReaderAnnotation, attachmentId?: string) => {
      const targetAttId = attachmentId || effectiveAttachmentId;
      if (!createdAnnotation || !targetAttId) return;
      updateUndoStack((prev) => [
        ...prev.slice(-19),
        { type: 'create', createdAnnotation, attachmentId: targetAttId, timestamp: Date.now() },
      ]);
      updateRedoStack([]);
    },
    [effectiveAttachmentId, updateUndoStack, updateRedoStack],
  );

  const recordUpdateAnnotation = useCallback(
    (params: {
      annotationId: string;
      attachmentId?: string;
      before: Partial<ReaderAnnotation>;
      after: Partial<ReaderAnnotation>;
      version?: number;
    }) => {
      const targetAttId = params.attachmentId || effectiveAttachmentId;
      if (!params.annotationId || !targetAttId) return;
      updateUndoStack((prev) => [
        ...prev.slice(-19),
        {
          type: 'update',
          annotationId: params.annotationId,
          attachmentId: targetAttId,
          before: params.before,
          after: params.after,
          version: params.version,
          timestamp: Date.now(),
        },
      ]);
      updateRedoStack([]);
    },
    [effectiveAttachmentId, updateUndoStack, updateRedoStack],
  );

  const paperId = paper?.id;
  const handleBatchAddToNote = useCallback(
    async (targetIds?: string[]) => {
      const ids = targetIds && targetIds.length > 0 ? targetIds : Array.from(selectedAnnotationIds);
      if (!effectiveAttachmentId || ids.length === 0 || !paperId) return;

      useLibraryUIStore.getState().setIsInspectorOpen(true);
      useLibraryUIStore.getState().setActiveInspectorTab('notes');

      if (extractNotes) {
        await extractNotes(paperId, {
          attachmentId: effectiveAttachmentId,
          annotationIds: ids,
          includeComments: true,
          tagColor: true,
        });
      } else {
        await executeExtractAnnotationNotes(
          spaceId,
          paperId,
          {
            attachmentId: effectiveAttachmentId,
            annotationIds: ids,
            includeComments: true,
            tagColor: true,
          },
          qc,
        );
      }
    },
    [effectiveAttachmentId, selectedAnnotationIds, spaceId, paperId, extractNotes, qc],
  );

  return {
    selectedAnnotationIds,
    setSelectedAnnotationIds,
    isBatchProcessing,
    handleToggleSelectAnnotation,
    handleSelectAll,
    handleClearSelection,
    handleBatchChangeColor,
    handleBatchDelete,
    handleBatchAddToNote,
    recordCreateAnnotation,
    recordUpdateAnnotation,
    recordSingleDeleteAnnotation,
    recordDeletedAnnotations,
    pruneDeletedFromHistory,
    undo,
    redo,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
  };
}
