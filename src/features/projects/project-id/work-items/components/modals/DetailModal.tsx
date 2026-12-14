'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { Progress } from '@/shared/components/ui/progress';
import { Textarea } from '@/shared/components/ui/textarea';
import {
  AlignLeft,
  Calendar,
  ListTodo,
  MoreHorizontal,
  Tag,
  Users,
  X,
  ArrowUpRight,
  Link2,
  Plus,
  Paperclip,
  Network,
  FileText,
  FlaskConical,
  BookOpen,
  Upload,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { cn } from '@/shared/lib/utils';

import type {
  Item,
  ItemMutationInput,
  Priority,
  Relation,
  SubItem,
  DetailModalProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  resolveColumnId,
  resolveStateId,
  ItemHelpers,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  useComments,
  useAddComment,
  useUpdateComment,
  useReactComment,
  useDeleteComment,
} from '@/features/projects/project-id/work-items/hooks/use-comment';
import {
  useCreateSubItem,
  useConvertSubItemToRoot,
  useSubItemNotification,
  useCopyItemText,
  useUpdateItem,
  useDeleteItem,
  useActivityLogs,
  useLabelsQuery,
} from '@/features/projects/project-id/work-items/hooks/use-work-item';
import {
  useItemAttachments,
  useInvalidateItemAttachments,
} from '@/features/projects/project-id/work-items/hooks/use-attachment';
import {
  useRelations,
  useAddRelationMutation,
  useRemoveRelationMutation,
} from '@/features/projects/project-id/work-items/hooks/use-relation';
import { useArchiveItem, useRestoreItem } from '@/features/projects/project-id/work-items/hooks/use-archive';

import { Activities } from './Activities';
import { Attachments, type AttachCenterData } from './Attachments';
import { DetailModalHeader } from './DetailModalHeader';
import { LinkedExperimentsSection } from './LinkedExperimentsSection';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { MemberPicker, AvatarStack } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { LabelPicker, LabelChip } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { RangeDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { PriorityIcon, PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { ParentPicker, ParentHierarchyIcon } from '@/features/projects/project-id/work-items/components/pickers/ParentPicker';
import { useMilestonesQuery } from '@/features/projects/project-id/milestones/hooks/use-milestones';
import { Relations } from './Relations';
import {
  EMPTY_ATTACHMENTS,
  normalizeAttachments,
  createAttachmentHandlers,
  buildActivityEntries,
  formatMetaDate,
  getTimeAgo,
} from '@/features/projects/project-id/work-items/utils/modal';

export type { DetailModalProps };

function autoResizeTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  if (el.scrollHeight > 0) {
    el.style.height = `${el.scrollHeight}px`;
  }
}

const pillBtnClass =
  'h-7 px-2.5 text-12 font-medium rounded-md border border-border bg-background hover:bg-muted text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring';

const inspectorBtnClass =
  'h-8 px-2.5 text-12 font-normal rounded-md bg-background hover:bg-muted text-foreground border border-border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-none outline-none focus-visible:ring-1 focus-visible:ring-ring';

export function DetailModal({
  open,
  onOpenChange,
  item: card,
  columns,
  project,
  members = [],
  availableItems: propAvailableItems,
  onSave,
  onDelete,
  onDuplicate,
  onRestore,
  onSelectItem,
  isReadOnly = false,
}: DetailModalProps) {
  const availableItems = useMemo(() => propAvailableItems ?? [], [propAvailableItems]);
  const { projectId: routeProjectId } = useParams() as { projectId?: string };
  const currentProjectId = routeProjectId || project?.id || card?.projectId;
  const { user: currentUser } = useAuth();
  const copyItemText = useCopyItemText();
  const convertSubItemToRoot = useConvertSubItemToRoot();
  const { notifySubItemAdded } = useSubItemNotification();
  const invalidateAttachments = useInvalidateItemAttachments();

  const firstColumnId = resolveStateId(columns[0]);

  // Core fields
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
  const [milestoneId, setMilestoneId] = useState<string | null>(
    card?.milestoneId ?? null,
  );
  const { data: milestonesData } = useMilestonesQuery(currentProjectId || '');
  const projectMilestones = milestonesData?.milestones ?? [];
  const [parentId, setParentId] = useState<string | null>(card?.parentId || null);
  const [commentText, setCommentText] = useState('');
  const [isAutosaving, setIsAutosaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const titleTextareaRef = useRef<HTMLTextAreaElement>(null);
  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const subItemInputRef = useRef<HTMLInputElement>(null);
  const triggerFileUploadRef = useRef<(() => void) | null>(null);

  const [subItems, setSubItems] = useState<SubItem[]>([]);
  const [newSubItemTitle, setNewSubItemTitle] = useState('');
  const [isAddingSubItem, setIsAddingSubItem] = useState(false);
  const [openRelationModal, setOpenRelationModal] = useState(false);
  const [attachDialogType, setAttachDialogType] = useState<'page' | 'paper' | 'link' | null>(null);

  const [completed, setCompleted] = useState(false);
  const [attachments, setAttachments] = useState<AttachCenterData>(EMPTY_ATTACHMENTS);
  const attachmentsRef = useRef<AttachCenterData>(EMPTY_ATTACHMENTS);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);
  const [commentCaretPosition, setCommentCaretPosition] = useState(0);

  const initialSnapshotRef = useRef('');
  const autosaveSignatureRef = useRef('');
  const autosaveReadyRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevOpenRef = useRef(false);
  const prevCardIdRef = useRef<string | null>(null);

  // Picker Popover States
  const [openStatePopover, setOpenStatePopover] = useState(false);
  const [openPriorityPopover, setOpenPriorityPopover] = useState(false);
  const [openMemberPopover, setOpenMemberPopover] = useState(false);
  const [openLabelPopover, setOpenLabelPopover] = useState(false);
  const [openDatePopover, setOpenDatePopover] = useState(false);
  const [openParentPopover, setOpenParentPopover] = useState(false);
  const [isExperimentPickerOpen, setIsExperimentPickerOpen] = useState(false);

  const workItemId = card?.id || null;
  const currentUserId = currentUser?.id || null;

  const { data: itemComments = [] } = useComments(open && workItemId ? workItemId : '');
  const {
    data: itemActivity = [],
    error: activityError,
    isLoading: activityLoading,
  } = useActivityLogs(open && workItemId ? workItemId : '');
  const { data: fetchedAttachments } = useItemAttachments(open && workItemId ? workItemId : '');
  const { data: fetchedRelationsData } = useRelations(open && workItemId ? workItemId : '');

  const createCommentMutation = useAddComment();
  const updateCommentMutation = useUpdateComment();
  const reactCommentMutation = useReactComment();
  const deleteCommentMutation = useDeleteComment();
  const createSubItemMutation = useCreateSubItem();
  const updateSubItemMutation = useUpdateItem();
  const deleteSubItemMutation = useDeleteItem();
  const addRelationMutation = useAddRelationMutation();
  const removeRelationMutation = useRemoveRelationMutation();
  const archiveItemMutation = useArchiveItem();
  const restoreItemMutation = useRestoreItem();

  const rawCard = card as
    | (Item & {
        archivedAt?: string | null;
        creator?: { name?: string };
        createdByName?: string;
        completedAt?: string;
        parentWorkItem?: Partial<Item> & { id?: string; title?: string; identifier?: string };
      })
    | null
    | undefined;

  const isArchived = Boolean(rawCard?.archivedAt);
  const isContentReadOnly = isReadOnly || isArchived;
  const canComment = Boolean(workItemId && !isContentReadOnly);
  const preservedTimeSpent = typeof card?.timeSpent === 'number' ? card.timeSpent : null;

  const authorName =
    rawCard?.author?.name ||
    rawCard?.creator?.name ||
    rawCard?.createdByName ||
    currentUser?.name ||
    'Member';
  const createdAtFormatted = formatMetaDate(rawCard?.createdAt);
  const updatedAtFormatted = formatMetaDate(rawCard?.updatedAt);
  const descriptionLastEdited = getTimeAgo(rawCard?.updatedAt || rawCard?.createdAt);

  const displayIdentifier = useMemo(
    () => card?.identifier || ItemHelpers.resolveIdentifier(card),
    [card],
  );

  const parentItem = useMemo<Item | null>(() => {
    if (!parentId) return null;
    const fromAvailable = availableItems.find((i) => i.id === parentId);
    if (fromAvailable) return fromAvailable;
    if (rawCard?.parentWorkItem && rawCard.parentWorkItem.id === parentId) {
      return rawCard.parentWorkItem as Item;
    }
    return null;
  }, [parentId, availableItems, rawCard]);

  const defaultUnstartedColumnId = useMemo(() => {
    if (!Array.isArray(columns) || columns.length === 0) return 'todo';
    const unstarted =
      columns.find((c) => c.group === 'unstarted' && c.isDefault) ||
      columns.find((c) => c.group === 'unstarted') ||
      columns.find((c) => c.isDefault) ||
      columns[0];
    return unstarted ? resolveColumnId(unstarted) : 'todo';
  }, [columns]);

  const defaultCompletedColumnId = useMemo(() => {
    if (!Array.isArray(columns) || columns.length === 0) return 'done';
    const doneCol =
      columns.find((c) => c.group === 'completed') ||
      columns[columns.length - 1];
    return doneCol ? resolveColumnId(doneCol) : 'done';
  }, [columns]);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevCardIdRef.current = null;
      return;
    }

    const currentId = card?.id || null;
    const isOpeningOrSwitchingCard =
      !prevOpenRef.current || currentId !== prevCardIdRef.current;

    if (!isOpeningOrSwitchingCard) {
      return;
    }

    prevOpenRef.current = true;
    prevCardIdRef.current = currentId;

    const effectiveAssigneeIds = card
      ? Array.isArray(card.assigneeIds) && card.assigneeIds.length > 0
        ? card.assigneeIds
        : Array.isArray(card.assignees) && card.assignees.length > 0
          ? card.assignees.map((a: { id?: string }) => a.id).filter((id): id is string => Boolean(id))
          : card.assigneeId
            ? [card.assigneeId]
            : card.assignee?.id
              ? [card.assignee.id]
              : []
      : [];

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

    setCommentText('');
    setCommentCaretPosition(0);
    setNewSubItemTitle('');
    setIsAddingSubItem(false);
    setOpenRelationModal(false);
    setAttachDialogType(null);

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
    if (Array.isArray(card.childWorkItems)) {
      setSubItems(card.childWorkItems);
    } else if (Array.isArray(card.subItems)) {
      setSubItems(card.subItems);
    }
    const currentSig = JSON.stringify({
      title: title.trim(),
      description: description.trim(),
    });
    if (currentSig === initialSnapshotRef.current) {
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
      const nextAssigneeIds =
        Array.isArray(card.assigneeIds) && card.assigneeIds.length > 0
          ? card.assigneeIds
          : Array.isArray(card.assignees) && card.assignees.length > 0
            ? card.assignees.map((a: { id?: string }) => a.id).filter((id): id is string => Boolean(id))
            : card.assigneeId
              ? [card.assigneeId]
              : card.assignee?.id
                ? [card.assignee.id]
                : [];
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
    }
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
    const rawList: Relation[] = Array.isArray(fetchedRelationsData)
      ? fetchedRelationsData
      : Array.isArray((fetchedRelationsData as { relations?: Relation[] }).relations)
        ? (fetchedRelationsData as { relations: Relation[] }).relations
        : [];
    const mappedRelations: Relation[] = rawList.map((r: Relation) => ({
      id: r.id,
      type: r.type,
      targetId: r.targetWorkItemId || r.targetId || r.targetWorkItem?.id,
      targetWorkItemId: r.targetWorkItemId || r.targetWorkItem?.id,
      targetTitle: r.targetWorkItem?.title || r.targetTitle,
      targetIdentifier: r.targetWorkItem?.identifier || r.targetIdentifier,
    }));
    setRelations(mappedRelations);
  }, [fetchedRelationsData]);

  const currentPayload = useMemo<ItemMutationInput>(() => {
    return {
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
    };
  }, [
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
  ]);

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

  const hasUnsavedTextChanges = useMemo(() => {
    if (!open) return false;
    return textSnapshot !== initialSnapshotRef.current;
  }, [open, textSnapshot]);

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

  const flushPendingSave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const ctx = latestSaveContextRef.current;
    if (!ctx.workItemId || ctx.isReadOnly || !ctx.hasUnsavedTextChanges) {
      return;
    }
    if (ctx.textSnapshot === autosaveSignatureRef.current || !ctx.textPayload.title) {
      return;
    }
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

    if (!hasUnsavedTextChanges || textSnapshot === autosaveSignatureRef.current) {
      return;
    }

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
      if (autosaveTimerRef.current === timer) {
        autosaveTimerRef.current = null;
      }
    };
  }, [open, hasUnsavedTextChanges, textPayload, textSnapshot, isContentReadOnly, safeSave, workItemId]);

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

  const handleArchiveItem = async () => {
    if (!workItemId || !currentProjectId) return;
    flushPendingSave();
    await archiveItemMutation.mutateAsync({ id: workItemId, projectId: currentProjectId });
    onOpenChange(false);
  };

  const handleRestoreItem = async () => {
    if (!workItemId) return;
    if (onRestore) {
      await onRestore();
    } else if (currentProjectId) {
      await restoreItemMutation.mutateAsync({ id: workItemId, projectId: currentProjectId });
    }
    onOpenChange(false);
  };

  const handleConvertSubItem = async (sub: SubItem, sIdx: number) => {
    if (!sub.id || String(sub.id).startsWith('sub_')) return;
    try {
      await convertSubItemToRoot.mutateAsync({
        id: sub.id,
        itemId: sub.id,
        workItemId: sub.id,
        projectId: currentProjectId,
      });
    } catch (_err) {
      // Mutation error toast is handled by useConvertSubItemToRoot
      return;
    }
    setSubItems((prev) => prev.filter((_, i) => i !== sIdx));
  };

  const handleColumnChange = (newColId: string) => {
    setColumnId(newColId);
    safeSave({ ...currentPayload, columnId: newColId });
  };

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    const origin = window.location.origin;
    const permalink = currentProjectId
      ? `${origin}/projects/${currentProjectId}/work-items?itemId=${displayIdentifier || card?.id || ''}`
      : window.location.href;
    copyItemText(permalink, 'Copied link to clipboard');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAddSubItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubItemTitle.trim()) return;
    const itemTitle = newSubItemTitle.trim();
    setNewSubItemTitle('');
    setIsAddingSubItem(false);

    if (workItemId) {
      let res: ({ subItem?: SubItem; workItem?: SubItem; item?: SubItem } & Partial<SubItem>) | null = null;
      try {
        res = (await createSubItemMutation.mutateAsync({
          id: workItemId,
          itemId: workItemId,
          workItemId,
          projectId: currentProjectId,
          title: itemTitle,
          columnId: defaultUnstartedColumnId,
        })) as { subItem?: SubItem; workItem?: SubItem; item?: SubItem } & Partial<SubItem>;
      } catch (_err) {
        // Mutation error toast is handled by useCreateSubItem
        return;
      }
      const created = (res?.subItem || res?.workItem || res?.item || res || {}) as Partial<SubItem>;
      const newSub: SubItem = {
        id: created.id || `sub_${Date.now()}`,
        title: created.title || itemTitle,
        identifier: created.identifier,
        columnId: created.columnId || defaultUnstartedColumnId,
        completed: created.completed || false,
        rank: created.rank || subItems.length,
        assigneeId: created.assigneeId || null,
        assignee: created.assignee || null,
        dueDate: created.dueDate || null,
      };
      setSubItems((prev) => [...prev, newSub]);
    } else {
      const newSub: SubItem = {
        id: `sub_${Date.now()}`,
        title: itemTitle,
        completed: false,
        columnId: defaultUnstartedColumnId,
        rank: subItems.length,
      };
      setSubItems((prev) => [...prev, newSub]);
      notifySubItemAdded();
    }
    requestAnimationFrame(() => subItemInputRef.current?.focus());
  };

  const updateAttachmentsAndSave = useCallback(
    (updater: (prev: AttachCenterData) => AttachCenterData) => {
      const updated = updater(attachmentsRef.current);
      attachmentsRef.current = updated;
      setAttachments(updated);
      const nextPayload = { ...currentPayload, attachments: updated };
      const nextSnap = ItemHelpers.createSnapshot(nextPayload);
      initialSnapshotRef.current = nextSnap;
      autosaveSignatureRef.current = nextSnap;
      safeSave(nextPayload, workItemId || undefined);
      if (workItemId) {
        invalidateAttachments(workItemId);
      }
    },
    [currentPayload, safeSave, workItemId, invalidateAttachments],
  );

  const {
    handleAttachPage,
    handleDetachPage,
    handleAttachPaper,
    handleDetachPaper,
    handleAttachFile,
    handleAttachFiles,
    handleDetachFile,
    handleAttachLink,
    handleDetachLink,
    handleRenameAttachment,
    handleRemoveAttachment,
  } = useMemo(
    () => createAttachmentHandlers(updateAttachmentsAndSave),
    [updateAttachmentsAndSave],
  );

  const handleSaveComment = (text: string) => {
    if (!workItemId || !text.trim()) return;
    createCommentMutation.mutate({ id: workItemId, itemId: workItemId, workItemId, content: text.trim() });
    setCommentText('');
  };

  const handleUpdateComment = (commentId: string, content: string) => {
    if (!workItemId || !content.trim()) return;
    updateCommentMutation.mutate({ id: workItemId, itemId: workItemId, workItemId, commentId, content: content.trim() });
  };

  const handleDeleteComment = (commentId: string) => {
    if (!workItemId) return;
    deleteCommentMutation.mutate({ id: workItemId, itemId: workItemId, workItemId, commentId });
  };

  const handleReactComment = (commentId: string, emoji: string) => {
    if (!workItemId) return;
    reactCommentMutation.mutate({ id: workItemId, itemId: workItemId, workItemId, commentId, emoji });
  };

  const doneSubItemsCount = useMemo(
    () =>
      subItems.filter((s: SubItem) =>
        Boolean(s.completed || s.stateGroup === 'completed' || s.state?.group === 'completed' || s.columnId === 'done'),
      ).length,
    [subItems],
  );

  const progressRollup = useMemo(() => {
    return ItemHelpers.calculateProgressRollup(subItems);
  }, [subItems]);

  const totalAttachmentsCount = useMemo(
    () => ItemHelpers.countAttachments(attachments),
    [attachments],
  );

  const visibleActivities = useMemo(
    () => buildActivityEntries(itemComments, itemActivity, currentUserId),
    [itemComments, itemActivity, currentUserId],
  );

  const { data: projectLabelsData } = useLabelsQuery(currentProjectId, 'work_item', {
    enabled: Boolean(currentProjectId) && open,
  });
  const resolvedLabels = useMemo(() => {
    const list = Array.isArray(projectLabelsData)
      ? projectLabelsData
      : (projectLabelsData as { labels?: Array<{ id: string; name: string; color?: string | null }> } | undefined)
          ?.labels ?? [];
    const byId = new Map(list.map((l) => [l.id, l]));
    return labels
      .map((entry: string | { id?: string; name?: string; color?: string | null }) => {
        if (typeof entry === 'string') return byId.get(entry) ?? null;
        return entry?.id ? (byId.get(entry.id) ?? entry) : null;
      })
      .filter((l): l is { id: string; name: string; color?: string | null } => Boolean(l && l.name));
  }, [projectLabelsData, labels]);

  const assignedMembers = useMemo(() => {
    if (assigneeIds.length === 0) return [];
    const byId = new Map<string, { id?: string; name?: string | null; email?: string | null; avatar?: string | null; image?: string | null }>();
    for (const m of members) {
      const candidate = m as {
        id?: string;
        userId?: string;
        name?: string | null;
        email?: string | null;
        avatar?: string | null;
        image?: string | null;
        user?: { id?: string; name?: string | null; email?: string | null; avatar?: string | null; image?: string | null };
      };
      const resolved = {
        id: candidate.userId || candidate.user?.id || candidate.id,
        name: candidate.name ?? candidate.user?.name ?? null,
        email: candidate.email ?? candidate.user?.email ?? null,
        avatar: candidate.avatar ?? candidate.user?.avatar ?? candidate.image ?? candidate.user?.image ?? null,
        image: candidate.image ?? candidate.user?.image ?? null,
      };
      if (candidate.id) byId.set(candidate.id, resolved);
      if (candidate.userId) byId.set(candidate.userId, resolved);
      if (candidate.user?.id) byId.set(candidate.user.id, resolved);
    }
    if (Array.isArray(card?.assignees)) {
      for (const a of card.assignees) {
        if (a?.id && !byId.has(a.id)) byId.set(a.id, a);
      }
    }
    if (card?.assignee && typeof card.assignee === 'object' && card.assignee.id && !byId.has(card.assignee.id)) {
      byId.set(card.assignee.id, card.assignee);
    }
    return assigneeIds
      .map((id) => byId.get(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
  }, [assigneeIds, members, card?.assignees, card?.assignee]);

  const formattedDateRange = useMemo(() => {
    if (!startDate && !dueDate) return '';
    return (
      ItemHelpers.formatDateRange(startDate, dueDate) ||
      ItemHelpers.formatDate(startDate || dueDate) ||
      ''
    );
  }, [startDate, dueDate]);

  const showSubItemsCard = subItems.length > 0 || isAddingSubItem;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleClose();
        } else {
          onOpenChange(true);
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[92vw] max-w-[calc(100vw-1.5rem)] sm:max-w-[1080px] h-auto max-h-[88dvh] sm:max-h-[85dvh] p-0 gap-0 rounded-lg border border-border overflow-hidden bg-background flex flex-col shadow-raised-200"
      >
        <DialogTitle className="sr-only">{title || 'Work item details'}</DialogTitle>
        <DialogDescription className="sr-only">
          Edit work item title, description, properties, sub-items, relations, attachments, and activity
        </DialogDescription>

        <DetailModalHeader
          columns={columns}
          columnId={columnId}
          onColumnChange={handleColumnChange}
          isArchived={isArchived}
          isAutosaving={isAutosaving}
          copiedLink={copiedLink}
          onCopyLink={handleCopyLink}
          isReadOnly={isReadOnly}
          onDuplicate={onDuplicate}
          canArchive={Boolean(!isReadOnly && workItemId)}
          onArchiveItem={handleArchiveItem}
          onRestoreItem={handleRestoreItem}
          onDelete={onDelete}
          onClose={handleClose}
        />

        {/* Two-Pane Body: Left Workspace Stream + Right Properties Inspector */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-border overflow-y-auto lg:overflow-hidden">
          {/* LEFT WORKSPACE STREAM */}
          <div className="shrink-0 lg:shrink lg:flex-1 min-w-0 lg:overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 bg-background">
            {/* Tier 1: Title */}
            <Textarea
              ref={titleTextareaRef}
              rows={1}
              value={title}
              maxLength={255}
              onChange={(e) => {
                setTitle(e.target.value);
                autoResizeTextarea(e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  descriptionTextareaRef.current?.focus();
                }
              }}
              placeholder="Work item title"
              aria-label="Work item title"
              disabled={isContentReadOnly}
              className="w-full min-h-0 resize-none overflow-hidden rounded-md border border-transparent hover:border-border focus:border-border bg-transparent focus:bg-background px-2.5 py-1.5 -mx-2.5 text-16 sm:text-18 font-semibold leading-snug text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring tracking-tight transition-colors disabled:opacity-100 disabled:cursor-default disabled:hover:border-transparent"
            />

            {/* Tier 2: Single Fixed Action Bar (+ Add first, then primary actions) */}
            {!isContentReadOnly && (
              <div className="flex items-center flex-wrap gap-1.5">
                <div className="relative inline-flex items-center">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className={pillBtnClass}>
                        <Plus className="size-3.5 shrink-0 text-muted-foreground" />
                        <span>Add</span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="w-44 rounded-md border border-border p-1 bg-popover shadow-overlay z-110"
                    >
                      <DropdownMenuItem
                        onSelect={() => requestAnimationFrame(() => setOpenPriorityPopover(true))}
                        className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                      >
                        <PriorityIcon priority={priority} className="mr-2 size-3.5 shrink-0" />
                        <span>Priority</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setOpenRelationModal(true)}
                        className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                      >
                        <Network className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                        <span>Relation</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => requestAnimationFrame(() => setOpenParentPopover(true))}
                        className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                      >
                        <ParentHierarchyIcon className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                        <span>Parent</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {(!priority || priority === 'none') && (
                    <PriorityPicker
                      open={openPriorityPopover}
                      onOpenChange={setOpenPriorityPopover}
                      priority={priority}
                      setPriority={(p) => {
                        setPriority(p);
                        safeSave({ ...currentPayload, priority: p });
                      }}
                      actionBtnClass="size-0 p-0 border-0 overflow-hidden pointer-events-none"
                    />
                  )}

                  {!parentId && (
                    <ParentPicker
                      open={openParentPopover}
                      currentItemId={workItemId}
                      onOpenChange={setOpenParentPopover}
                      parentId={parentId}
                      setParentId={(pId) => {
                        setParentId(pId);
                        safeSave({ ...currentPayload, parentId: pId ?? null }, workItemId || undefined);
                      }}
                      items={availableItems}
                      isReadOnly={isReadOnly}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        className="size-0 p-0 border-0 overflow-hidden pointer-events-none"
                      />
                    </ParentPicker>
                  )}
                </div>

                <MemberPicker
                  open={openMemberPopover}
                  onOpenChange={setOpenMemberPopover}
                  assigneeId={assigneeId}
                  setAssigneeId={(id) => {
                    setAssigneeId(id);
                    safeSave({ ...currentPayload, assigneeId: id });
                  }}
                  assigneeIds={assigneeIds}
                  setAssigneeIds={(ids) => {
                    setAssigneeIds(ids);
                    setAssigneeId(ids[0] ?? null);
                    safeSave({
                      ...currentPayload,
                      assigneeIds: ids,
                      assigneeId: ids[0] ?? null,
                    });
                  }}
                  isMulti={true}
                  members={members}
                  isReadOnly={isReadOnly}
                >
                  <button type="button" className={pillBtnClass}>
                    <Users className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>Members</span>
                  </button>
                </MemberPicker>

                <LabelPicker
                  open={openLabelPopover}
                  onOpenChange={setOpenLabelPopover}
                  labels={labels}
                  setLabels={(l) => {
                    const updated = typeof l === 'function' ? l(labels) : l;
                    setLabels(updated);
                    safeSave({ ...currentPayload, labels: updated });
                  }}
                  isReadOnly={isReadOnly}
                >
                  <button type="button" className={pillBtnClass}>
                    <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>Labels</span>
                  </button>
                </LabelPicker>

                <RangeDatePicker
                  open={openDatePopover}
                  onOpenChange={setOpenDatePopover}
                  startDate={startDate}
                  dueDate={dueDate}
                  onApplyDates={({ startDate: nextStart, dueDate: nextDue }) => {
                    setStartDate(nextStart || '');
                    setDueDate(nextDue || '');
                    safeSave({
                      ...currentPayload,
                      startDate: nextStart || null,
                      dueDate: nextDue || null,
                    });
                  }}
                  isReadOnly={isReadOnly}
                >
                  <button type="button" className={pillBtnClass}>
                    <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>Dates</span>
                  </button>
                </RangeDatePicker>

                <button
                  type="button"
                  onClick={() => {
                    setIsAddingSubItem(true);
                    requestAnimationFrame(() => subItemInputRef.current?.focus());
                  }}
                  className={pillBtnClass}
                >
                  <ListTodo className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>Checklist</span>
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className={pillBtnClass}>
                      <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>Attach</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-48 rounded-md border border-border p-1 bg-popover shadow-overlay z-110"
                  >
                    <DropdownMenuItem
                      onSelect={() => triggerFileUploadRef.current?.()}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Upload className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Upload from device</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('link')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Link2 className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Paste link</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('page')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <FileText className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>From Pages</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('paper')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <BookOpen className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>From Library</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {Boolean(currentProjectId && workItemId) && (
                  <button
                    type="button"
                    onClick={() => setIsExperimentPickerOpen(true)}
                    className={pillBtnClass}
                  >
                    <FlaskConical className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>Experiment</span>
                  </button>
                )}
              </div>
            )}

            {/* Tier 3: Canonical Metadata Row — fixed order: 1. Members -> 2. Dates -> 3. Priority -> 4. Labels -> 5. Parent */}
            {(assignedMembers.length > 0 ||
              Boolean(startDate || dueDate) ||
              (priority && priority !== 'none') ||
              resolvedLabels.length > 0 ||
              Boolean(parentId)) && (
            <div className="flex flex-wrap items-start gap-x-5 gap-y-3 pt-1">
              {/* 1. Members */}
              {assignedMembers.length > 0 && (
                <div className="space-y-1">
                  <div className="text-11 font-medium text-muted-foreground">Members</div>
                  <div className="flex items-center gap-1.5 min-h-7">
                    <AvatarStack users={assignedMembers} max={5} size="md" />
                    {!isContentReadOnly && (
                      <button
                        type="button"
                        aria-label="Edit members"
                        onClick={() => setOpenMemberPopover(true)}
                        className="size-6 rounded-full border border-border bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Plus className="size-3.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 2. Dates */}
              {(startDate || dueDate) && (
                <div className="space-y-1">
                  <div className="text-11 font-medium text-muted-foreground">Dates</div>
                  <button
                    type="button"
                    disabled={isContentReadOnly}
                    onClick={() => !isContentReadOnly && setOpenDatePopover(true)}
                    className={cn(
                      pillBtnClass,
                      isContentReadOnly && 'cursor-default hover:bg-background',
                    )}
                  >
                    <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="tabular-nums">{formattedDateRange}</span>
                  </button>
                </div>
              )}

              {/* 3. Priority (only when set != none; Status already lives in the modal header) */}
              {priority && priority !== 'none' && (
                <div className="space-y-1">
                  <div className="text-11 font-medium text-muted-foreground">Priority</div>
                  <PriorityPicker
                    open={openPriorityPopover}
                    onOpenChange={setOpenPriorityPopover}
                    priority={priority}
                    isReadOnly={isContentReadOnly}
                    setPriority={(p) => {
                      setPriority(p);
                      safeSave({ ...currentPayload, priority: p });
                    }}
                    actionBtnClass={cn(
                      pillBtnClass,
                      isContentReadOnly && 'cursor-default hover:bg-background',
                    )}
                  />
                </div>
              )}

              {/* 4. Labels */}
              {resolvedLabels.length > 0 && (
                <div className="space-y-1">
                  <div className="text-11 font-medium text-muted-foreground">Labels</div>
                  <div className="flex items-center flex-wrap gap-1 min-h-7">
                    {resolvedLabels.map((lbl) => (
                      <button
                        key={lbl.id}
                        type="button"
                        disabled={isContentReadOnly}
                        onClick={() => setOpenLabelPopover(true)}
                        aria-label={`Edit label ${lbl.name}`}
                        className="inline-flex rounded-sm cursor-pointer disabled:cursor-default outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <LabelChip name={lbl.name} color={lbl.color} size="md" />
                      </button>
                    ))}
                    {!isContentReadOnly && (
                      <button
                        type="button"
                        aria-label="Edit labels"
                        onClick={() => setOpenLabelPopover(true)}
                        className="size-6 rounded-sm border border-border bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Plus className="size-3.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Parent */}
              {parentId && (
                <div className="space-y-1">
                  <div className="text-11 font-medium text-muted-foreground">Parent</div>
                  <ParentPicker
                    open={openParentPopover}
                    currentItemId={workItemId}
                    onOpenChange={setOpenParentPopover}
                    parentId={parentId}
                    setParentId={(pId) => {
                      setParentId(pId);
                      safeSave({ ...currentPayload, parentId: pId ?? null }, workItemId || undefined);
                    }}
                    items={availableItems}
                    isReadOnly={isContentReadOnly}
                  >
                    <button
                      type="button"
                      disabled={isContentReadOnly}
                      className={cn(
                        pillBtnClass,
                        isContentReadOnly && 'cursor-default hover:bg-background',
                      )}
                    >
                      <ParentHierarchyIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate max-w-[160px]">
                        {parentItem ? parentItem.identifier || parentItem.title : 'Parent item'}
                      </span>
                    </button>
                  </ParentPicker>
                </div>
              )}
            </div>
            )}

            {/* Tier 4: Description */}
            <div className="space-y-2">
              <div className="text-13 font-medium text-foreground">
                Description
              </div>
              <Textarea
                ref={descriptionTextareaRef}
                value={description}
                aria-label="Work item description"
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isContentReadOnly ? 'No description provided.' : 'Add a more detailed description...'}
                disabled={isContentReadOnly}
                rows={4}
                className="w-full resize-none rounded-md border border-border bg-background hover:border-foreground/25 focus:border-ring focus:bg-background p-3 text-13 text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring leading-relaxed min-h-[96px] transition-colors disabled:opacity-100 disabled:cursor-default disabled:hover:border-border"
              />
            </div>

            {/* 3. Linked Work Sections (Progressive Disclosure: rendered ONLY when populated or adding) */}
            {showSubItemsCard && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-13 font-medium text-foreground">Checklist</span>
                    {subItems.length > 0 && (
                      <>
                        <span className="text-11 font-mono text-muted-foreground tabular-nums">
                          {doneSubItemsCount}/{subItems.length}
                        </span>
                        <Progress value={progressRollup} className="h-1 w-16 hidden sm:block" />
                      </>
                    )}
                  </div>

                  {!isContentReadOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Add checklist item"
                      onClick={() => {
                        setIsAddingSubItem((prev) => {
                          const next = !prev;
                          if (next) {
                            requestAnimationFrame(() => subItemInputRef.current?.focus());
                          } else {
                            setNewSubItemTitle('');
                          }
                          return next;
                        });
                      }}
                      className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <Plus className="size-3.5 shrink-0" />
                    </Button>
                  )}
                </div>

                {subItems.length > 0 && (
                  <div className="divide-y divide-border/50">
                    {subItems.map((sub: SubItem, sIdx: number) => {
                      const isSubDone = Boolean(
                        sub.completed ||
                          sub.stateGroup === 'completed' ||
                          sub.state?.group === 'completed' ||
                          sub.columnId === 'done',
                      );
                      const isSubCancelled = Boolean(
                        sub.columnId === 'cancelled' ||
                          sub.stateGroup === 'cancelled' ||
                          sub.state?.group === 'cancelled',
                      );
                      const isPersistedSub = Boolean(sub.id && !String(sub.id).startsWith('sub_'));
                      const canOpenSub = Boolean(onSelectItem && isPersistedSub);

                      const handleOpenSub = () => {
                        if (!canOpenSub) return;
                        const resolvedTarget =
                          availableItems.find((i) => i.id === sub.id) ||
                          ({
                            ...sub,
                            id: sub.id,
                            title: sub.title,
                            columnId: sub.columnId || defaultUnstartedColumnId,
                            projectId: currentProjectId,
                          } as Item);
                        handleNavigateToItem(resolvedTarget);
                      };

                      return (
                        <div
                          key={sub.id || sIdx}
                          className="flex items-center justify-between gap-2 px-2 h-8 rounded text-xs hover:bg-muted/50 transition-colors group"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <Checkbox
                              checked={isSubDone}
                              disabled={isContentReadOnly}
                              onCheckedChange={(checked) => {
                                const nextCompleted = Boolean(checked);
                                const nextColumnId = nextCompleted
                                  ? defaultCompletedColumnId
                                  : defaultUnstartedColumnId;
                                const updated = subItems.map((s, i) =>
                                  i === sIdx
                                    ? { ...s, completed: nextCompleted, columnId: nextColumnId }
                                    : s,
                                );
                                setSubItems(updated);
                                if (isPersistedSub) {
                                  updateSubItemMutation.mutate({
                                    id: sub.id,
                                    projectId: currentProjectId,
                                    completed: nextCompleted,
                                    columnId: nextColumnId,
                                  });
                                }
                              }}
                              aria-label={`Mark sub-item ${sub.title || 'untitled'} as ${
                                isSubDone ? 'incomplete' : 'complete'
                              }`}
                              className="size-4 rounded-sm border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=checked]:text-primary-foreground cursor-pointer shrink-0"
                            />

                            {sub.identifier && (
                              <span className="font-mono text-11 text-muted-foreground shrink-0 tabular-nums">
                                {sub.identifier}
                              </span>
                            )}

                            {canOpenSub ? (
                              <button
                                type="button"
                                onClick={handleOpenSub}
                                className={cn(
                                  'text-13 truncate text-left hover:underline decoration-border underline-offset-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs',
                                  isSubCancelled || isSubDone
                                    ? 'text-muted-foreground'
                                    : 'text-foreground',
                                )}
                              >
                                {sub.title}
                              </button>
                            ) : (
                              <span
                                className={cn(
                                  'text-13 truncate',
                                  isSubCancelled || isSubDone
                                    ? 'text-muted-foreground'
                                    : 'text-foreground',
                                )}
                              >
                                {sub.title}
                              </span>
                            )}
                          </div>

                          {!isContentReadOnly && (
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = subItems.filter((_, i) => i !== sIdx);
                                  setSubItems(updated);
                                  if (isPersistedSub) {
                                    deleteSubItemMutation.mutate({
                                      id: sub.id,
                                      projectId: currentProjectId,
                                    });
                                  }
                                }}
                                className="relative inline-flex size-6 items-center justify-center text-muted-foreground hover:text-destructive cursor-pointer transition-colors rounded-md hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                                aria-label={`Delete sub-item ${sub.title}`}
                              >
                                <X className="size-3.5 shrink-0" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isContentReadOnly && isAddingSubItem && (
                  <form
                    onSubmit={handleAddSubItem}
                    className="flex items-center gap-1.5"
                  >
                    <Input
                      ref={subItemInputRef}
                      id="sub-item-quick-input"
                      value={newSubItemTitle}
                      onChange={(e) => setNewSubItemTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setNewSubItemTitle('');
                          setIsAddingSubItem(false);
                        }
                      }}
                      placeholder="Checklist item title..."
                      className="h-8 text-13 bg-background border-border shadow-none px-2.5 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!newSubItemTitle.trim()}
                      className="h-8 text-12 px-3 bg-primary text-primary-foreground hover:bg-primary-hover shadow-none shrink-0"
                    >
                      Add
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Close sub-item input"
                      title="Close"
                      onClick={() => {
                        setNewSubItemTitle('');
                        setIsAddingSubItem(false);
                      }}
                      className="size-8 text-muted-foreground hover:text-foreground hover:bg-muted shadow-none shrink-0"
                    >
                      <X className="size-3.5 shrink-0" />
                    </Button>
                  </form>
                )}
              </div>
            )}

            <Relations
              relations={relations}
              currentItemId={workItemId || undefined}
              availableItems={availableItems}
              columns={columns}
              openModal={openRelationModal}
              onOpenModalChange={setOpenRelationModal}
              hideWhenEmpty={true}
              onSelectItem={handleNavigateToItem}
              onAddRelation={(newRel) => {
                const prevRelations = relations;
                const updated = [...relations, newRel];
                setRelations(updated);
                const target = newRel.targetId || newRel.targetWorkItemId;
                if (workItemId && target) {
                  addRelationMutation.mutate(
                    {
                      id: workItemId,
                      itemId: workItemId,
                      workItemId,
                      type: newRel.type,
                      targetId: target,
                      targetWorkItemId: target,
                    },
                    {
                      onError: () => setRelations(prevRelations),
                    },
                  );
                } else {
                  safeSave({ ...currentPayload, relations: updated });
                }
              }}
              onRemoveRelation={(relId, targetItemId) => {
                const prevRelations = relations;
                const updated = relations.filter((r) => r.id !== relId);
                setRelations(updated);
                if (workItemId) {
                  removeRelationMutation.mutate(
                    {
                      id: workItemId,
                      itemId: workItemId,
                      workItemId,
                      relationId: relId,
                      targetId: targetItemId,
                      targetWorkItemId: targetItemId,
                    },
                    {
                      onError: () => setRelations(prevRelations),
                    },
                  );
                } else {
                  safeSave({ ...currentPayload, relations: updated });
                }
              }}
              isReadOnly={isContentReadOnly}
            />

            <Attachments
              attachments={attachments}
              itemId={workItemId || undefined}
              projectId={currentProjectId}
              hideWhenEmpty={true}
              openDialogType={attachDialogType}
              onOpenDialogTypeChange={setAttachDialogType}
              triggerFileUploadRef={triggerFileUploadRef}
              onRenameAttachment={handleRenameAttachment}
              onRemoveAttachment={handleRemoveAttachment}
              onAttachPage={handleAttachPage}
              onDetachPage={handleDetachPage}
              onAttachPaper={handleAttachPaper}
              onDetachPaper={handleDetachPaper}
              onAttachFile={handleAttachFile}
              onAttachFiles={handleAttachFiles}
              onDetachFile={handleDetachFile}
              onAttachLink={handleAttachLink}
              onDetachLink={handleDetachLink}
              isReadOnly={isContentReadOnly}
            />

            <LinkedExperimentsSection
              projectId={currentProjectId}
              itemId={workItemId}
              isReadOnly={isContentReadOnly}
              onNavigate={handleClose}
              pickerOpen={isExperimentPickerOpen}
              onPickerOpenChange={setIsExperimentPickerOpen}
            />
          </div>

          {/* RIGHT COLUMN: Comments & Activity Sidebar */}
          <aside className="w-full lg:w-[380px] xl:w-[412px] shrink-0 bg-muted/15 lg:overflow-y-auto p-4 sm:p-5">
            <Activities
              commentText={commentText}
              setCommentText={setCommentText}
              commentTextareaRef={commentTextareaRef}
              onSaveComment={handleSaveComment}
              onUpdateComment={handleUpdateComment}
              onDeleteComment={handleDeleteComment}
              onReactComment={handleReactComment}
              attachmentLinks={(attachments.files || []).map((item) => ({
                name: item.name,
                url: item.url,
              }))}
              commentCaretPosition={commentCaretPosition}
              onCommentCaretChange={setCommentCaretPosition}
              canComment={canComment}
              isSavingComment={createCommentMutation.isPending}
              isUpdatingComment={updateCommentMutation.isPending}
              activityLoading={activityLoading}
              activityError={Boolean(activityError)}
              activities={visibleActivities}
              isReadOnly={isContentReadOnly}
            />
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DetailModal;
