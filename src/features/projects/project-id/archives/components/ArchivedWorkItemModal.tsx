'use client';

import React, { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { DetailModal } from '@/features/projects/project-id/work-items/components/modals/DetailModal';
import {
  itemKeys,
  useProjectStates,
} from '@/features/projects/project-id/work-items/hooks/use-query';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import {
  DEFAULT_STATES,
  type Item,
  type Priority,
  type Project,
  type ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import { normalizeStates } from '@/features/projects/project-id/work-items/utils/item';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';
import type { ArchivedWorkItem } from '../types/archive.types';

export interface ArchivedWorkItemModalProps {
  projectId: string;
  archivedItem: ArchivedWorkItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestore: (id: string) => void | Promise<void>;
  onRequestDelete: (id: string) => void;
}

const NOOP_SAVE = () => {};

function toPriority(raw: string | null | undefined): Priority {
  const key = (raw || 'none').toLowerCase();
  if (key === 'urgent' || key === 'high' || key === 'medium' || key === 'low') {
    return key;
  }
  return 'none';
}

export function ArchivedWorkItemModal({
  projectId,
  archivedItem,
  open,
  onOpenChange,
  onRestore,
  onRequestDelete,
}: ArchivedWorkItemModalProps) {
  const router = useRouter();
  const workItemId = archivedItem?.id || '';

  const detailQuery = useQuery({
    queryKey: itemKeys.detail(workItemId),
    queryFn: async () => {
      const res = await workItemApi.items.getById(workItemId);
      return res.workItem;
    },
    enabled: Boolean(open && workItemId),
    staleTime: 30_000,
  });

  const statesQuery = useProjectStates(projectId);
  const projectDetailsQuery = useProjectDetails(projectId);

  const projectRecord = useMemo<Project | undefined>(() => {
    const raw = projectDetailsQuery.data;
    if (!raw) return undefined;
    if ('project' in raw && raw.project) {
      return raw.project as Project;
    }
    return raw as Project;
  }, [projectDetailsQuery.data]);

  const columns = useMemo(() => {
    if (Array.isArray(statesQuery.data) && statesQuery.data.length > 0) {
      return normalizeStates(statesQuery.data);
    }
    return normalizeStates(DEFAULT_STATES);
  }, [statesQuery.data]);

  const members = useMemo<ProjectMember[]>(() => {
    return (projectRecord?.members ?? []) as ProjectMember[];
  }, [projectRecord?.members]);

  const fallbackColumnId = useMemo(() => {
    if (!archivedItem) return columns[0]?.id || 'backlog';
    if (archivedItem.stateId && columns.some((c) => c.id === archivedItem.stateId)) {
      return archivedItem.stateId;
    }
    const targetGroup =
      archivedItem.stateGroup || (archivedItem.completed ? 'completed' : 'backlog');
    const byGroup = columns.find((c) => c.group === targetGroup);
    return byGroup?.id || archivedItem.stateId || columns[0]?.id || 'backlog';
  }, [archivedItem, columns]);

  const resolvedItem = useMemo<Partial<Item> | undefined>(() => {
    if (!archivedItem) return undefined;

    const summary: Partial<Item> & { archivedAt?: string | null } = {
      id: archivedItem.id,
      identifier: archivedItem.identifier ?? undefined,
      title: archivedItem.title,
      priority: toPriority(archivedItem.priority),
      columnId: fallbackColumnId,
      stateId: archivedItem.stateId ?? undefined,
      completed: archivedItem.completed,
      archivedAt: archivedItem.archivedAt || archivedItem.updatedAt,
      updatedAt: archivedItem.updatedAt,
      projectId: archivedItem.projectId || projectId,
      assigneeId: archivedItem.assignee?.id ?? null,
      assigneeIds: archivedItem.assignee?.id ? [archivedItem.assignee.id] : [],
      assignee: archivedItem.assignee
        ? {
            id: archivedItem.assignee.id,
            name: archivedItem.assignee.name || archivedItem.assignee.email || 'Member',
            email: archivedItem.assignee.email ?? undefined,
            avatar: archivedItem.assignee.avatar ?? undefined,
          }
        : null,
    };

    const full = detailQuery.data as (Item & { archivedAt?: string | null }) | undefined;
    if (!full) return summary;

    return {
      ...summary,
      ...full,
      columnId: full.columnId || full.stateId || fallbackColumnId,
      archivedAt: full.archivedAt || summary.archivedAt,
    };
  }, [archivedItem, detailQuery.data, fallbackColumnId, projectId]);

  const handleRestore = useCallback(async () => {
    if (!archivedItem) return;
    await onRestore(archivedItem.id);
  }, [archivedItem, onRestore]);

  const handleDelete = useCallback(() => {
    if (!archivedItem) return;
    onOpenChange(false);
    onRequestDelete(archivedItem.id);
  }, [archivedItem, onOpenChange, onRequestDelete]);

  const handleSelectLinkedItem = useCallback(
    (target: Item) => {
      if (!target?.id) return;
      onOpenChange(false);
      router.push(
        `/projects/${projectId}/work-items?itemId=${encodeURIComponent(target.identifier || target.id)}`,
      );
    },
    [onOpenChange, projectId, router],
  );

  if (!resolvedItem) return null;

  return (
    <DetailModal
      open={open}
      onOpenChange={onOpenChange}
      item={resolvedItem}
      columns={columns}
      project={projectRecord}
      members={members}
      onSave={NOOP_SAVE}
      onRestore={handleRestore}
      onDelete={handleDelete}
      onSelectItem={handleSelectLinkedItem}
    />
  );
}
