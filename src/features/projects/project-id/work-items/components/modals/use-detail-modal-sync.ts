'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Item,
  ItemMutationInput,
  Priority,
  Relation,
  SubItem,
} from '@/features/projects/project-id/work-items/types/item.types';
import { ItemHelpers } from '@/features/projects/project-id/work-items/utils/item';
import { useItemAttachments } from '@/features/projects/project-id/work-items/hooks/use-attachment';
import { useRelations } from '@/features/projects/project-id/work-items/hooks/use-relation';
import {
  EMPTY_ATTACHMENTS,
  normalizeAttachments,
} from '@/features/projects/project-id/work-items/utils/modal';
import type { AttachCenterData } from './Attachments';
import {
  autoResizeTextarea,
  mapRelationsResponse,
  resolveCardAssigneeIds,
} from './detail-modal.helpers';

export interface UseDetailModalSyncOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card?: Partial<Item> | null;
  firstColumnId: string;
  workItemId: string | null;
  isContentReadOnly: boolean;
  onSave: (payload: ItemMutationInput, itemId?: string) => void;
  onSelectItem?: (item: Item) => void;
  onResetTransientUI: () => void;
}

export function useDetailModalSync({
  open,
  onOpenChange,
  card,
  firstColumnId,
  workItemId,
  isContentReadOnly,
  onSave,
  onSelectItem,
  onResetTransientUI,
}: UseDetailModalSyncOptions) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [columnId, setColumnId] = useState(firstColumnId);
  const [relations, setRelations] = useState<Relation[]>(card?.relations || []);
  const [priority, setPriority] = useState<Priority>(card?.priority || 'none');
  const [dueDate, setDueDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [labels, setLabels] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [milestoneId, setMilestoneId] = useState<string | null>(card?.milestoneId ?? null);
  const [parentId, setParentId] = useState<string | null>(card?.parentId || null);
  const [subItems, setSubItems] = useState<SubItem[]>([]);
  const [completed, setCompleted] = useState(false);
  const [attachments, setAttachments] = useState<AttachCenterData>(EMPTY_ATTACHMENTS);

  const titleTextareaRef = useRef<HTMLTextAreaElement>(null);
  const attachmentsRef = useRef<AttachCenterData>(EMPTY_ATTACHMENTS);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const initialSnapshotRef = useRef('');
  const autosaveSignatureRef = useRef('');
  const autosaveReadyRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevOpenRef = useRef(false);
  const prevCardIdRef = useRef<string | null>(null);
  const onResetTransientUIRef = useRef(onResetTransientUI);
  onResetTransientUIRef.current = onResetTransientUI;

  const { data: fetchedAttachments } = useItemAttachments(open && workItemId ? workItemId : '');
  const { data: fetchedRelationsData } = useRelations(open && workItemId ? workItemId : '');

  const preservedTimeSpent = typeof card?.timeSpent === 'number' ? card.timeSpent : null;

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevCardIdRef.current = null;
      return;
    }
    const currentId = card?.id || null;
    if (prevOpenRef.current && currentId === prevCardIdRef.current) {
      return;
    }
    prevOpenRef.current = true;
    prevCardIdRef.current = currentId;

    const effectiveAssigneeIds = resolveCardAssigneeIds(card);
    if (card) {
      setTitle(card.title ?? '');
      setDescription(card.description || card.content || '');
      setColumnId(card.columnId || firstColumnId);
      setRelations(card.relations || []);
      setPriority(card.priority || 'none');
      setLabels(ItemHelpers.uniqueLabels(card.labels));
      setDueDate(card.dueDate || '');
      setStartDate(card.startDate || '');
      setMilestoneId(card.milestoneId ?? null);
      setParentId(card.parentId || null);
      setSubItems(
        Array.isArray(card.childWorkItems) && card.childWorkItems.length > 0
          ? card.childWorkItems
          : Array.isArray(card.subItems)
            ? card.subItems
            : [],
      );
      setCompleted(card.completed || false);
      setAttachments(normalizeAttachments(card.attachments));
      setAssigneeIds(effectiveAssigneeIds);
      setAssigneeId(effectiveAssigneeIds[0] ?? null);
    } else {
      setTitle('');
      setDescription('');
      setColumnId(firstColumnId);
      setRelations([]);
      setPriority('none');
      setLabels([]);
      setDueDate('');
      setStartDate('');
      setMilestoneId(null);
      setAssigneeId(null);
      setAssigneeIds([]);
      setParentId(null);
      setSubItems([]);
      setCompleted(false);
      setAttachments(EMPTY_ATTACHMENTS);
    }

    onResetTransientUIRef.current();

    const initialTextSig = JSON.stringify({
      title: (card?.title || '').trim(),
      description: (card?.description || card?.content || '').trim(),
    });
    initialSnapshotRef.current = initialTextSig;
    autosaveSignatureRef.current = initialTextSig;
    autosaveReadyRef.current = false;
  }, [open, card, firstColumnId]);

  useEffect(() => {
    if (!open || !card || card.id !== prevCardIdRef.current) return;
    if (Array.isArray(card.childWorkItems)) setSubItems(card.childWorkItems);
    else if (Array.isArray(card.subItems)) setSubItems(card.subItems);

    const currentSig = JSON.stringify({ title: title.trim(), description: description.trim() });
    if (currentSig !== initialSnapshotRef.current) return;

    const nextTitle = card.title ?? '';
    const nextDescription = card.description || card.content || '';
    setTitle(nextTitle);
    setDescription(nextDescription);
    if (card.columnId) setColumnId(card.columnId);
    if (card.priority) setPriority(card.priority);
    if (card.labels) setLabels(ItemHelpers.uniqueLabels(card.labels));
    if (card.dueDate !== undefined) setDueDate(card.dueDate || '');
    if (card.startDate !== undefined) setStartDate(card.startDate || '');
    if (card.milestoneId !== undefined) setMilestoneId(card.milestoneId ?? null);
    if (card.parentId !== undefined) setParentId(card.parentId || null);
    if (card.completed !== undefined) setCompleted(Boolean(card.completed));
    const nextAssigneeIds = resolveCardAssigneeIds(card);
    if (nextAssigneeIds.length > 0) {
      setAssigneeIds(nextAssigneeIds);
      setAssigneeId(nextAssigneeIds[0] ?? null);
    }
    const nextSig = JSON.stringify({
      title: nextTitle.trim(),
      description: nextDescription.trim(),
    });
    initialSnapshotRef.current = nextSig;
    autosaveSignatureRef.current = nextSig;
  }, [open, card, firstColumnId, title, description]);

  useEffect(() => {
    if (!open) return;
    autoResizeTextarea(titleTextareaRef.current);
  }, [open, title]);

  useEffect(() => {
    if (!fetchedAttachments) return;
    const normalized = normalizeAttachments(fetchedAttachments);
    setAttachments(normalized);
    if (initialSnapshotRef.current) {
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(initialSnapshotRef.current) as Record<string, unknown>;
      } catch (_err) {
        // Ignore malformed snapshot JSON
      }
      if (parsed) {
        parsed.attachments = normalized;
        initialSnapshotRef.current = JSON.stringify(parsed);
        autosaveSignatureRef.current = initialSnapshotRef.current;
      }
    }
  }, [fetchedAttachments]);

  useEffect(() => {
    if (!fetchedRelationsData) return;
    setRelations(mapRelationsResponse(fetchedRelationsData));
  }, [fetchedRelationsData]);

  const currentPayload = useMemo<ItemMutationInput>(
    () => ({
      title: title.trim(),
      content: description.trim(),
      description: description.trim(),
      columnId,
      relations,
      priority,
      dueDate: dueDate || null,
      startDate: startDate || null,
      milestoneId: milestoneId ?? null,
      labels,
      assigneeId: assigneeIds[0] ?? assigneeId ?? null,
      assigneeIds,
      completed,
      parentId: parentId ?? null,
      timeSpent: preservedTimeSpent,
    }),
    [
      title,
      description,
      columnId,
      relations,
      priority,
      dueDate,
      milestoneId,
      startDate,
      labels,
      assigneeId,
      assigneeIds,
      completed,
      parentId,
      preservedTimeSpent,
    ],
  );

  const textPayload = useMemo(
    () => ({
      title: title.trim(),
      content: description.trim(),
      description: description.trim(),
    }),
    [title, description],
  );

  const textSnapshot = useMemo(
    () => JSON.stringify({ title: textPayload.title, description: textPayload.description }),
    [textPayload.title, textPayload.description],
  );

  const hasUnsavedTextChanges = useMemo(
    () => (open ? textSnapshot !== initialSnapshotRef.current : false),
    [open, textSnapshot],
  );

  const safeSave = useCallback(
    (payload: ItemMutationInput, explicitItemId?: string) => {
      if (isContentReadOnly) return;
      const targetId = explicitItemId ?? (workItemId || undefined);
      if (!targetId && !payload.title?.trim()) return;
      onSave(payload, targetId);
    },
    [isContentReadOnly, workItemId, onSave],
  );

  const latestSaveContextRef = useRef({
    workItemId,
    isReadOnly: isContentReadOnly,
    hasUnsavedTextChanges,
    textPayload,
    textSnapshot,
  });
  useEffect(() => {
    latestSaveContextRef.current = {
      workItemId,
      isReadOnly: isContentReadOnly,
      hasUnsavedTextChanges,
      textPayload,
      textSnapshot,
    };
  }, [workItemId, isContentReadOnly, hasUnsavedTextChanges, textPayload, textSnapshot]);

  const markSnapshotSynced = useCallback((snapshot: string) => {
    initialSnapshotRef.current = snapshot;
    autosaveSignatureRef.current = snapshot;
  }, []);

  const flushPendingSave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const ctx = latestSaveContextRef.current;
    if (!ctx.workItemId || ctx.isReadOnly || !ctx.hasUnsavedTextChanges) return;
    if (ctx.textSnapshot === autosaveSignatureRef.current || !ctx.textPayload.title) return;
    autosaveSignatureRef.current = ctx.textSnapshot;
    initialSnapshotRef.current = ctx.textSnapshot;
    onSave(ctx.textPayload, ctx.workItemId);
  }, [onSave]);

  useEffect(() => {
    if (!open || isContentReadOnly || !workItemId) return;
    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true;
      return;
    }
    if (!hasUnsavedTextChanges || textSnapshot === autosaveSignatureRef.current) return;

    const activeId = workItemId;
    const timer = setTimeout(() => {
      autosaveTimerRef.current = null;
      if (!textPayload.title) return;
      autosaveSignatureRef.current = textSnapshot;
      initialSnapshotRef.current = textSnapshot;
      safeSave(textPayload, activeId);
    }, 400);
    autosaveTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (autosaveTimerRef.current === timer) autosaveTimerRef.current = null;
    };
  }, [
    open,
    hasUnsavedTextChanges,
    textPayload,
    textSnapshot,
    isContentReadOnly,
    safeSave,
    workItemId,
  ]);

  const handleClose = useCallback(() => {
    flushPendingSave();
    onOpenChange(false);
  }, [flushPendingSave, onOpenChange]);

  const handleNavigateToItem = useCallback(
    (targetItem: Item) => {
      if (!onSelectItem || !targetItem?.id || targetItem.id === workItemId) return;
      flushPendingSave();
      onSelectItem(targetItem);
    },
    [onSelectItem, workItemId, flushPendingSave],
  );

  return {
    title,
    setTitle,
    description,
    setDescription,
    columnId,
    setColumnId,
    relations,
    setRelations,
    priority,
    setPriority,
    dueDate,
    setDueDate,
    startDate,
    setStartDate,
    labels,
    setLabels,
    assigneeId,
    setAssigneeId,
    assigneeIds,
    setAssigneeIds,
    milestoneId,
    setMilestoneId,
    parentId,
    setParentId,
    subItems,
    setSubItems,
    attachments,
    setAttachments,
    attachmentsRef,
    titleTextareaRef,
    currentPayload,
    safeSave,
    markSnapshotSynced,
    flushPendingSave,
    handleClose,
    handleNavigateToItem,
  };
}
