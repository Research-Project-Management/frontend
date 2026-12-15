'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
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
import { getErrorMessage } from '@/shared/lib/utils';
import {
  createPersonalWorkItem,
  type PersonalProjectScope,
} from '../services/personal-work.service';

const PRIORITY_OPTIONS = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'None' },
] as const;

export interface QuickCreateWorkItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  writableProjects: PersonalProjectScope[];
}

export function QuickCreateWorkItemDialog({
  open,
  onOpenChange,
  writableProjects,
}: QuickCreateWorkItemDialogProps) {
  const queryClient = useQueryClient();
  const defaultProject = writableProjects[0];
  const defaultStateId = Array.isArray(defaultProject?.states)
    ? defaultProject.states[0]?.id ?? ''
    : '';

  const [projectId, setProjectId] = useState<string>(defaultProject?.id ?? '');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [stateId, setStateId] = useState<string>(defaultStateId);

  const selectedProject = useMemo(
    () => writableProjects.find((p) => p.id === projectId) ?? defaultProject,
    [writableProjects, projectId, defaultProject],
  );
  const resolvedProjectId = projectId || defaultProject?.id || '';
  const projectStates = useMemo(
    () => (Array.isArray(selectedProject?.states) ? selectedProject.states : []),
    [selectedProject],
  );

  const createMutation = useMutation({
    mutationFn: createPersonalWorkItem,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['personal-work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['your-work'] });
      setTitle('');
      onOpenChange(false);
      toast.success('Work item created');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to create work item');
    },
  });

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    const proj = writableProjects.find((p) => p.id === nextProjectId);
    const firstState = Array.isArray(proj?.states) ? proj.states[0]?.id ?? '' : '';
    setStateId(firstState);
  };

  const handleCreateSubmit = () => {
    const trimmed = title.trim();
    if (!trimmed || !resolvedProjectId) return;
    createMutation.mutate({
      projectId: resolvedProjectId,
      title: trimmed,
      priority,
      ...(stateId ? { stateId } : {}),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md shadow-raised-200">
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
            <Select value={resolvedProjectId} onValueChange={handleProjectChange}>
              <SelectTrigger id="quick-create-project" className="h-9 text-13 shadow-none">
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
              aria-label="Work item title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Work item title"
              className="h-9 text-13 shadow-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-12 font-medium text-foreground">
                Priority
              </span>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger aria-label="Work item priority" className="h-9 text-13 shadow-none">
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

            {projectStates.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-12 font-medium text-foreground">
                  State
                </span>
                <Select value={stateId || defaultStateId} onValueChange={setStateId}>
                  <SelectTrigger aria-label="Work item state" className="h-9 text-13 shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projectStates.map((st) => (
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
            onClick={() => onOpenChange(false)}
            className="h-8 px-3 text-12 cursor-pointer shadow-none"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!title.trim() || !resolvedProjectId || createMutation.isPending}
            onClick={handleCreateSubmit}
            className="h-8 px-4 text-12 cursor-pointer shadow-none"
          >
            {createMutation.isPending && (
              <Loader2 className="size-3.5 animate-spin shrink-0" />
            )}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
