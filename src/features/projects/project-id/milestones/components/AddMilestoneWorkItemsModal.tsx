'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ListFilter, Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Button } from '@/shared/components/ui/button';
import { contractGetPath } from '@/shared/lib/contract-api';
import { cn } from '@/shared/lib/utils';
import { Input } from "@/shared/components/ui/input";

interface ProjectWorkItemOption {
  id: string;
  identifier?: string | null;
  title: string;
  milestoneId?: string | null;
  state?: {
    name?: string;
    color?: string;
  } | null;
}

interface AddMilestoneWorkItemsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  linkedWorkItemIds: string[];
  isSubmitting?: boolean;
  onConfirm: (workItemIds: string[]) => Promise<void> | void;
}

function extractWorkItems(payload: unknown): ProjectWorkItemOption[] {
  if (Array.isArray(payload)) return payload as ProjectWorkItemOption[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.workItems)) {
      return obj.workItems as ProjectWorkItemOption[];
    }
    if (Array.isArray(obj.items)) {
      return obj.items as ProjectWorkItemOption[];
    }
    if (Array.isArray(obj.data)) {
      return obj.data as ProjectWorkItemOption[];
    }
  }
  return [];
}

export function AddMilestoneWorkItemsModal({
  open,
  onOpenChange,
  projectId,
  linkedWorkItemIds,
  isSubmitting = false,
  onConfirm,
}: AddMilestoneWorkItemsModalProps) {
  const [search, setSearch] = useState('');
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: allWorkItems = [], isLoading } = useQuery({
    queryKey: ['project-work-items-picker', projectId],
    queryFn: async () => {
      const res = await contractGetPath('/api/v1/spaces/{spaceId}/work-items', { spaceId: projectId } as never) as ProjectWorkItemOption[] | { workItems?: ProjectWorkItemOption[]; items?: ProjectWorkItemOption[]; data?: ProjectWorkItemOption[] };
      return extractWorkItems(res);
    },
    enabled: open && Boolean(projectId),
  });

  const linkedSet = useMemo(
    () => new Set(linkedWorkItemIds),
    [linkedWorkItemIds],
  );

  const stateOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allWorkItems) {
      if (linkedSet.has(item.id) || item.milestoneId) continue;
      if (item.state?.name && !map.has(item.state.name)) {
        map.set(item.state.name, item.state.color ?? '#94a3b8');
      }
    }
    return Array.from(map.entries()).map(([name, color]) => ({ name, color }));
  }, [allWorkItems, linkedSet]);

  const availableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allWorkItems.filter((item) => {
      if (linkedSet.has(item.id) || item.milestoneId) return false;
      if (
        selectedStates.length > 0 &&
        (!item.state?.name || !selectedStates.includes(item.state.name))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.identifier ?? '').toLowerCase().includes(q)
      );
    });
  }, [allWorkItems, linkedSet, search, selectedStates]);

  const toggleState = (stateName: string) => {
    setSelectedStates((prev) =>
      prev.includes(stateName)
        ? prev.filter((s) => s !== stateName)
        : [...prev, stateName],
    );
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearch('');
      setSelectedStates([]);
      setSelectedIds([]);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0) return;
    await onConfirm(selectedIds);
    setSearch('');
    setSelectedStates([]);
    setSelectedIds([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3">
          <DialogTitle className="text-15 font-semibold">
            Add work items
          </DialogTitle>
        </DialogHeader>

        <div className="px-5 pb-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search work items..."
              className="w-full h-9 pl-8 pr-3 rounded-md border border-border bg-background text-13 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
            />
          </div>
          {stateOptions.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  aria-label="Filter by state"
                  title="Filter by state"
                  variant="ghost" className={cn(
                    "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", 'relative size-9 flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0 outline-none',
                    selectedStates.length > 0 && 'bg-muted',
                  )}
                >
                  <ListFilter className="size-3.5 shrink-0" />
                  {selectedStates.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 p-1">
                {stateOptions.map((st) => {
                  const active = selectedStates.includes(st.name);
                  return (
                    <DropdownMenuItem
                      key={st.name}
                      onSelect={(e) => {
                        e.preventDefault();
                        toggleState(st.name);
                      }}
                      className="flex items-center justify-between gap-2 text-12 cursor-pointer rounded-md"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0 truncate">
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="truncate">{st.name}</span>
                      </span>
                      {active && <Check className="size-3.5 shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div className="px-3 max-h-[420px] overflow-y-auto">
          {isLoading ? (
            <div className="py-8 text-center text-12 text-muted-foreground">
              Loading work items...
            </div>
          ) : availableItems.length === 0 ? (
            <div className="py-8 text-center text-12 text-muted-foreground">
              {search.trim()
                ? 'No matching work items.'
                : 'No unassigned work items available.'}
            </div>
          ) : (
            <div className="space-y-0.5 pb-2">
              {availableItems.map((item) => {
                const checked = selectedIds.includes(item.id);
                return (
                  <Button variant="ghost"
                    key={item.id}
                    type="button"
                    onClick={() => toggleId(item.id)}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer',
                      checked ? 'bg-primary/5' : 'hover:bg-muted/60',
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'size-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                          checked
                            ? 'bg-primary border-primary text-primary-foreground'
                            : 'border-border bg-background',
                        )}
                      >
                        {checked && <Check className="size-3 stroke-[2.5]" />}
                      </span>
                      {item.identifier && (
                        <span className="font-mono text-11 text-muted-foreground tabular-nums shrink-0 w-14">
                          {item.identifier}
                        </span>
                      )}
                      <span className="text-12 text-foreground truncate">
                        {item.title}
                      </span>
                    </div>
                    {item.state?.name && (
                      <span className="inline-flex items-center gap-1.5 text-11 text-muted-foreground shrink-0">
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: item.state.color ?? 'var(--state-unstarted)',
                          }}
                        />
                        {item.state.name}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-4 flex items-center justify-between sm:justify-between">
          <span className="text-12 text-muted-foreground tabular-nums">
            {selectedIds.length > 0 ? `${selectedIds.length} selected` : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirm}
              disabled={selectedIds.length === 0 || isSubmitting}
            >
              {isSubmitting ? 'Adding...' : 'Add'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
