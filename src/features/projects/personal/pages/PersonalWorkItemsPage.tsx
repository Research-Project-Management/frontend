'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Circle,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn, getErrorMessage } from '@/shared/lib/utils';
import { WorkItemsIcon } from '@/shared/components/icons';
import {
  createPersonalWorkItem,
  getPersonalWorkItems,
  type PersonalWorkItem,
  type ProjectStateOption,
} from '../services/personal-work.service';

const PRIORITY_OPTIONS = [
  { value: 'all', label: 'All priorities' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'None' },
] as const;

const PRIORITY_BADGE_CLASS: Record<string, string> = {
  urgent: 'text-destructive bg-destructive/10 border-destructive/20',
  high: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  medium: 'text-primary bg-primary/10 border-primary/20',
  low: 'text-muted-foreground bg-muted border-border',
  none: 'text-muted-foreground bg-muted/60 border-border',
};

function resolveState(item: PersonalWorkItem): ProjectStateOption | undefined {
  const states = Array.isArray(item.project.states) ? item.project.states : [];
  const targetId = item.stateId || item.columnId;
  return states.find((s) => s.id === targetId);
}

export default function PersonalWorkItemsPage() {
  const queryClient = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Quick Create form state
  const [newProjectId, setNewProjectId] = useState<string>('');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState('medium');
  const [newStateId, setNewStateId] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['personal-work-items', selectedProjectId],
    queryFn: () =>
      getPersonalWorkItems(
        selectedProjectId === 'all' ? undefined : selectedProjectId,
      ),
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

  const filteredItems = useMemo(() => {
    const items = data?.workItems ?? [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      const code = `${item.project.identifier ?? ''}-${item.sequenceId}`.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        code.includes(q) ||
        item.project.name.toLowerCase().includes(q)
      );
    });
  }, [data?.workItems, priorityFilter, searchQuery]);

  const openCreateModal = () => {
    const defaultProj =
      (selectedProjectId !== 'all'
        ? writableProjects.find((p) => p.id === selectedProjectId)
        : undefined) ?? writableProjects[0];
    setNewProjectId(defaultProj?.id ?? '');
    const firstState = Array.isArray(defaultProj?.states)
      ? defaultProj.states[0]?.id ?? ''
      : '';
    setNewStateId(firstState);
    setNewTitle('');
    setNewPriority('medium');
    setCreateOpen(true);
  };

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

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-border bg-background shrink-0">
        <div className="flex items-center gap-2.5">
          <WorkItemsIcon className="size-4 text-muted-foreground shrink-0" />
          <h1 className="text-sm font-semibold text-foreground tracking-tight">
            Work items
          </h1>
          <span className="text-11 px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums">
            {filteredItems.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search work items..."
              className="h-8 pl-8 text-12"
            />
          </div>

          <Select
            value={selectedProjectId}
            onValueChange={setSelectedProjectId}
          >
            <SelectTrigger className="h-8 w-44 text-12">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-8 w-36 text-12">
              <SlidersHorizontal className="size-3.5 text-muted-foreground mr-1.5 shrink-0" />
              <SelectValue placeholder="All priorities" />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            size="sm"
            disabled={writableProjects.length === 0}
            onClick={openCreateModal}
            className="h-8 px-3 text-12 cursor-pointer"
          >
            <Plus className="size-3.5" />
            New work item
          </Button>
        </div>
      </div>

      {/* Main list */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-13 text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin shrink-0" />
            Loading work items...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <WorkItemsIcon className="size-8 text-muted-foreground/50" />
            <p className="text-13 font-medium text-foreground">
              No work items found
            </p>
            <p className="text-12 text-muted-foreground max-w-sm">
              {projects.length === 0
                ? 'Create or join a project to start tracking work items.'
                : 'Try adjusting your project or priority filters, or create a new work item.'}
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-border divide-y divide-border bg-card overflow-hidden">
            {filteredItems.map((item) => {
              const state = resolveState(item);
              const identifier = `${item.project.identifier ?? 'ITEM'}-${item.sequenceId}`;
              const priorityStyle =
                PRIORITY_BADGE_CLASS[item.priority] ?? PRIORITY_BADGE_CLASS.none;

              return (
                <Link
                  key={item.id}
                  href={`/projects/${item.projectId}/work-items`}
                  className="group flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="text-11 font-mono text-muted-foreground shrink-0 w-20 truncate">
                      {identifier}
                    </span>
                    <span className="text-13 font-medium text-foreground truncate">
                      {item.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-11 px-2 py-0.5 rounded-md border border-border bg-muted/50 text-muted-foreground max-w-36 truncate">
                      {item.project.name}
                    </span>

                    {state && (
                      <span className="inline-flex items-center gap-1.5 text-11 px-2 py-0.5 rounded-md border border-border bg-background text-foreground">
                        <Circle
                          className="size-2 shrink-0 fill-current"
                          style={{ color: state.color || 'currentColor' }}
                        />
                        {state.name}
                      </span>
                    )}

                    <span
                      className={cn(
                        'text-11 px-2 py-0.5 rounded-md border capitalize',
                        priorityStyle,
                      )}
                    >
                      {item.priority || 'none'}
                    </span>

                    <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Create Work Item Modal (writable projects only) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              New work item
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
                    {PRIORITY_OPTIONS.filter((o) => o.value !== 'all').map(
                      (opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ),
                    )}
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
