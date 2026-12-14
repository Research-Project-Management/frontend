'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { getErrorMessage } from '@/shared/lib/utils';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Topbar } from '@/features/projects/project-id/work-items/components/layout/Topbar';
import { ViewContainer } from '@/features/projects/project-id/work-items/components/layout/ViewContainer';
import {
  DEFAULT_DISPLAY_OPTIONS,
  type Column,
  type DisplayOptions,
  type DisplayPropertyKey,
  type Item,
  type Priority,
  type ViewMode,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  createPersonalWorkItem,
  getPersonalWorkItems,
  type PersonalWorkItem,
} from '../services/personal-work.service';

const PERSONAL_STATE_COLUMNS: Column[] = [
  { id: 'backlog', name: 'Backlog', title: 'Backlog', group: 'backlog', color: '#6B7280', sequence: 0, isDefault: true },
  { id: 'unstarted', name: 'Todo', title: 'Todo', group: 'unstarted', color: '#94A3B8', sequence: 1, isDefault: false },
  { id: 'started', name: 'In Progress', title: 'In Progress', group: 'started', color: '#D97706', sequence: 2, isDefault: false },
  { id: 'completed', name: 'Done', title: 'Done', group: 'completed', color: '#1A7F37', sequence: 3, isDefault: false },
  { id: 'cancelled', name: 'Cancelled', title: 'Cancelled', group: 'cancelled', color: '#9CA3AF', sequence: 4, isDefault: false },
];

const PRIORITY_OPTIONS = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'None' },
] as const;

const PRIORITY_RANK: Record<string, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

function toWorkItem(item: PersonalWorkItem): Item {
  const states = Array.isArray(item.project.states) ? item.project.states : [];
  const rawState = states.find((s) => s.id === (item.stateId || item.columnId));
  const groupId = rawState?.group || 'backlog';

  return {
    id: item.id,
    projectId: item.projectId,
    identifier: item.identifier ?? undefined,
    title: item.title,
    content: '',
    description: '',
    relations: [],
    columnId: groupId,
    stateId: groupId,
    priority: (item.priority || 'none') as Priority,
    startDate: item.startDate ?? null,
    dueDate: item.dueDate,
    updatedAt: item.updatedAt,
    createdAt: item.createdAt ?? item.updatedAt,
    assignees: item.assignee
      ? [
          {
            id: item.assignee.id,
            name: item.assignee.name || 'User',
            avatar: item.assignee.avatar,
          },
        ]
      : [],
    assigneeId: item.assignee?.id ?? null,
    assigneeIds: item.assignee ? [item.assignee.id] : [],
    labels: [],
    attachments: {},
    completed: groupId === 'completed',
    rank: 0,
    subItems: [],
    childWorkItems: [],
  };
}

