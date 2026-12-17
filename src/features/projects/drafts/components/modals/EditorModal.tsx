'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { Switch } from '@/shared/components/ui/switch';
import {
  ChevronDown,
  Tag,
  Calendar,
  Folder,
} from 'lucide-react';
import { StatusIcon } from '@/shared/components/icons';
import {
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';
import type { Priority } from '@/features/projects/project-id/work-items/types/item.types';
import type { WorkItemDraft } from '../../types/draft.types';

export interface EditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  draft?: WorkItemDraft | null;
  projects: Array<{
    id: string;
    name: string;
    identifier?: string;
    workItemColumns?: Array<{ id: string; name: string; color?: string }>;
    columns?: Array<{ id: string; name: string; color?: string }>;
  }>;
  onSave: (data: {
    title: string;
    description: string;
    priority: Priority;
    columnId?: string;
    projectId?: string;
    labels?: string[];
    startDate?: string;
    dueDate?: string;
  }) => Promise<void>;
  isSaving: boolean;
}

const PRIORITY_OPTIONS: Array<{ key: Priority; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'none', label: 'None', icon: NonePriorityBoxIcon },
  { key: 'low', label: 'Low', icon: LowPriorityBoxIcon },
  { key: 'medium', label: 'Medium', icon: MediumPriorityBoxIcon },
  { key: 'high', label: 'High', icon: HighPriorityBoxIcon },
  { key: 'urgent', label: 'Urgent', icon: UrgentPriorityBoxIcon },
];

const STATE_OPTIONS = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'todo', label: 'Todo' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];

