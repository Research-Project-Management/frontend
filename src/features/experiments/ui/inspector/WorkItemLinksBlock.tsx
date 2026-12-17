'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { useRunCrossLinksCoordinator } from '../../core/coordinator/group.coordinator';
import { useDebouncedSearchValue } from '../../core/coordinator/run-picker.coordinator';
import type { ExperimentRunItem } from '../../types/run.types';
import { Input } from '@/shared/components/ui/input';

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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedSearchValue(open ? search : '');

  const {
    workItems,
    isSearchingWorkItems,
    links,
    linkWorkItem,
    unlinkWorkItem,
    isMutatingLink,
    getWorkItemHref,
  } = useRunCrossLinksCoordinator(spaceId, isProject, run.id, debouncedSearch);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const linkedIds = useMemo(() => new Set(links.map((l) => l.workItemId)), [links]);
  const attachableItems = useMemo(
    () => workItems.filter((item) => !linkedIds.has(item.id)),
    [workItems, linkedIds],
  );
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attachableItems;
    return attachableItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.identifier && item.identifier.toLowerCase().includes(q)),
    );
  }, [attachableItems, search]);

  if (!isProject) {
    return null;
  }

  const canEditLinks = canEdit && !run.deletedAt && !run.isFrozen;

  const handleCloseDialog = () => {
    if (isSubmitting) return;
    setOpen(false);
    setSearch('');
    setSelectedIds([]);
  };

  const handleToggleItem = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const handleSubmitSelected = async () => {
    if (selectedIds.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await Promise.allSettled(
        selectedIds.map((workItemId) =>
          linkWorkItem({
            workItemId,
            entityId: run.id,
            experimentId: run.experimentId,
            runId: run.id,
            title: run.name,
          }),
        ),
      );
      setOpen(false);
      setSearch('');
      setSelectedIds([]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnlinkTask = async (workItemId: string) => {
    try {
      await unlinkWorkItem(workItemId);
    } catch (_err) {
      // Mutation onError handles user toast notification
    }
  };

  return (
    <div className="space-y-1 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-11 font-medium text-muted-foreground">Work Items</span>
        {canEditLinks && (attachableItems.length > 0 || links.length > 0 || open) && (
          <Button variant="ghost"
            type="button"
            disabled={isMutatingLink}
            onClick={() => setOpen(true)}
            aria-label="Link work item"
            title="Link work item"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50 h-auto has-[>svg]:px-1 gap-0 font-normal text-[length:inherit] whitespace-normal"
          >
            <Plus className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )}
      </div>

      {links.length === 0 ? (
        <p className="text-11 text-muted-foreground">No linked tasks.</p>
      ) : (
        <div className="flex flex-col">
          {links.map((link) => {
            if (!link.workItem) return null;
            const itemKey = link.workItem.identifier || link.workItem.id;
            return (
              <div
                key={link.id}
                className="group flex items-center justify-between gap-1.5 rounded-md px-1.5 py-1 hover:bg-muted transition-colors"
              >
                <Link
                  href={getWorkItemHref(itemKey)}
                  className="flex items-center gap-1.5 min-w-0 flex-1"
                  title={
                    link.workItem.identifier
                      ? `${link.workItem.identifier} ${link.workItem.title}`
                      : link.workItem.title
                  }
                >
                  {link.workItem.identifier && (
                    <span className="font-mono text-11 text-muted-foreground shrink-0">
                      {link.workItem.identifier}
                    </span>
                  )}
                  <span className="text-12 text-foreground truncate">{link.workItem.title}</span>
                </Link>
                {canEditLinks && (
                  <Button variant="ghost"
                    type="button"
                    disabled={isMutatingLink}
                    onClick={() => void handleUnlinkTask(link.workItemId)}
                    aria-label={`Unlink ${link.workItem.title}`}
                    title={`Unlink ${link.workItem.title}`}
                    className="p-0.5 rounded text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100 hover:text-destructive transition-all cursor-pointer shrink-0 disabled:opacity-50 h-auto has-[>svg]:px-0.5 gap-0 font-normal text-[length:inherit] whitespace-normal hover:bg-transparent"
                  >
                    <X className="size-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) handleCloseDialog();
        }}
      >
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
        >
          <DialogTitle className="sr-only">Add existing work items</DialogTitle>
          <DialogDescription className="sr-only">
            Search and select project work items to link with this experiment run.
          </DialogDescription>

          <div className="h-11 px-3.5 flex items-center gap-2.5 shrink-0">
            <Search className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <Input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type to search work items..."
              aria-label="Search work items"
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
            />
            <Button variant="ghost" size="icon-sm"
              type="button"
              disabled={isSubmitting}
              onClick={handleCloseDialog}
              aria-label="Close"
              className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X className="size-4 shrink-0" strokeWidth={1.5} />
            </Button>
          </div>

          <div
            role="listbox"
            aria-multiselectable="true"
            aria-label="Project work items"
            className="flex-1 min-h-0 max-h-72 overflow-y-auto px-2 py-1.5 space-y-0.5"
          >
            {filteredItems.length === 0 ? (
              <div className="py-10 text-center text-12 text-muted-foreground">
                {isSearchingWorkItems ? 'Searching work items...' : 'No work items found'}
              </div>
            ) : (
              filteredItems.map((item) => {
                const checked = selectedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    role="option"
                    tabIndex={0}
                    aria-selected={checked}
                    onClick={() => handleToggleItem(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleItem(item.id);
                      }
                    }}
                    className="w-full h-8 px-2.5 rounded-md text-13 flex items-center justify-start gap-2.5 text-left hover:bg-muted text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                  >
                    <Checkbox
                      checked={checked}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none shrink-0"
                    />
                    <div className="flex flex-1 items-center gap-2 min-w-0">
                      {item.identifier && (
                        <span className="font-mono text-11 text-muted-foreground shrink-0">
                          {item.identifier}
                        </span>
                      )}
                      <span className="truncate text-13 text-foreground">{item.title}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
            {selectedIds.length > 0 ? (
              <div className="flex items-center gap-2 text-12 text-muted-foreground">
                <span className="tabular-nums">{selectedIds.length} selected</span>
                <Button variant="ghost"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setSelectedIds([])}
                  className="text-foreground hover:underline cursor-pointer disabled:opacity-50 h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none font-normal text-[length:inherit] whitespace-normal hover:bg-transparent"
                >
                  Clear
                </Button>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={handleCloseDialog}
                className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleSubmitSelected()}
                disabled={selectedIds.length === 0 || isMutatingLink || isSubmitting}
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
              >
                {isSubmitting
                  ? 'Adding...'
                  : selectedIds.length > 0
                    ? `Add (${selectedIds.length})`
                    : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
