'use client';

import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import type {
  DetailModalProps,
  Item,
  SubItem,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  ItemHelpers,
  resolveStateId,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  useAddComment,
  useComments,
  useDeleteComment,
  useReactComment,
  useUpdateComment,
} from '@/features/projects/project-id/work-items/hooks/use-comment';
import {
  useActivityLogs,
  useCopyItemText,
  useCreateSubItem,
  useDeleteItem,
  useLabelsQuery,
  useSubItemNotification,
  useUpdateItem,
} from '@/features/projects/project-id/work-items/hooks/use-work-item';
import { useInvalidateItemAttachments } from '@/features/projects/project-id/work-items/hooks/use-attachment';
import {
  useAddRelationMutation,
  useRemoveRelationMutation,
} from '@/features/projects/project-id/work-items/hooks/use-relation';
import {
  useArchiveItem,
  useRestoreItem,
} from '@/features/projects/project-id/work-items/hooks/use-archive';
import {
  buildActivityEntries,
  createAttachmentHandlers,
} from '@/features/projects/project-id/work-items/utils/modal';
import type { AttachCenterData } from './Attachments';
import {
  resolveAssignedMembers,
  resolveLabelsFromData,
} from './detail-modal.helpers';
import { useDetailModalSync } from './use-detail-modal-sync';