export default function PersonalWorkItemsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selectedColumnIds, setSelectedColumnIds] = useState<string[]>([]);
  const [selectedPriorities, setSelectedPriorities] = useState<Priority[]>([]);
  const [displayOptions, setDisplayOptions] = useState<DisplayOptions>(
    DEFAULT_DISPLAY_OPTIONS,
  );
  const [displayOpen, setDisplayOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [newProjectId, setNewProjectId] = useState<string>('');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState('medium');
  const [newStateId, setNewStateId] = useState<string>('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['personal-work-items'],
    queryFn: () => getPersonalWorkItems(),
    staleTime: 30_000,
  });

  const projects = useMemo(() => data?.projects ?? [], [data?.projects]);
  const writableProjects = useMemo(
    () => projects.filter((p) => p.canWrite),
    [projects],
  );

  const selectedCreateProject = useMemo(
    () => writableProjects.find((p) => p.id === newProjectId),
    [writableProjects, newProjectId],
  );
  const createProjectStates = useMemo(
    () =>
      Array.isArray(selectedCreateProject?.states)
        ? selectedCreateProject.states
        : [],
    [selectedCreateProject],
  );

  const allItems = useMemo(
    () => (data?.workItems ?? []).map(toWorkItem),
    [data?.workItems],
  );

  const activeFilteredItems = useMemo(() => {
    const filtered = allItems.filter((item) => {
      if (
        selectedProjectIds.length > 0 &&
        !selectedProjectIds.includes(item.projectId)
      ) {
        return false;
      }
      if (
        selectedColumnIds.length > 0 &&
        !selectedColumnIds.includes(item.columnId)
      ) {
        return false;
      }
      if (
        selectedPriorities.length > 0 &&
        !selectedPriorities.includes(item.priority || 'none')
      ) {
        return false;
      }
      return true;
    });

    const dir = displayOptions.orderDirection === 'asc' ? 1 : -1;
    const orderBy = displayOptions.orderBy;
    if (orderBy === 'manual') return filtered;

    return [...filtered].sort((a, b) => {
      if (orderBy === 'priority') {
        return (
          ((PRIORITY_RANK[a.priority || 'none'] ?? 0) -
            (PRIORITY_RANK[b.priority || 'none'] ?? 0)) *
          dir
        );
      }
      if (orderBy === 'dueDate') {
        const ta = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return (ta - tb) * dir;
      }
      const field = orderBy === 'createdAt' ? 'createdAt' : 'updatedAt';
      const ta = a[field] ? new Date(a[field] as string).getTime() : 0;
      const tb = b[field] ? new Date(b[field] as string).getTime() : 0;
      return (ta - tb) * dir;
    });
  }, [
    allItems,
    selectedProjectIds,
    selectedColumnIds,
    selectedPriorities,
    displayOptions.orderBy,
    displayOptions.orderDirection,
  ]);

  const itemsByColumnId = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const col of PERSONAL_STATE_COLUMNS) {
      map.set(col.id, []);
    }
    for (const item of activeFilteredItems) {
      const bucket = map.get(item.columnId) ?? map.get('backlog');
      bucket?.push(item);
    }
    return map;
  }, [activeFilteredItems]);

  const visibleColumns = useMemo(() => {
    if (displayOptions.showEmptyGroups) return PERSONAL_STATE_COLUMNS;
    return PERSONAL_STATE_COLUMNS.filter(
      (col) => (itemsByColumnId.get(col.id)?.length ?? 0) > 0,
    );
  }, [displayOptions.showEmptyGroups, itemsByColumnId]);

  const emptyLabelMap = useMemo(() => new Map(), []);
  const emptySelectedIds = useMemo<string[]>(() => [], []);

  const openCreateModal = useCallback(() => {
    const defaultProj = writableProjects[0];
    setNewProjectId(defaultProj?.id ?? '');
    const firstState = Array.isArray(defaultProj?.states)
      ? defaultProj.states[0]?.id ?? ''
      : '';
    setNewStateId(firstState);
    setNewTitle('');
    setNewPriority('medium');
    setCreateOpen(true);
  }, [writableProjects]);

  const handleProjectChangeInModal = (projId: string) => {
    setNewProjectId(projId);
    const proj = writableProjects.find((p) => p.id === projId);
    const firstState = Array.isArray(proj?.states)
      ? proj.states[0]?.id ?? ''
      : '';
    setNewStateId(firstState);
  };

  const createMutation = useMutation({
    mutationFn: createPersonalWorkItem,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['personal-work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['your-work'] });
      setCreateOpen(false);
      setNewTitle('');
      toast.success('Work item created');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to create work item');
    },
  });

  const handleCreateSubmit = () => {
    const trimmed = newTitle.trim();
    if (!trimmed || !newProjectId) return;
    createMutation.mutate({
      projectId: newProjectId,
      title: trimmed,
      priority: newPriority,
      ...(newStateId ? { stateId: newStateId } : {}),
    });
  };

  const handleOpenItem = useCallback(
    (item: Item) => {
      if (item.projectId) {
        router.push(`/projects/${item.projectId}/work-items?itemId=${encodeURIComponent(item.id)}`);
      }
    },
    [router],
  );

  const updateDisplayProperty = useCallback(
    (prop: DisplayPropertyKey, value: boolean) => {
      setDisplayOptions((prev) => ({
        ...prev,
        properties: { ...prev.properties, [prop]: value },
      }));
    },
    [],
  );

  const noop = useCallback(() => {}, []);

  const selectedProjectLabel =
    selectedProjectIds.length === 0
      ? 'All projects'
      : selectedProjectIds.length === 1
        ? projects.find((p) => p.id === selectedProjectIds[0])?.name ??
          '1 project'
        : `${selectedProjectIds.length} projects`;

  const toggleProjectFilter = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId],
    );
  };

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      <Topbar
        title="Work items"
        count={activeFilteredItems.length}
        items={allItems}
        columns={PERSONAL_STATE_COLUMNS}
        viewMode={viewMode}
        onViewChange={setViewMode}
        extraControls={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Filter by project"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground transition-colors shrink-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="truncate max-w-[140px]">
                  {selectedProjectLabel}
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 p-1 rounded-md border border-border bg-popover shadow-overlay space-y-0.5"
            >
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  setSelectedProjectIds([]);
                }}
                className="flex items-center gap-2 text-12 cursor-pointer"
              >
                <Checkbox
                  checked={selectedProjectIds.length === 0}
                  className="pointer-events-none shrink-0"
                />
                <span>All projects</span>
              </DropdownMenuItem>
              {projects.map((p) => {
                const isChecked = selectedProjectIds.includes(p.id);
                return (
                  <DropdownMenuItem
                    key={p.id}
                    onSelect={(e) => {
                      e.preventDefault();
                      toggleProjectFilter(p.id);
                    }}
                    className="flex items-center gap-2 text-12 cursor-pointer"
                  >
                    <Checkbox
                      checked={isChecked}
                      className="pointer-events-none shrink-0"
                    />
                    <span className="truncate">{p.name}</span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        }
        selectedColumnIds={selectedColumnIds}
        onToggleColumn={(colId) =>
          setSelectedColumnIds((prev) =>
            prev.includes(colId)
              ? prev.filter((id) => id !== colId)
              : [...prev, colId],
          )
        }
        selectedPriorities={selectedPriorities}
        onTogglePriority={(p) =>
          setSelectedPriorities((prev) =>
            prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
          )
        }
        onClearAllFilters={() => {
          setSelectedProjectIds([]);
          setSelectedColumnIds([]);
          setSelectedPriorities([]);
        }}
        displayOptions={displayOptions}
        onDisplayOptionsChange={setDisplayOptions}
        onPropertyToggle={(prop) =>
          updateDisplayProperty(prop, !displayOptions.properties[prop])
        }
        displayOpen={displayOpen}
        onDisplayOpenChange={setDisplayOpen}
        onAddItem={openCreateModal}
        isReadOnly={writableProjects.length === 0}
      />

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {isLoading ? (
          <WorkspaceRowListSkeleton variant="work-items" rows={10} />
        ) : isError ? (
          <div className="p-6">
            <WorkspaceErrorState
              title="Unable to load work items"
              description="An error occurred while loading work items across your projects."
              error={
                error instanceof Error
                  ? error
                  : new Error('Failed to load work items')
              }
            />
          </div>
        ) : (
          <ViewContainer
            viewMode={viewMode}
            isArchivedEmpty={false}
            isProjectEmpty={allItems.length === 0}
            hasActiveFilters={selectedProjectIds.length > 0 || selectedColumnIds.length > 0 || selectedPriorities.length > 0}
            onClearAllFilters={() => { setSelectedProjectIds([]); setSelectedColumnIds([]); setSelectedPriorities([]); }}
            onDisableArchived={noop}
            onCreateItemFromEmpty={openCreateModal}
            isReadOnly={true}
            projectId=""
            activeFilteredItems={activeFilteredItems}
            itemsByColumnId={itemsByColumnId}
            visibleColumns={visibleColumns}
            columns={PERSONAL_STATE_COLUMNS}
            displayOptions={displayOptions}
            currentUserId={user?.id}
            members={[]}
            labels={[]}
            labelMap={emptyLabelMap}
            selectedIds={emptySelectedIds}
            onToggleSelect={noop}
            onSelectAll={noop}
            onOpenAddDialog={openCreateModal}
            onOpenEditDialog={handleOpenItem}
            onDeleteItem={noop}
            onDuplicateItem={noop}
            onMoveItem={noop}
            onReorderItem={noop}
            onQuickUpdateItem={noop}
            onQuickUpdateItemFromCard={noop}
            onAssignExistingItemsToDate={noop}
            updateDisplayProperty={updateDisplayProperty}
            onDisplayOptionsChange={setDisplayOptions}
          />
        )}
      </div>

      {/* Quick Create Work Item Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Add work item
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label
                htmlFor="quick-create-project"
                className="text-12 font-medium text-foreground"
              >
                Project
              </label>
              <Select
                value={newProjectId}
                onValueChange={handleProjectChangeInModal}
              >
                <SelectTrigger id="quick-create-project" className="h-9 text-13">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {writableProjects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="quick-create-title"
                className="text-12 font-medium text-foreground"
              >
                Title
              </label>
              <Input
                id="quick-create-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Work item title"
                className="h-9 text-13"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-12 font-medium text-foreground">
                  Priority
                </span>
                <Select value={newPriority} onValueChange={setNewPriority}>
                  <SelectTrigger className="h-9 text-13">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {createProjectStates.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-12 font-medium text-foreground">
                    State
                  </span>
                  <Select value={newStateId} onValueChange={setNewStateId}>
                    <SelectTrigger className="h-9 text-13">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {createProjectStates.map((st) => (
                        <SelectItem key={st.id} value={st.id}>
                          {st.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCreateOpen(false)}
              className="h-8 px-3 text-12 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                !newTitle.trim() || !newProjectId || createMutation.isPending
              }
              onClick={handleCreateSubmit}
              className="h-8 px-4 text-12 cursor-pointer"
            >
              {createMutation.isPending && (
                <Loader2 className="size-3.5 animate-spin shrink-0" />
              )}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
