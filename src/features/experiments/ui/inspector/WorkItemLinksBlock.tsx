'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useRunCrossLinksCoordinator } from '../../core/coordinator/group.coordinator';
import type { ExperimentRunItem } from '../../types/run.types';

interface WorkItemLinksBlockProps {
  spaceId: string | null;
  isProject: boolean;
  run: ExperimentRunItem;
  canEdit: boolean;
}

export function WorkItemLinksBlock({
  spaceId,
  isProject,
  run,
  canEdit,
}: WorkItemLinksBlockProps) {
  const {
    workItems,
    links,
    linkWorkItem,
    unlinkWorkItem,
    isMutatingLink,
    getWorkItemHref,
  } = useRunCrossLinksCoordinator(spaceId, isProject, run.id);

  const [isAddingTask, setIsAddingTask] = useState(false);

  const linkedIds = useMemo(() => new Set(links.map((l) => l.workItemId)), [links]);
  const attachableItems = useMemo(
    () => workItems.filter((item) => !linkedIds.has(item.id)),
    [workItems, linkedIds],
  );

  if (!isProject) {
    return null;
  }

  const handleAttachTask = async (workItemId: string) => {
    if (!workItemId) return;
    setIsAddingTask(false);
    await linkWorkItem({
      workItemId,
      entityId: run.id,
      title: run.name,
    });
  };

  return (
    <div className="space-y-1.5 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-11 font-medium text-muted-foreground">Work Items</span>
        {canEdit && !run.deletedAt && attachableItems.length > 0 && !isAddingTask && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={isMutatingLink}
            onClick={() => setIsAddingTask(true)}
            className="text-11 cursor-pointer"
          >
            <Plus className="size-3" strokeWidth={1.75} />
            Link task
          </Button>
        )}
      </div>

      {isAddingTask && (
        <div className="flex items-center gap-1 min-w-0">
          <Select onValueChange={(v) => void handleAttachTask(v)}>
            <SelectTrigger
              size="sm"
              aria-label="Select work item to link"
              className="data-[size=sm]:h-7 flex-1 min-w-0 overflow-hidden px-2 text-11 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue placeholder="Choose project work item..." />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="w-[var(--radix-select-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              {attachableItems.map((item) => (
                <SelectItem
                  key={item.id}
                  value={item.id}
                  className="text-12 rounded-md py-1.5 px-2"
                >
                  {item.identifier ? `${item.identifier} · ` : ''}
                  {item.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsAddingTask(false)}
            aria-label="Cancel work item link"
            className="text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="size-3.5" strokeWidth={1.5} />
          </Button>
        </div>
      )}

      {links.length === 0 ? (
        !isAddingTask && <p className="text-11 text-muted-foreground">No linked tasks.</p>
      ) : (
        <div className="space-y-1">
          {links.map((link) => {
            const itemKey = link.workItem.identifier || link.workItem.id;
            return (
              <div
                key={link.id}
                className="group flex items-center justify-between gap-1.5 rounded-sm border border-border bg-muted/25 px-2 py-1 text-11"
              >
                <Link
                  href={getWorkItemHref(itemKey)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-foreground hover:underline underline-offset-2"
                >
                  {link.workItem.identifier && (
                    <span className="font-mono text-10 text-muted-foreground shrink-0">
                      {link.workItem.identifier}
                    </span>
                  )}
                  <span className="truncate">{link.workItem.title}</span>
                  <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                </Link>
                {canEdit && !run.deletedAt && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={isMutatingLink}
                    onClick={() => void unlinkWorkItem(link.workItemId)}
                    aria-label={`Unlink ${link.workItem.title}`}
                    className="size-5 text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                  >
                    <X className="size-3" strokeWidth={1.5} />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