export const EditorModal: React.FC<EditorModalProps> = ({
  isOpen,
  onClose,
  draft,
  projects,
  onSave,
  isSaving,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('none');
  const [columnName, setColumnName] = useState('Backlog');
  const [columnId, setColumnId] = useState<string | undefined>(undefined);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [labels, setLabels] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [createMore, setCreateMore] = useState(false);
  const [isEditingDesc, setIsEditingDesc] = useState(false);

  // Label input helper in popover
  const [newLabelText, setNewLabelText] = useState('');
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  useEffect(() => {
    if (isOpen) {
      const currentProjects = projectsRef.current;
      if (draft) {
        const targetProjId = draft.projectId || currentProjects[0]?.id || '';
        const targetProj = currentProjects.find((p) => p.id === targetProjId);
        const projCols = targetProj?.workItemColumns || targetProj?.columns || [];
        const matchedCol = projCols.find((c) => c.id === draft.columnId) ||
          STATE_OPTIONS.find((s) => s.key === draft.columnId);
        setTitle(draft.title || '');
        setDescription(draft.description || draft.content || '');
        setPriority(draft.priority || 'none');
        setColumnName(
          matchedCol
            ? ('name' in matchedCol ? matchedCol.name : matchedCol.label)
            : draft.columnId && !/^[0-9a-f-]{32,36}$/i.test(draft.columnId)
              ? draft.columnId.charAt(0).toUpperCase() + draft.columnId.slice(1).replace(/_/g, ' ')
              : 'Backlog'
        );
        setColumnId(draft.columnId || undefined);
        setSelectedProjectId(targetProjId);
        setLabels(draft.labels || []);
        setStartDate(draft.startDate ? draft.startDate.split('T')[0] : '');
        setDueDate(draft.dueDate ? draft.dueDate.split('T')[0] : '');
        setCreateMore(false);
        setIsEditingDesc(Boolean(draft.description || draft.content));
      } else {
        setTitle('');
        setDescription('');
        setPriority('none');
        setColumnName('Backlog');
        setColumnId(undefined);
        setSelectedProjectId(currentProjects[0]?.id || '');
        setLabels([]);
        setStartDate('');
        setDueDate('');
        setIsEditingDesc(false);
      }
    }
  }, [isOpen, draft]);

  useEffect(() => {
    if (isOpen && !draft && !selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [isOpen, draft, selectedProjectId, projects]);

  const currentProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const availableStates = React.useMemo(() => {
    const projCols = currentProject?.workItemColumns || currentProject?.columns;
    if (projCols && projCols.length > 0) {
      return projCols.map((c) => ({ key: c.id, label: c.name }));
    }
    return STATE_OPTIONS;
  }, [currentProject]);

  const handleSave = async () => {
    const finalTitle = title.trim();
    if (!finalTitle) return;

    await onSave({
      title: finalTitle,
      description: description.trim(),
      priority,
      columnId: columnId || availableStates[0]?.key || 'backlog',
      projectId: selectedProjectId || undefined,
      labels,
      startDate: startDate || undefined,
      dueDate: dueDate || undefined,
    });

    if (createMore && !draft) {
      setTitle('');
      setDescription('');
      setLabels([]);
      setStartDate('');
      setDueDate('');
      setIsEditingDesc(false);
    } else {
      onClose();
    }
  };

  const handleAddLabel = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && newLabelText.trim()) {
      e.preventDefault();
      if (!labels.includes(newLabelText.trim())) {
        setLabels([...labels, newLabelText.trim()]);
      }
      setNewLabelText('');
    }
  };

  const handleRemoveLabel = (lbl: string) => {
    setLabels(labels.filter((l) => l !== lbl));
  };

  const CurrentPriorityIcon =
    PRIORITY_OPTIONS.find((p) => p.key === priority)?.icon || NonePriorityBoxIcon;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] flex flex-col p-0 overflow-hidden bg-background border border-border rounded-md shadow-raised-200">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          {/* Header */}
          <DialogHeader className="p-0 space-y-0 text-left">
            <DialogTitle className="text-16 font-semibold tracking-tight text-foreground">
              {draft ? 'Edit draft' : 'Create a draft'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Create or edit a work item draft with project details and priority.
            </DialogDescription>
          </DialogHeader>

          {/* Project Picker Pill */}
          <div className="mt-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer relative before:absolute before:-inset-1 md:before:hidden"
                >
                  <Folder className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate max-w-44">{currentProject?.name || 'Select project'}</span>
                  <ChevronDown className="size-3 text-muted-foreground shrink-0 ml-0.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 bg-background border border-border shadow-overlay">
                {projects.map((proj) => (
                  <DropdownMenuItem
                    key={proj.id}
                    onClick={() => {
                      if (proj.id !== selectedProjectId) {
                        setSelectedProjectId(proj.id);
                        setColumnId(undefined);
                        setColumnName('Backlog');
                      }
                    }}
                    className="flex items-center gap-2 cursor-pointer text-12"
                  >
                    <Folder className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{proj.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Title Input */}
          <div className="mt-3.5">
            <Input
              type="text"
              aria-label="Draft title"
              autoFocus
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-9 px-3 text-14 font-medium rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-shadow"
            />
          </div>

          {/* Description Box */}
          <div className="mt-3">
            <div
              onClick={() => setIsEditingDesc(true)}
              className="min-h-36 p-3 rounded-md border border-border bg-background text-13 text-foreground transition-colors cursor-text focus-within:ring-1 focus-within:ring-ring"
            >
              {isEditingDesc || description ? (
                <Textarea
                  placeholder="Click to add description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full min-h-32 p-0 border-0 shadow-none focus-visible:ring-0 resize-none text-13 text-foreground placeholder:text-muted-foreground leading-relaxed"
                  autoFocus={isEditingDesc}
                />
              ) : (
                <span className="text-muted-foreground text-13 select-none">
                  Click to add description
                </span>
              )}
            </div>
          </div>

          {/* Property Pills Row */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {/* Column / State Pill */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-normal text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  <StatusIcon title={columnName} id={columnId} className="size-3.5 shrink-0" />
                  <span>{columnName}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-40 bg-background border border-border shadow-overlay">
                {availableStates.map((col) => (
                  <DropdownMenuItem
                    key={col.key}
                    onClick={() => {
                      setColumnName(col.label);
                      setColumnId(col.key);
                    }}
                    className="flex items-center gap-2 text-12 cursor-pointer"
                  >
                    <StatusIcon title={col.label} id={col.key} className="size-3.5 shrink-0" />
                    <span>{col.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Priority Pill with PriorityBoxIcon */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-normal text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  <CurrentPriorityIcon className="size-3.5 shrink-0" />
                  <span className="capitalize">{priority}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-36 bg-background border border-border shadow-overlay">
                {PRIORITY_OPTIONS.map((p) => {
                  const Icon = p.icon;
                  return (
                    <DropdownMenuItem
                      key={p.key}
                      onClick={() => setPriority(p.key)}
                      className="flex items-center gap-2 text-12 capitalize cursor-pointer"
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span>{p.label}</span>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Labels Pill */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-normal text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{labels.length > 0 ? labels.join(', ') : 'Labels'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-60 p-2.5 bg-background border border-border shadow-overlay">
                <div className="flex flex-col gap-2">
                  <Input
                    placeholder="Add label & press enter..."
                    value={newLabelText}
                    onChange={(e) => setNewLabelText(e.target.value)}
                    onKeyDown={handleAddLabel}
                    className="h-7 text-12"
                  />
                  {labels.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {labels.map((lbl) => (
                        <span
                          key={lbl}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-muted text-foreground text-11"
                        >
                          {lbl}
                          <Button
                            type="button"
                            aria-label={`Remove label ${lbl}`}
                            onClick={() => handleRemoveLabel(lbl)}
                            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:text-destructive text-11 cursor-pointer"
                          >
                            ×
                          </Button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            {/* Start Date Pill */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-normal text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{startDate || 'Start date'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-2 bg-background border border-border shadow-overlay">
                <Input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-auto w-auto text-12 bg-background border border-border rounded-sm p-1 text-foreground"
                />
              </PopoverContent>
            </Popover>

            {/* Due Date Pill */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-normal text-foreground inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{dueDate || 'Due date'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-2 bg-background border border-border shadow-overlay">
                <Input
                  type="date"
                  aria-label="Due date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-auto w-auto text-12 bg-background border border-border rounded-sm p-1 text-foreground"
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-border bg-background">
          {/* Create More Toggle (create mode only) */}
          {!draft ? (
            <div className="flex items-center gap-2 select-none">
              <Switch
                size="sm"
                checked={createMore}
                onCheckedChange={setCreateMore}
                id="create-more-toggle"
              />
              <label
                htmlFor="create-more-toggle"
                className="text-12 text-foreground font-medium cursor-pointer"
              >
                Create more
              </label>
            </div>
          ) : (
            <div />
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSaving}
              className="h-8 px-3 text-12 font-medium rounded-md border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              Discard
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={!title.trim() || isSaving}
              className="h-8 px-3.5 text-12 font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary-hover transition-colors shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              {isSaving ? 'Saving...' : 'Save to Drafts'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EditorModal;