export function useDetailModal({
  open,
  onOpenChange,
  item: card,
  columns,
  project,
  members = [],
  availableItems: propAvailableItems,
  onSave,
  onRestore,
  onSelectItem,
  isReadOnly = false,
}: DetailModalProps) {
  const availableItems = useMemo(() => propAvailableItems ?? [], [propAvailableItems]);
  const { projectId: routeProjectId } = useParams() as { projectId?: string };
  const currentProjectId = routeProjectId || project?.id || card?.spaceId;
  const { user: currentUser } = useAuth();
  const copyItemText = useCopyItemText();
  const { notifySubItemAdded } = useSubItemNotification();
  const invalidateAttachments = useInvalidateItemAttachments();

  const firstColumnId = resolveStateId(columns[0]);
  const workItemId = card?.id || null;
  const currentUserId = currentUser?.id || null;

  const rawCard = card as
    | (Item & {
        archivedAt?: string | null;
        parentWorkItem?: Partial<Item> & { id?: string; title?: string; identifier?: string };
      })
    | null
    | undefined;

  const isArchived = Boolean(rawCard?.archivedAt);
  const isContentReadOnly = isReadOnly || isArchived;
  const canComment = Boolean(workItemId && !isContentReadOnly);

  const [commentText, setCommentText] = useState('');
  const [commentCaretPosition, setCommentCaretPosition] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [newSubItemTitle, setNewSubItemTitle] = useState('');
  const [isAddingSubItem, setIsAddingSubItem] = useState(false);
  const [openRelationModal, setOpenRelationModal] = useState(false);
  const [attachDialogType, setAttachDialogType] = useState<'page' | 'paper' | 'link' | null>(null);

  const [openPriorityPopover, setOpenPriorityPopover] = useState(false);
  const [openMemberPopover, setOpenMemberPopover] = useState(false);
  const [openLabelPopover, setOpenLabelPopover] = useState(false);
  const [openDatePopover, setOpenDatePopover] = useState(false);
  const [openMilestonePopover, setOpenMilestonePopover] = useState(false);
  const [openParentPopover, setOpenParentPopover] = useState(false);
  const [isExperimentPickerOpen, setIsExperimentPickerOpen] = useState(false);

  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const subItemInputRef = useRef<HTMLInputElement>(null);
  const triggerFileUploadRef = useRef<(() => void) | null>(null);

  const resetTransientUI = useCallback(() => {
    setCommentText('');
    setCommentCaretPosition(0);
    setNewSubItemTitle('');
    setIsAddingSubItem(false);
    setOpenRelationModal(false);
    setAttachDialogType(null);
  }, []);

  const sync = useDetailModalSync({
    open,
    onOpenChange,
    card,
    firstColumnId,
    workItemId,
    isContentReadOnly,
    onSave,
    onSelectItem,
    onResetTransientUI: resetTransientUI,
  });

  const { data: itemComments = [] } = useComments(open && workItemId ? workItemId : '');
  const {
    data: itemActivity = [],
    error: activityError,
    isLoading: activityLoading,
  } = useActivityLogs(open && workItemId ? workItemId : '');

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

  const displayIdentifier = useMemo(
    () => card?.identifier || ItemHelpers.resolveIdentifier(card),
    [card],
  );

  const parentItem = useMemo<Item | null>(() => {
    if (!sync.parentId) return null;
    const fromAvailable = availableItems.find((i) => i.id === sync.parentId);
    if (fromAvailable) return fromAvailable;
    if (rawCard?.parentWorkItem && rawCard.parentWorkItem.id === sync.parentId) {
      return rawCard.parentWorkItem as Item;
    }
    return null;
  }, [sync.parentId, availableItems, rawCard]);

  const defaultUnstartedColumnId = useMemo(() => {
    if (!Array.isArray(columns) || columns.length === 0) return 'todo';
    const unstarted =
      columns.find((c) => c.group === 'unstarted' && c.isDefault) ||
      columns.find((c) => c.group === 'unstarted') ||
      columns.find((c) => c.isDefault) ||
      columns[0];
    return unstarted ? resolveStateId(unstarted) : 'todo';
  }, [columns]);

  const defaultCompletedColumnId = useMemo(() => {
    if (!Array.isArray(columns) || columns.length === 0) return 'done';
    const doneCol =
      columns.find((c) => c.group === 'completed') || columns[columns.length - 1];
    return doneCol ? resolveStateId(doneCol) : 'done';
  }, [columns]);

  const handleArchiveItem = async () => {
    if (!workItemId || !currentProjectId) return;
    sync.flushPendingSave();
    await archiveItemMutation.mutateAsync({ id: workItemId, projectId: currentProjectId });
    onOpenChange(false);
  };

  const handleRestoreItem = async () => {
    if (!workItemId) return;
    if (onRestore) await onRestore();
    else if (currentProjectId) {
      await restoreItemMutation.mutateAsync({ id: workItemId, projectId: currentProjectId });
    }
    onOpenChange(false);
  };

  const handleColumnChange = (newColId: string) => {
    sync.setColumnId(newColId);
    sync.safeSave({ ...sync.currentPayload, columnId: newColId });
  };

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    const origin = window.location.origin;
    const targetRef = displayIdentifier || card?.id || '';
    const permalink =
      currentProjectId === 'personal'
        ? `${origin}/work-items?itemId=${targetRef}`
        : currentProjectId
          ? `${origin}/projects/${currentProjectId}/work-items?itemId=${targetRef}`
          : window.location.href;
    copyItemText(permalink, 'Copied link to clipboard');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAddSubItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSubItemTitle.trim()) return;
    const itemTitle = newSubItemTitle.trim();
    setNewSubItemTitle('');
    setIsAddingSubItem(false);

    if (workItemId) {
      let res: ({ subItem?: SubItem; workItem?: SubItem; item?: SubItem } & Partial<SubItem>) | null =
        null;
      try {
        res = (await createSubItemMutation.mutateAsync({
          id: workItemId,
          itemId: workItemId,
          workItemId,
          projectId: currentProjectId,
          title: itemTitle,
          columnId: defaultUnstartedColumnId,
        })) as { subItem?: SubItem; workItem?: SubItem } & Partial<SubItem>;
      } catch (_err) {
        // Mutation error toast is handled by useCreateSubItem
        return;
      }
      const created = (res?.subItem || res?.workItem || res || {}) as Partial<SubItem>;
      sync.setSubItems((prev) => [
        ...prev,
        {
          id: created.id || `sub_${Date.now()}`,
          title: created.title || itemTitle,
          identifier: created.identifier,
          columnId: created.columnId || defaultUnstartedColumnId,
          completed: created.completed || false,
          rank: created.rank || prev.length,
          assigneeId: created.assigneeId || null,
          assignee: created.assignee || null,
          dueDate: created.dueDate || null,
        },
      ]);
    } else {
      sync.setSubItems((prev) => [
        ...prev,
        {
          id: `sub_${Date.now()}`,
          title: itemTitle,
          completed: false,
          columnId: defaultUnstartedColumnId,
          rank: prev.length,
        },
      ]);
      notifySubItemAdded();
    }
    requestAnimationFrame(() => subItemInputRef.current?.focus());
  };

  const updateAttachmentsAndSave = useCallback(
    (updater: (prev: AttachCenterData) => AttachCenterData) => {
      const updated = updater(sync.attachmentsRef.current);
      sync.attachmentsRef.current = updated;
      sync.setAttachments(updated);
      const nextPayload = { ...sync.currentPayload, attachments: updated };
      sync.markSnapshotSynced(ItemHelpers.createSnapshot(nextPayload));
      sync.safeSave(nextPayload, workItemId || undefined);
      if (workItemId) invalidateAttachments(workItemId);
    },
    [sync, workItemId, invalidateAttachments],
  );

  const attachmentHandlers = useMemo(
    () => createAttachmentHandlers(updateAttachmentsAndSave),
    [updateAttachmentsAndSave],
  );

  const handleSaveComment = (text: string) => {
    if (!workItemId || !text.trim()) return;
    createCommentMutation.mutate({
      id: workItemId,
      itemId: workItemId,
      workItemId,
      content: text.trim(),
    });
    setCommentText('');
  };

  const handleUpdateComment = (commentId: string, content: string) => {
    if (!workItemId || !content.trim()) return;
    updateCommentMutation.mutate({
      id: workItemId,
      itemId: workItemId,
      workItemId,
      commentId,
      content: content.trim(),
    });
  };

  const handleDeleteComment = (commentId: string) => {
    if (!workItemId) return;
    deleteCommentMutation.mutate({ id: workItemId, itemId: workItemId, workItemId, commentId });
  };

  const handleReactComment = (commentId: string, emoji: string) => {
    if (!workItemId) return;
    reactCommentMutation.mutate({
      id: workItemId,
      itemId: workItemId,
      workItemId,
      commentId,
      emoji,
    });
  };

  const visibleActivities = useMemo(
    () => buildActivityEntries(itemComments, itemActivity, currentUserId),
    [itemComments, itemActivity, currentUserId],
  );

  const { data: projectLabelsData } = useLabelsQuery(currentProjectId, 'work_item', {
    enabled: Boolean(currentProjectId) && open,
  });
  const resolvedLabels = useMemo(
    () => resolveLabelsFromData(projectLabelsData, sync.labels),
    [projectLabelsData, sync.labels],
  );

  const assignedMembers = useMemo(
    () => resolveAssignedMembers(sync.assigneeIds, members, card),
    [sync.assigneeIds, members, card],
  );

  const formattedDateRange = useMemo(() => {
    if (!sync.startDate && !sync.dueDate) return '';
    return (
      ItemHelpers.formatDateRange(sync.startDate, sync.dueDate) ||
      ItemHelpers.formatDate(sync.startDate || sync.dueDate) ||
      ''
    );
  }, [sync.startDate, sync.dueDate]);

  return {
    availableItems,
    currentProjectId,
    workItemId,
    isArchived,
    isContentReadOnly,
    canComment,
    ...sync,
    parentItem,
    commentText,
    setCommentText,
    copiedLink,
    descriptionTextareaRef,
    commentTextareaRef,
    subItemInputRef,
    triggerFileUploadRef,
    newSubItemTitle,
    setNewSubItemTitle,
    isAddingSubItem,
    setIsAddingSubItem,
    openRelationModal,
    setOpenRelationModal,
    attachDialogType,
    setAttachDialogType,
    commentCaretPosition,
    setCommentCaretPosition,
    openPriorityPopover,
    setOpenPriorityPopover,
    openMemberPopover,
    setOpenMemberPopover,
    openLabelPopover,
    setOpenLabelPopover,
    openDatePopover,
    setOpenDatePopover,
    openMilestonePopover,
    setOpenMilestonePopover,
    openParentPopover,
    setOpenParentPopover,
    isExperimentPickerOpen,
    setIsExperimentPickerOpen,
    defaultUnstartedColumnId,
    defaultCompletedColumnId,
    handleArchiveItem,
    handleRestoreItem,
    handleColumnChange,
    handleCopyLink,
    handleAddSubItem,
    attachmentHandlers,
    handleSaveComment,
    handleUpdateComment,
    handleDeleteComment,
    handleReactComment,
    createCommentMutation,
    updateCommentMutation,
    updateSubItemMutation,
    deleteSubItemMutation,
    addRelationMutation,
    removeRelationMutation,
    activityLoading,
    activityError,
    visibleActivities,
    resolvedLabels,
    assignedMembers,
    formattedDateRange,
  };
}
