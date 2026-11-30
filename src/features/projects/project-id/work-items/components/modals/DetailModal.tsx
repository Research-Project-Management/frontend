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
  MoreHorizontal,
  X,
  Copy,
  Trash2,
  UserMinus,
  UserPlus,
  GitBranch,
  Check,
  ArrowUpRight,
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Flag,
  Link2,
  Loader2,
  Plus,
  Paperclip,
  ListTree,
  Network,
  FileText,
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
  useSubscribeItemMutation,
  useUnsubscribeItemMutation,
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
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { MemberPicker } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { LabelPicker, LabelChip } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { SingleDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { ParentPicker } from '@/features/projects/project-id/work-items/components/pickers/ParentPicker';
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
  const [copiedIdentifier, setCopiedIdentifier] = useState(false);
  const [copiedGit, setCopiedGit] = useState(false);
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
  const [openStartDatePopover, setOpenStartDatePopover] = useState(false);
  const [openDueDatePopover, setOpenDueDatePopover] = useState(false);
  const [openParentPopover, setOpenParentPopover] = useState(false);

  const workItemId = card?.id || null;
  const currentUserId = currentUser?.id || null;
  const isCurrentUserAssignee = Boolean(
    currentUserId && (assigneeId === currentUserId || assigneeIds.includes(currentUserId)),
  );
  const canComment = Boolean(workItemId);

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
  const subscribeMutation = useSubscribeItemMutation();
  const unsubscribeMutation = useUnsubscribeItemMutation();

  const rawCard = card as
    | (Item & {
        archivedAt?: string | null;
        creator?: { name?: string };
        createdByName?: string;
        subscribers?: string[];
        completedAt?: string;
        parentWorkItem?: Partial<Item> & { id?: string; title?: string; identifier?: string };
      })
    | null
    | undefined;

  const isArchived = Boolean(rawCard?.archivedAt);
  const preservedTimeSpent = typeof card?.timeSpent === 'number' ? card.timeSpent : null;

  const subscriberList = useMemo(() => {
    const raw = rawCard?.subscriberIds || rawCard?.subscribers;
    return Array.isArray(raw) ? raw : [];
  }, [rawCard]);
  const isSubscribed = Boolean(currentUserId && subscriberList.includes(currentUserId));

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

    initialSnapshotRef.current = ItemHelpers.createSnapshot({
      title: card?.title || '',
      content: card?.description || card?.content || '',
      columnId: card?.columnId || firstColumnId,
      relations: card?.relations || [],
      priority: card?.priority || 'none',
      dueDate: card?.dueDate || '',
      startDate: card?.startDate || '',
      labels: Array.isArray(card?.labels)
        ? ItemHelpers.uniqueLabels(
            card.labels as (string | { id?: string; name?: string; color?: string; [key: string]: unknown })[],
          )
        : [],
      assigneeId: effectiveAssigneeIds[0] ?? null,
      assigneeIds: effectiveAssigneeIds,
      parentId: card?.parentId ?? null,
      completed: card?.completed || false,
      attachments: normalizeAttachments(card?.attachments),
      timeSpent: preservedTimeSpent,
    });
    autosaveSignatureRef.current = initialSnapshotRef.current;
    autosaveReadyRef.current = false;
  }, [open, card, firstColumnId, preservedTimeSpent]);

  useEffect(() => {
    if (!open || !card || card.id !== prevCardIdRef.current) return;
    if (Array.isArray(card.childWorkItems)) {
      setSubItems(card.childWorkItems);
    }
  }, [open, card]);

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
      attachments,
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
    attachments,
    parentId,
    preservedTimeSpent,
  ]);

  const hasUnsavedChanges = useMemo(() => {
    if (!open) return false;
    return ItemHelpers.createSnapshot(currentPayload) !== initialSnapshotRef.current;
  }, [open, currentPayload]);

  const safeSave = useCallback(
    (payload: ItemMutationInput, explicitItemId?: string) => {
      if (isReadOnly) return;
      const targetId = explicitItemId ?? (workItemId || undefined);
      if (!targetId && !payload.title?.trim()) return;
      onSave(payload, targetId);
    },
    [isReadOnly, workItemId, onSave],
  );

  const latestSaveContextRef = useRef({
    workItemId,
    isReadOnly,
    hasUnsavedChanges,
    currentPayload,
  });
  useEffect(() => {
    latestSaveContextRef.current = {
      workItemId,
      isReadOnly,
      hasUnsavedChanges,
      currentPayload,
    };
  }, [workItemId, isReadOnly, hasUnsavedChanges, currentPayload]);

  const flushPendingSave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const ctx = latestSaveContextRef.current;
    if (!ctx.workItemId || ctx.isReadOnly || !ctx.hasUnsavedChanges) {
      setIsAutosaving(false);
      return;
    }
    const payloadSnapshot = ItemHelpers.createSnapshot(ctx.currentPayload);
    if (payloadSnapshot === autosaveSignatureRef.current || !ctx.currentPayload.title?.trim()) {
      setIsAutosaving(false);
      return;
    }
    autosaveSignatureRef.current = payloadSnapshot;
    initialSnapshotRef.current = payloadSnapshot;
    const { relations: _relations, attachments: _attachments, ...fieldPayload } = ctx.currentPayload;
    onSave(fieldPayload, ctx.workItemId);
    setIsAutosaving(false);
  }, [onSave]);

  useEffect(() => {
    if (!open || isReadOnly || !workItemId) return;

    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true;
      return;
    }

    if (!hasUnsavedChanges) {
      setIsAutosaving(false);
      return;
    }

    const payloadSnapshot = ItemHelpers.createSnapshot(currentPayload);
    if (payloadSnapshot === autosaveSignatureRef.current) {
      setIsAutosaving(false);
      return;
    }

    setIsAutosaving(true);
    const activeId = workItemId;
    const timer = setTimeout(() => {
      autosaveTimerRef.current = null;
      if (!currentPayload.title?.trim()) {
        setIsAutosaving(false);
        return;
      }
      autosaveSignatureRef.current = payloadSnapshot;
      initialSnapshotRef.current = payloadSnapshot;
      const { relations: _relations, attachments: _attachments, ...fieldPayload } = currentPayload;
      safeSave(fieldPayload, activeId);
      setIsAutosaving(false);
    }, 400);
    autosaveTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (autosaveTimerRef.current === timer) {
        autosaveTimerRef.current = null;
      }
    };
  }, [open, hasUnsavedChanges, currentPayload, isReadOnly, safeSave, workItemId]);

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

  const handleToggleSubscribe = async () => {
    if (!workItemId || !currentProjectId || !currentUserId) return;
    if (isSubscribed) {
      await unsubscribeMutation.mutateAsync({ projectId: currentProjectId, workItemId });
    } else {
      await subscribeMutation.mutateAsync({ projectId: currentProjectId, workItemId });
    }
  };

  const handleArchiveItem = async () => {
    if (!workItemId) return;
    flushPendingSave();
    await archiveItemMutation.mutateAsync(workItemId);
    onOpenChange(false);
  };

  const handleRestoreItem = async () => {
    if (!workItemId) return;
    await restoreItemMutation.mutateAsync(workItemId);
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

  const handleJoinItem = () => {
    if (!currentUserId || isReadOnly) return;
    const nextIds = Array.from(new Set([...assigneeIds, currentUserId]));
    setAssigneeIds(nextIds);
    setAssigneeId(currentUserId);
    safeSave({ ...currentPayload, assigneeIds: nextIds, assigneeId: currentUserId });
  };

  const handleLeaveItem = () => {
    if (!isCurrentUserAssignee || isReadOnly) return;
    const nextIds = assigneeIds.filter((id) => id !== currentUserId);
    setAssigneeIds(nextIds);
    setAssigneeId(nextIds[0] ?? null);
    safeSave({ ...currentPayload, assigneeIds: nextIds, assigneeId: nextIds[0] ?? null });
  };

  const handleCopyIdentifier = () => {
    if (!displayIdentifier) return;
    copyItemText(displayIdentifier, `Copied identifier: ${displayIdentifier}`);
    setCopiedIdentifier(true);
    setTimeout(() => setCopiedIdentifier(false), 2000);
  };

  const handleCopyGitBranch = () => {
    const branchName = ItemHelpers.formatGitBranch({
      title: title || card?.title,
      identifier: displayIdentifier || undefined,
    });
    copyItemText(branchName, `Copied git branch: ${branchName}`);
    setCopiedGit(true);
    setTimeout(() => setCopiedGit(false), 2000);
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
        className="w-[calc(100vw-1.5rem)] sm:w-[94vw] max-w-[calc(100vw-1.5rem)] sm:max-w-[1100px] h-[90dvh] sm:h-[min(86dvh,820px)] p-0 gap-0 rounded-md border border-border overflow-hidden bg-background flex flex-col shadow-raised-200"
      >
        <DialogTitle className="sr-only">{title || 'Work item details'}</DialogTitle>
        <DialogDescription className="sr-only">
          Edit work item title, description, properties, sub-items, relations, attachments, and activity
        </DialogDescription>

        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 h-12 border-b border-border bg-background shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
            {project?.name && (
              <>
                <span className="truncate max-w-[96px] sm:max-w-[160px] text-12 text-muted-foreground select-none">
                  {project.name}
                </span>
                <span className="text-12 text-muted-foreground/50 select-none shrink-0">/</span>
              </>
            )}

            {parentItem && (
              <>
                <button
                  type="button"
                  onClick={() => handleNavigateToItem(parentItem)}
                  disabled={!onSelectItem}
                  title={`Open parent: ${parentItem.title || ''}`}
                  className={cn(
                    'truncate max-w-[96px] sm:max-w-[150px] px-1.5 py-0.5 rounded font-mono text-11 text-muted-foreground transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    onSelectItem && 'hover:text-foreground hover:bg-muted cursor-pointer',
                  )}
                >
                  {parentItem.identifier || ItemHelpers.resolveIdentifier(parentItem) || parentItem.title}
                </button>
                <span className="text-12 text-muted-foreground/50 select-none shrink-0">/</span>
              </>
            )}

            {displayIdentifier && (
              <button
                type="button"
                onClick={handleCopyIdentifier}
                title="Copy identifier"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-muted/60 hover:bg-muted font-mono text-11 font-medium text-foreground transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span>{displayIdentifier}</span>
                {copiedIdentifier && <Check className="size-3 text-foreground shrink-0" />}
              </button>
            )}

            {isArchived && (
              <span className="px-1.5 py-0.5 rounded-sm text-10 font-medium bg-muted text-muted-foreground border border-border shrink-0">
                Archived
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isAutosaving && (
              <span className="inline-flex items-center gap-1 px-2 text-11 text-muted-foreground select-none">
                <Loader2 className="size-3 animate-spin shrink-0" />
                <span className="hidden sm:inline">Saving...</span>
              </span>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none shrink-0 focus-visible:ring-1 focus-visible:ring-ring"
                  aria-label="More actions"
                >
                  <MoreHorizontal className="size-4 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-md border border-border p-1 z-100 bg-popover shadow-overlay">
                <DropdownMenuItem
                  onClick={handleCopyLink}
                  className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="mr-2 size-3.5 shrink-0 text-foreground" />
                  ) : (
                    <Link2 className="mr-2 size-3.5 shrink-0 text-foreground" />
                  )}
                  <span>{copiedLink ? 'Copied link!' : 'Copy link'}</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={handleCopyGitBranch}
                  className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                >
                  {copiedGit ? (
                    <Check className="mr-2 size-3.5 shrink-0 text-foreground" />
                  ) : (
                    <GitBranch className="mr-2 size-3.5 shrink-0 text-foreground" />
                  )}
                  <span>{copiedGit ? 'Copied branch!' : 'Copy git branch'}</span>
                </DropdownMenuItem>

                {workItemId && currentProjectId && currentUserId && (
                  <DropdownMenuItem
                    onClick={handleToggleSubscribe}
                    disabled={subscribeMutation.isPending || unsubscribeMutation.isPending}
                    className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                  >
                    {isSubscribed ? (
                      <BellOff className="mr-2 size-3.5 shrink-0 text-foreground" />
                    ) : (
                      <Bell className="mr-2 size-3.5 shrink-0 text-foreground" />
                    )}
                    <span>{isSubscribed ? 'Unsubscribe' : 'Subscribe'}</span>
                  </DropdownMenuItem>
                )}

                {currentUserId && !isReadOnly && (
                  <DropdownMenuItem
                    onClick={isCurrentUserAssignee ? handleLeaveItem : handleJoinItem}
                    className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                  >
                    {isCurrentUserAssignee ? (
                      <UserMinus className="mr-2 size-3.5 shrink-0 text-foreground" />
                    ) : (
                      <UserPlus className="mr-2 size-3.5 shrink-0 text-foreground" />
                    )}
                    <span>{isCurrentUserAssignee ? 'Leave work item' : 'Join work item'}</span>
                  </DropdownMenuItem>
                )}

                {!isReadOnly && onDuplicate && (
                  <DropdownMenuItem
                    onClick={onDuplicate}
                    className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                  >
                    <Copy className="mr-2 size-3.5 shrink-0 text-foreground" />
                    <span>Duplicate</span>
                  </DropdownMenuItem>
                )}

                {!isReadOnly && workItemId && (
                  <DropdownMenuItem
                    onClick={isArchived ? handleRestoreItem : handleArchiveItem}
                    className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                  >
                    {isArchived ? (
                      <>
                        <ArchiveRestore className="mr-2 size-3.5 shrink-0 text-foreground" />
                        <span>Restore work item</span>
                      </>
                    ) : (
                      <>
                        <Archive className="mr-2 size-3.5 shrink-0 text-foreground" />
                        <span>Archive work item</span>
                      </>
                    )}
                  </DropdownMenuItem>
                )}

                {!isReadOnly && onDelete && (
                  <>
                    <DropdownMenuSeparator className="my-1" />
                    <DropdownMenuItem
                      onClick={onDelete}
                      className="rounded-md py-1.5 text-12 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="mr-2 size-3.5 shrink-0 text-destructive" />
                      <span>Delete work item</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 focus-visible:ring-1 focus-visible:ring-ring"
              onClick={handleClose}
              title="Close (Esc)"
              aria-label="Close details"
            >
              <X className="size-4 shrink-0" />
            </Button>
          </div>
        </div>

        {/* Two-Pane Body: Left Workspace Stream + Right Properties Inspector */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-border overflow-y-auto lg:overflow-hidden">
          {/* LEFT WORKSPACE STREAM */}
          <div className="shrink-0 lg:shrink lg:flex-1 min-w-0 lg:overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 bg-background">
            {/* 1. Title & Description (CreateModal editor style) */}
            <div className="space-y-3">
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
                disabled={isReadOnly}
                className="w-full min-h-0 resize-none overflow-hidden rounded-md border border-transparent hover:border-border focus:border-border bg-transparent focus:bg-background px-2.5 py-1.5 -mx-2.5 text-16 sm:text-18 font-semibold leading-snug text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring tracking-tight transition-colors"
              />

              <Textarea
                ref={descriptionTextareaRef}
                value={description}
                aria-label="Work item description"
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add description, notes, or acceptance criteria..."
                disabled={isReadOnly}
                rows={5}
                className="w-full resize-y rounded-md border border-border bg-background p-3.5 text-13 text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring leading-relaxed min-h-[128px]"
              />
            </div>

            {/* 2. Quick-Add Action Pill Toolbar (matching CreateModal pillBtnClass) */}
            {!isReadOnly && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingSubItem(true);
                    requestAnimationFrame(() => subItemInputRef.current?.focus());
                  }}
                  className={cn(
                    pillBtnClass,
                    showSubItemsCard && 'bg-muted/60',
                  )}
                >
                  <ListTree className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{subItems.length > 0 ? `Sub-items (${doneSubItemsCount}/${subItems.length})` : 'Add sub-item'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenRelationModal(true)}
                  className={cn(
                    pillBtnClass,
                    relations.length > 0 && 'bg-muted/60',
                  )}
                >
                  <Network className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{relations.length > 0 ? `Relations (${relations.length})` : 'Add relation'}</span>
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        pillBtnClass,
                        totalAttachmentsCount > 0 && 'bg-muted/60',
                      )}
                    >
                      <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>{totalAttachmentsCount > 0 ? `Attach (${totalAttachmentsCount})` : 'Attach'}</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-48 rounded-md border border-border p-1 bg-popover shadow-overlay z-110"
                  >
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('page')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <FileText className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Editor page</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('paper')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <BookOpen className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Research paper</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => triggerFileUploadRef.current?.()}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Upload className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Upload file</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAttachDialogType('link')}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Link2 className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>External link</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}

            {/* 3. Linked Work Sections (Progressive Disclosure: rendered ONLY when populated or adding) */}
            {showSubItemsCard && (
              <div className="rounded-md border border-border bg-background overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-3 h-8 bg-muted/25 border-b border-border/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-12 font-medium text-foreground tracking-tight">Sub-items</span>
                    {subItems.length > 0 && (
                      <>
                        <span className="text-11 font-mono text-muted-foreground tabular-nums">
                          {doneSubItemsCount}/{subItems.length}
                        </span>
                        <Progress value={progressRollup} className="h-1 w-16 hidden sm:block" />
                      </>
                    )}
                  </div>

                  {!isReadOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Add sub-item"
                      title="Add sub-item"
                      onClick={() => {
                        setIsAddingSubItem(true);
                        requestAnimationFrame(() => subItemInputRef.current?.focus());
                      }}
                      className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <Plus className="size-3.5 shrink-0" />
                    </Button>
                  )}
                </div>

                {subItems.length > 0 && (
                  <div className="divide-y divide-border/50 p-1">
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
                              disabled={isReadOnly}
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

                          {!isReadOnly && (
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                              {isPersistedSub && (
                                <button
                                  type="button"
                                  onClick={() => handleConvertSubItem(sub, sIdx)}
                                  className="relative inline-flex size-6 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition-colors rounded-md hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                                  title="Convert to independent work item"
                                  aria-label={`Convert sub-item ${sub.title} to work item`}
                                >
                                  <ArrowUpRight className="size-3.5 shrink-0" />
                                </button>
                              )}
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
                                title="Delete sub-item"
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

                {!isReadOnly && isAddingSubItem && (
                  <form
                    onSubmit={handleAddSubItem}
                    className={cn(
                      'flex items-center gap-1.5 p-2 bg-muted/15',
                      subItems.length > 0 && 'border-t border-border/60',
                    )}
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
                      placeholder="Sub-item title..."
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
                      size="sm"
                      onClick={() => {
                        setNewSubItemTitle('');
                        setIsAddingSubItem(false);
                      }}
                      className="h-8 text-12 px-2.5 text-muted-foreground hover:text-foreground shadow-none shrink-0"
                    >
                      Done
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
              isReadOnly={isReadOnly}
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
              isReadOnly={isReadOnly}
            />

            {/* 4. Activity & Comments */}
            <div className="pt-4 border-t border-border">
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
                isReadOnly={isReadOnly}
              />
            </div>
          </div>

          {/* RIGHT METADATA INSPECTOR (LibraryInspector + CreateModal style) */}
          <aside className="w-full lg:w-[300px] xl:w-[320px] shrink-0 bg-muted/20 lg:overflow-y-auto flex flex-col justify-between">
            <div className="p-4 sm:p-5 space-y-3.5">
              <h3 className="text-12 font-semibold text-foreground tracking-tight select-none">
                Properties
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-x-6 gap-y-2.5 text-xs">
                {/* Status */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Status</span>
                  <div className="flex items-center min-w-0">
                    <StatePicker
                      open={openStatePopover}
                      onOpenChange={setOpenStatePopover}
                      columnId={columnId}
                      setColumnId={handleColumnChange}
                      columns={columns}
                      actionBtnClass={inspectorBtnClass}
                      isReadOnly={isReadOnly}
                    />
                  </div>
                </div>

                {/* Priority */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Priority</span>
                  <div className="flex items-center min-w-0">
                    <PriorityPicker
                      open={openPriorityPopover}
                      onOpenChange={setOpenPriorityPopover}
                      priority={priority}
                      setPriority={(p) => {
                        setPriority(p);
                        safeSave({ ...currentPayload, priority: p });
                      }}
                      actionBtnClass={inspectorBtnClass}
                    />
                  </div>
                </div>

                {/* Assignees */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Assignees</span>
                  <div className="flex items-center min-w-0">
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
                      actionBtnClass={inspectorBtnClass}
                    />
                  </div>
                </div>

                {/* Start date */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Start date</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <SingleDatePicker
                      label="Set date"
                      date={startDate}
                      onSelectDate={(d) => {
                        setStartDate(d);
                        safeSave({ ...currentPayload, startDate: d || null });
                      }}
                      open={openStartDatePopover}
                      onOpenChange={setOpenStartDatePopover}
                      actionBtnClass={inspectorBtnClass}
                      isReadOnly={isReadOnly}
                    />
                    {startDate && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setStartDate('');
                          safeSave({ ...currentPayload, startDate: null });
                        }}
                        title="Clear start date"
                        aria-label="Clear start date"
                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Due date */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Due date</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <SingleDatePicker
                      label="Set date"
                      date={dueDate}
                      onSelectDate={(d) => {
                        setDueDate(d);
                        safeSave({ ...currentPayload, dueDate: d || null });
                      }}
                      open={openDueDatePopover}
                      onOpenChange={setOpenDueDatePopover}
                      actionBtnClass={inspectorBtnClass}
                      isReadOnly={isReadOnly}
                    />
                    {dueDate && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setDueDate('');
                          safeSave({ ...currentPayload, dueDate: null });
                        }}
                        title="Clear due date"
                        aria-label="Clear due date"
                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Parent */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Parent</span>
                  <div className="flex items-center min-w-0">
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
                      actionBtnClass={inspectorBtnClass}
                      isReadOnly={isReadOnly}
                    />
                  </div>
                </div>

                {/* Milestone */}
                <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
                  <span className="text-muted-foreground text-12 select-none">Milestone</span>
                  <div className="flex items-center min-w-0">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild disabled={isReadOnly}>
                        <button
                          type="button"
                          className={cn(
                            inspectorBtnClass,
                            'max-w-full justify-start gap-1.5',
                            !milestoneId && 'text-muted-foreground',
                          )}
                        >
                          <Flag className="size-3.5 shrink-0" />
                          <span className="truncate">
                            {projectMilestones.find((m) => m.id === milestoneId)?.name ?? 'None'}
                          </span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56 p-1">
                        <DropdownMenuItem
                          onClick={() => {
                            setMilestoneId(null);
                            safeSave({ ...currentPayload, milestoneId: null }, workItemId || undefined);
                          }}
                          className="flex items-center justify-between text-12 cursor-pointer rounded-md"
                        >
                          <span className="text-muted-foreground">None</span>
                          {!milestoneId && <Check className="size-3.5 shrink-0" />}
                        </DropdownMenuItem>
                        {projectMilestones.map((m) => (
                          <DropdownMenuItem
                            key={m.id}
                            onClick={() => {
                              setMilestoneId(m.id);
                              safeSave({ ...currentPayload, milestoneId: m.id }, workItemId || undefined);
                            }}
                            className="flex items-center justify-between gap-2 text-12 cursor-pointer rounded-md"
                          >
                            <span className="truncate">{m.name}</span>
                            {milestoneId === m.id && <Check className="size-3.5 shrink-0" />}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Labels */}
                <div className="grid grid-cols-[84px_1fr] items-start gap-2 min-h-8 sm:col-span-2 lg:col-span-1">
                  <span className="text-muted-foreground text-12 select-none leading-8">Labels</span>
                  <div className="flex items-center flex-wrap gap-1.5 min-w-0 min-h-8">
                    <LabelPicker
                      open={openLabelPopover}
                      onOpenChange={setOpenLabelPopover}
                      labels={labels}
                      setLabels={(l) => {
                        const updated = typeof l === 'function' ? l(labels) : l;
                        setLabels(updated);
                        safeSave({ ...currentPayload, labels: updated });
                      }}
                      actionBtnClass={inspectorBtnClass}
                      isReadOnly={isReadOnly}
                    >
                      {resolvedLabels.length > 0 ? (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          aria-label="Edit labels"
                          className="group/labels inline-flex items-center flex-wrap gap-1.5 py-1 rounded-md bg-transparent cursor-pointer text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                          {resolvedLabels.map((lbl) => (
                            <LabelChip
                              key={lbl.id}
                              name={lbl.name}
                              color={lbl.color}
                              size="md"
                              maxWidthClass="max-w-[160px]"
                              className="group-hover/labels:brightness-95 dark:group-hover/labels:brightness-110"
                            />
                          ))}
                          {!isReadOnly && (
                            <span
                              aria-hidden="true"
                              className="inline-flex items-center justify-center size-6 rounded-sm border border-dashed border-border text-muted-foreground group-hover/labels:text-foreground group-hover/labels:bg-muted transition-colors"
                            >
                              <Plus className="size-3 shrink-0" />
                            </span>
                          )}
                        </button>
                      ) : undefined}
                    </LabelPicker>
                  </div>
                </div>
              </div>
            </div>

            {/* Concise Audit Metadata Footer */}
            {workItemId && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-border text-11 text-muted-foreground space-y-0.5 select-none">
                <p>
                  Created by <span className="text-foreground font-medium">{authorName}</span>
                </p>
                {createdAtFormatted && <p>{createdAtFormatted}</p>}
                {updatedAtFormatted && descriptionLastEdited && (
                  <p>Updated {descriptionLastEdited}</p>
                )}
              </div>
            )}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DetailModal;
