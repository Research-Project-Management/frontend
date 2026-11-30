'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  StatusIcon,
  FilterFunnelIcon,
  ConcentricCirclesIcon,
  PrioritySignalBarsIcon,
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';
import { Check, Plus, Search, X, ShieldAlert } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { extractNormalizedEdges, wouldCauseCycle } from '@/features/projects/project-id/work-items/utils/cpm';
import { ItemHelpers } from '@/features/projects/project-id/work-items/utils/item';
import type {
  Relation,
  RelationType,
  Item,
  RelationsProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { RELATION_TYPE_CONFIG } from '@/features/projects/project-id/work-items/types/item.types';

export type { RelationsProps };

const SELECTABLE_RELATION_TYPES: Array<{ id: RelationType; label: string }> = [
  { id: 'relates_to', label: 'Relates to' },
  { id: 'blocks', label: 'Blocks' },
  { id: 'blocked_by', label: 'Blocked by' },
  { id: 'duplicate_of', label: 'Duplicate of' },
];

export const Relations: React.FC<RelationsProps> = ({
  relations = [],
  currentItemId,
  currentWorkItemId,
  availableItems = [],
  columns = [],
  openModal,
  onOpenModalChange,
  hideWhenEmpty = false,
  onAddRelation,
  onRemoveRelation,
  onSelectItem,
  isReadOnly = false,
}) => {
  const currentId = currentItemId || currentWorkItemId;
  const items = availableItems;
  const [openAddModal, setOpenAddModal] = useState(false);
  const isDialogOpen = openModal !== undefined ? openModal : openAddModal;
  const setDialogOpen = (next: boolean) => {
    setOpenAddModal(next);
    onOpenModalChange?.(next);
  };
  const [relationType, setRelationType] = useState<RelationType>('relates_to');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [cycleError, setCycleError] = useState<string | null>(null);

  const hasActiveFilter = priorityFilter !== 'all' || statusFilter !== 'all';

  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const openBlockedByCount = useMemo(() => {
    return relations.filter((r) => {
      if (r.type !== 'blocked_by') return false;
      const targetId = r.targetId || r.targetWorkItemId;
      const targetItem = targetId ? itemMap.get(targetId) : undefined;
      return !ItemHelpers.isCompleted(targetItem, columns);
    }).length;
  }, [relations, itemMap, columns]);

  const selectableItems = useMemo(() => {
    const existingTargetIds = new Set(relations.map((r) => r.targetId || r.targetWorkItemId));
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (item.id === currentId || existingTargetIds.has(item.id)) return false;
      if (priorityFilter !== 'all' && (item.priority || 'none') !== priorityFilter) return false;
      if (statusFilter === 'completed' && !item.completed) return false;
      if (statusFilter === 'open' && item.completed) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.identifier || '').toLowerCase().includes(q)
      );
    });
  }, [items, currentId, relations, search, priorityFilter, statusFilter]);

  const toggleSelect = (id: string) => {
    setCycleError(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleClose = () => {
    setDialogOpen(false);
    setRelationType('relates_to');
    setSelectedIds([]);
    setSearch('');
    setPriorityFilter('all');
    setStatusFilter('all');
    setCycleError(null);
  };

  const handleConfirmAdd = () => {
    if (selectedIds.length === 0) return;
    if (currentId && (relationType === 'blocks' || relationType === 'blocked_by')) {
      const edges = extractNormalizedEdges(items);
      for (const targetId of selectedIds) {
        const fromId = relationType === 'blocks' ? currentId : targetId;
        const toId = relationType === 'blocks' ? targetId : currentId;
        if (wouldCauseCycle(fromId, toId, edges)) {
          const target = itemMap.get(targetId);
          setCycleError(
            `Circular dependency detected with ${target?.identifier || target?.title || 'selected item'}.`
          );
          return;
        }
      }
    }

    selectedIds.forEach((targetId) => {
      const target: Item | undefined = itemMap.get(targetId);
      if (!target) return;
      const newRelation: Relation = {
        id: `rel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: relationType,
        targetId: target.id,
        targetWorkItemId: target.id,
        targetTitle: target.title,
        targetIdentifier: target.identifier || undefined,
      };
      onAddRelation(newRelation);
    });
    handleClose();
  };

  if (relations.length === 0 && isReadOnly) {
    return null;
  }

  const showSection = !hideWhenEmpty || relations.length > 0;

  return (
    <>
      {!isReadOnly && (
        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            if (!open) handleClose();
            else setDialogOpen(true);
          }}
        >
          <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
            <DialogHeader className="px-4 pt-4 pb-2.5">
              <div className="flex items-center gap-2">
                    <DialogTitle className="text-14 font-semibold">Add relation</DialogTitle>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-sm text-10 font-medium border shrink-0',
                        RELATION_TYPE_CONFIG[relationType].badgeColor,
                      )}
                    >
                      {RELATION_TYPE_CONFIG[relationType].label}
                    </span>
                  </div>
                  <DialogDescription className="sr-only">
                    Choose a relation type and select target work items
                  </DialogDescription>
                </DialogHeader>

                {/* Search + Filter Dropdown Bar */}
                <div className="flex items-center gap-2 px-4 pb-2.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by title or ID..."
                      aria-label="Search target work item"
                      className="h-8 pl-8 text-12 shadow-none"
                    />
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Filter work items"
                        title="Relation type & filters"
                        className={cn(
                          'relative size-8 shrink-0 rounded-md border-border bg-background text-foreground hover:bg-muted shadow-none cursor-pointer',
                          (hasActiveFilter || relationType !== 'relates_to') && 'bg-muted',
                        )}
                      >
                        <FilterFunnelIcon className="size-4 shrink-0" />
                        {(hasActiveFilter || relationType !== 'relates_to') && (
                          <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-48 p-1 rounded-md border-border bg-popover text-12 shadow-overlay z-110"
                    >
                      <DropdownMenuLabel className="text-11 font-medium text-muted-foreground px-2 py-1">
                        Relation type
                      </DropdownMenuLabel>
                      {SELECTABLE_RELATION_TYPES.map((opt) => {
                        const active = relationType === opt.id;
                        return (
                          <DropdownMenuItem
                            key={opt.id}
                            onSelect={() => {
                              setRelationType(opt.id);
                              setCycleError(null);
                            }}
                            className="flex items-center justify-between px-2 py-1.5 text-12 cursor-pointer rounded-md"
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="size-3.5 shrink-0" />}
                          </DropdownMenuItem>
                        );
                      })}

                      <DropdownMenuSeparator />

                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer">
                          <ConcentricCirclesIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span>Status</span>
                          {statusFilter !== 'all' && (
                            <span className="size-1.5 rounded-full bg-primary shrink-0 ml-auto mr-1" />
                          )}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-40 p-1 rounded-md border-border bg-popover text-12 shadow-overlay z-120">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'open', label: 'Open' },
                              { id: 'completed', label: 'Completed' },
                            ] as const
                          ).map((st) => (
                            <DropdownMenuItem
                              key={st.id}
                              onSelect={(e) => {
                                e.preventDefault();
                                setStatusFilter(st.id);
                              }}
                              className="flex items-center justify-between px-2 py-1.5 text-12 cursor-pointer rounded-md"
                            >
                              <span>{st.label}</span>
                              {statusFilter === st.id && <Check className="size-3.5 shrink-0" />}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>

                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer">
                          <PrioritySignalBarsIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span>Priority</span>
                          {priorityFilter !== 'all' && (
                            <span className="size-1.5 rounded-full bg-primary shrink-0 ml-auto mr-1" />
                          )}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-44 p-1 rounded-md border-border bg-popover text-12 shadow-overlay z-120">
                          {(
                            [
                              { id: 'all', label: 'All', icon: null },
                              { id: 'urgent', label: 'Urgent', icon: UrgentPriorityBoxIcon },
                              { id: 'high', label: 'High', icon: HighPriorityBoxIcon },
                              { id: 'medium', label: 'Medium', icon: MediumPriorityBoxIcon },
                              { id: 'low', label: 'Low', icon: LowPriorityBoxIcon },
                              { id: 'none', label: 'None', icon: NonePriorityBoxIcon },
                            ] as const
                          ).map((pr) => {
                            const IconComp = pr.icon;
                            return (
                              <DropdownMenuItem
                                key={pr.id}
                                onSelect={(e) => {
                                  e.preventDefault();
                                  setPriorityFilter(pr.id);
                                }}
                                className="flex items-center justify-between px-2 py-1.5 text-12 cursor-pointer rounded-md"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {IconComp ? (
                                    <IconComp className="size-3.5 shrink-0" />
                                  ) : (
                                    <span className="size-3.5 shrink-0" />
                                  )}
                                  <span>{pr.label}</span>
                                </div>
                                {priorityFilter === pr.id && <Check className="size-3.5 shrink-0" />}
                              </DropdownMenuItem>
                            );
                          })}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {cycleError && (
                  <div className="mx-4 mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-11 text-destructive">
                    {cycleError}
                  </div>
                )}

                {/* Scrollable Multi-select List */}
                <div
                  role="listbox"
                  aria-label="Target work items"
                  aria-multiselectable="true"
                  className="max-h-64 overflow-y-auto px-2.5 pb-2 space-y-0.5"
                >
                  {selectableItems.length === 0 ? (
                    <div className="py-8 text-center text-12 text-muted-foreground">
                      No matching work items
                    </div>
                  ) : (
                    selectableItems.map((t) => {
                      const isChecked = selectedIds.includes(t.id);
                      return (
                        <div
                          key={t.id}
                          role="option"
                          aria-selected={isChecked}
                          tabIndex={0}
                          onClick={() => toggleSelect(t.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleSelect(t.id);
                            }
                          }}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-13 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                            isChecked ? 'bg-muted/70 text-foreground' : 'text-foreground hover:bg-muted/50'
                          )}
                        >
                          <Checkbox
                            checked={isChecked}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="size-3.5 rounded-sm pointer-events-none shrink-0"
                          />
                          {t.identifier && (
                            <span className="font-mono text-11 text-muted-foreground shrink-0 tabular-nums">
                              {t.identifier}
                            </span>
                          )}
                          <span className="truncate flex-1">{t.title}</span>
                        </div>
                      );
                    })
                  )}
                </div>

                <DialogFooter className="px-4 py-3 border-t border-border bg-muted/20 flex-row justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClose}
                    className="h-8 text-12 shadow-none"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleConfirmAdd}
                    disabled={selectedIds.length === 0}
                    className="h-8 text-12 shadow-none"
                  >
                    Add{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
      )}

      {showSection && (
        <div className="rounded-md border border-border bg-background overflow-hidden">
          <div className="flex items-center justify-between px-3 h-8 bg-muted/25 border-b border-border/70">
            <div className="flex items-center gap-1.5">
              <span className="text-12 font-medium text-foreground tracking-tight">Relations</span>
              {relations.length > 0 && (
                <span className="text-11 font-mono text-muted-foreground tabular-nums">
                  {relations.length}
                </span>
              )}
            </div>

            {!isReadOnly && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setDialogOpen(true)}
                aria-label="Add relation"
                title="Add relation"
                className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Plus className="size-3.5 shrink-0" />
              </Button>
            )}
          </div>

          {openBlockedByCount > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-warning/10 border-b border-warning/25 text-foreground text-12">
              <ShieldAlert className="size-3.5 shrink-0 text-warning" />
              <span>
                Blocked by <span className="font-semibold tabular-nums">{openBlockedByCount}</span> open work item{openBlockedByCount > 1 ? 's' : ''}
              </span>
            </div>
          )}

          {relations.length > 0 && (
            <div className="divide-y divide-border/50 p-1">
              {relations.map((rel) => {
                const config = RELATION_TYPE_CONFIG[rel.type] || RELATION_TYPE_CONFIG.relates_to;
                const targetId = rel.targetId || rel.targetWorkItemId;
                const targetItem = targetId ? itemMap.get(targetId) : undefined;
                const meta = targetItem ? ItemHelpers.resolveItemMeta(targetItem, columns) : null;
                const isTargetDone = Boolean(meta?.isCompleted || targetItem?.completed);
                const isTargetCancelled = Boolean(meta?.isCancelled);
                const displayIdentifier = targetItem?.identifier || rel.targetIdentifier;
                const displayTitle = targetItem?.title || rel.targetTitle || 'Related work item';
                const isBlockingBadge = rel.type === 'blocked_by' && !isTargetDone && !isTargetCancelled;

                return (
                  <div
                    key={rel.id}
                    className="flex items-center justify-between gap-2 px-2 h-8 rounded text-12 hover:bg-muted/50 transition-colors group"
                  >
                    <button
                      type="button"
                      disabled={!onSelectItem || !targetItem}
                      onClick={() => {
                        if (targetItem && onSelectItem) onSelectItem(targetItem);
                      }}
                      className={cn(
                        'flex items-center gap-2 min-w-0 flex-1 text-left outline-none rounded-xs focus-visible:ring-1 focus-visible:ring-ring',
                        onSelectItem && targetItem ? 'cursor-pointer' : 'cursor-default'
                      )}
                    >
                      <StatusIcon
                        id={targetItem?.columnId || (isTargetDone ? 'done' : 'todo')}
                        title={meta?.colTitle}
                        group={meta?.stateGroup}
                        color={meta?.currentColor}
                        className="size-3.5 shrink-0"
                      />
                      {displayIdentifier && (
                        <span className="font-mono text-muted-foreground text-11 shrink-0 tabular-nums">
                          {displayIdentifier}
                        </span>
                      )}
                      <span
                        className={cn(
                          'truncate text-13',
                          isTargetDone || isTargetCancelled
                            ? 'text-muted-foreground'
                            : 'text-foreground group-hover:underline decoration-border underline-offset-2'
                        )}
                      >
                        {displayTitle}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-sm text-11 leading-none shrink-0',
                          isBlockingBadge
                            ? 'text-warning bg-warning/10 border border-warning/25 font-medium'
                            : rel.type === 'blocks'
                              ? 'text-destructive bg-destructive/10 border border-destructive/20 font-medium'
                              : 'text-muted-foreground bg-muted/60 font-normal'
                        )}
                      >
                        {config.label}
                      </span>

                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => onRemoveRelation(rel.id, targetId)}
                          aria-label="Remove relation"
                          className="relative opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                        >
                          <X className="size-3.5 shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
};
