'use client';

import React, { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, Flag, ListFilter, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { cn } from '@/shared/lib/utils';
import {
  useCreateMilestone,
  useDeleteMilestone,
  useMilestonesQuery,
  useUpdateMilestone,
} from '../hooks/use-milestones';
import type {
  CreateMilestoneInput,
  Milestone,
  MilestoneStatus,
  UpdateMilestoneInput,
} from '../types/milestone.types';
import { MilestoneFormModal } from '../components/MilestoneFormModal';
import { MilestoneRow } from '../components/MilestoneRow';
import { Input } from '@/shared/components/ui/input';

type FilterTab = 'all' | 'active' | 'completed';

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
];

export interface MilestonesPageProps {
  spaceId?: string;
}

export function MilestonesPage({ spaceId: propSpaceId }: MilestonesPageProps = {}) {
  const params = useParams<{ projectId?: string }>();
  const projectId = propSpaceId || params?.projectId || '';

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState<Milestone | null>(null);
  const [recentlyCreatedId, setRecentlyCreatedId] = useState<string | null>(null);

  const statusQuery: MilestoneStatus | undefined =
    activeTab === 'all' ? undefined : activeTab;

  const { data, isLoading, isError, error, refetch } = useMilestonesQuery(projectId, statusQuery);
  const createMutation = useCreateMilestone(projectId);
  const updateMutation = useUpdateMilestone(projectId);
  const deleteMutation = useDeleteMilestone(projectId);

  const milestones = useMemo(() => {
    const list = data?.milestones ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.description || '').toLowerCase().includes(q),
        )
      : list;

    return [...filtered].sort((a, b) => {
      const aDone = a.status === 'completed' || a.status === 'cancelled' ? 1 : 0;
      const bDone = b.status === 'completed' || b.status === 'cancelled' ? 1 : 0;
      return aDone - bDone;
    });
  }, [data, search]);

  const hasActiveFilter = activeTab !== 'all' || search.trim().length > 0;

  const handleOpenCreate = () => {
    setEditingMilestone(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (milestone: Milestone) => {
    setEditingMilestone(milestone);
    setFormOpen(true);
  };

  const handleSubmitForm = async (
    payload: CreateMilestoneInput | UpdateMilestoneInput,
  ) => {
    try {
      if (editingMilestone) {
        await updateMutation.mutateAsync({
          milestoneId: editingMilestone.id,
          input: payload,
        });
        toast.success('Milestone updated');
      } else {
        const created = await createMutation.mutateAsync(
          payload as CreateMilestoneInput,
        );
        setRecentlyCreatedId(created.id);
        toast.success('Milestone created');
      }
      setFormOpen(false);
      setEditingMilestone(null);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to save milestone',
      );
    }
  };

  const handleToggleComplete = async (milestone: Milestone) => {
    const nextStatus: MilestoneStatus =
      milestone.status === 'completed' ? 'active' : 'completed';
    try {
      await updateMutation.mutateAsync({
        milestoneId: milestone.id,
        input: { status: nextStatus },
      });
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to update milestone',
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMilestone) return;
    try {
      await deleteMutation.mutateAsync(deletingMilestone.id);
      toast.success('Milestone deleted');
      setDeletingMilestone(null);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to delete milestone',
      );
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-background overflow-hidden">
      {/* Topbar — synced with Work Items & Stickies */}
      <header
        className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 bg-transparent shrink-0 text-13 w-full min-w-0 sticky top-0 z-20"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div
          className={cn(
            'flex items-center gap-2 min-w-0 shrink-0',
            searchOpen && 'hidden sm:flex',
          )}
        >
          <Flag className="size-4 text-foreground shrink-0" />
          <h1 className="text-13 font-semibold tracking-tight text-foreground truncate">
            Milestones
          </h1>
          {milestones.length > 0 && (
            <span className="px-1.5 py-0.5 rounded text-11 font-mono font-medium text-muted-foreground bg-muted shrink-0 tabular-nums">
              {milestones.length}
            </span>
          )}
        </div>

        <div
          className={cn(
            'flex items-center gap-1.5 sm:gap-2 min-w-0 ml-auto',
            searchOpen && 'flex-1 sm:flex-none',
          )}
        >
          {/* Expandable Search */}
          {searchOpen ? (
            <div className="flex h-8 flex-1 min-w-0 sm:flex-none sm:w-56 items-center gap-1.5 rounded-md border border-border bg-background px-2 focus-within:ring-1 focus-within:ring-ring">
              <Search className="size-3.5 shrink-0 text-muted-foreground" />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search milestones..."
                aria-label="Search milestones"
                autoFocus
                className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-full w-full min-w-0 bg-transparent text-12 text-foreground placeholder:text-muted-foreground/60 outline-none"
              />
              <Button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchOpen(false);
                }}
                aria-label="Close search"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative text-muted-foreground hover:text-foreground cursor-pointer rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSearchOpen(true)}
              aria-label="Search milestones"
              title="Search"
              className="relative size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
            >
              <Search className="size-3.5 shrink-0" />
            </Button>
          )}

          {/* Filter Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                aria-label="Filter milestones"
                title="Filter"
                className={cn(
                  'relative size-8 rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden',
                  activeTab !== 'all' && 'bg-muted',
                )}
              >
                <ListFilter className="size-3.5 shrink-0" />
                {activeTab !== 'all' && (
                  <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 p-1">
              {FILTER_TABS.map((tab) => (
                <DropdownMenuItem
                  key={tab.id}
                  onSelect={(e) => {
                    e.preventDefault();
                    setActiveTab(tab.id);
                  }}
                  className="flex items-center justify-between text-12 cursor-pointer rounded-md"
                >
                  <span>{tab.label}</span>
                  {activeTab === tab.id && <Check className="size-3.5 shrink-0" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            size="sm"
            onClick={handleOpenCreate}
            className="h-8 px-3 text-13 font-medium bg-primary text-primary-foreground hover:bg-primary-hover rounded-md cursor-pointer transition-colors shadow-none shrink-0"
          >
            <span>Add milestone</span>
          </Button>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {isLoading ? (
          <WorkspaceRowListSkeleton variant="work-items" rows={6} />
        ) : isError && milestones.length === 0 ? (
          <WorkspaceErrorState
            title="Unable to load milestones"
            error={error}
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            }
          />
        ) : milestones.length === 0 ? (
          hasActiveFilter ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 text-center px-4">
              <p className="text-13 text-muted-foreground">
                No matching milestones.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab('all');
                  setSearch('');
                  setSearchOpen(false);
                }}
                className="h-8 text-12"
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="flex h-full min-h-[360px] items-center justify-center">
              <WorkspaceEmptyState variant="milestones" />
            </div>
          )
        ) : (
          <div className="divide-y divide-border">
            {milestones.map((ms) => (
              <MilestoneRow
                key={ms.id}
                projectId={projectId}
                milestone={ms}
                defaultExpanded={ms.id === recentlyCreatedId}
                onEdit={handleOpenEdit}
                onToggleComplete={handleToggleComplete}
                onDelete={setDeletingMilestone}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <MilestoneFormModal
        open={formOpen}
        onOpenChange={(next) => {
          setFormOpen(next);
          if (!next) setEditingMilestone(null);
        }}
        initialMilestone={editingMilestone}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleSubmitForm}
      />

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deletingMilestone)}
        onOpenChange={(next) => {
          if (!next) setDeletingMilestone(null);
        }}
        title="Delete milestone"
        description={`Delete "${deletingMilestone?.name ?? ''}"? Linked work items will remain in the project.`}
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default MilestonesPage;
