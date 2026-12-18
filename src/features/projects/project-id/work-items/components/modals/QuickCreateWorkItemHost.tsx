'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { useCreateItem } from '@/features/projects/project-id/work-items/hooks/use-crud';
import type { ItemMutationInput } from '@/features/projects/project-id/work-items/types/item.types';
import { CreateModal } from './CreateModal';

/** Pages that already mount their own create modal and listen to the same event. */
const WORK_ITEM_PAGE_PATTERN = /^\/(work-items|projects\/[^/]+\/work-items)(\/|$)/;

/**
 * Opens the work item create modal in place from anywhere in the app shell
 * (e.g. the "New work item" sidebar button) without navigating away.
 */
export function QuickCreateWorkItemHost() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { projects } = useProjectsQuery();
  const createItem = useCreateItem();
  const handledByPage = WORK_ITEM_PAGE_PATTERN.test(pathname);

  useEffect(() => {
    if (handledByPage) return undefined;
    return onAppEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL, () => setOpen(true));
  }, [handledByPage]);

  const handleSubmit = useCallback(
    async (data: ItemMutationInput & { createMore?: boolean }) => {
      const { createMore: _createMore, ...rest } = data;
      const projectId = data.spaceId;
      if (!projectId || !data.title?.trim()) return;
      await createItem.mutateAsync({
        ...rest,
        title: data.title.trim(),
        projectId,
      });
    },
    [createItem],
  );

  if (handledByPage || !open) return null;

  return (
    <CreateModal
      open
      onOpenChange={setOpen}
      availableProjects={projects.map((p) => ({ id: p.id, name: p.name }))}
      onSubmit={handleSubmit}
      isSubmitting={createItem.isPending}
    />
  );
}

export default QuickCreateWorkItemHost;
