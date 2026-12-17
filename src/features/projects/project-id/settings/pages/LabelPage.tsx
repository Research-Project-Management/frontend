'use client';

import React, { useState, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';
import dynamic from 'next/dynamic';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/shared/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';

const ConfirmDeleteDialog = dynamic(
  () =>
    import('@/shared/components/ui/confirm-delete-dialog').then(
      (m) => m.ConfirmDeleteDialog
    ),
  { ssr: false }
);
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  Tag,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/shared/lib/utils';
import {
  useProjectLabels,
  useCreateProjectLabel,
  useUpdateProjectLabel,
  useDeleteProjectLabel,
  useReorderProjectLabels,
} from '../hooks/use-label';
import type { Label } from '../types/label.types';

// ── Color Preset Palette ──────────────────────────────────────────────────

export const COLOR_PALETTE = [
  { name: 'Red', hex: '#ef4444' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Orange', hex: '#f97316' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Blue', hex: '#0c66e4' },
  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Slate', hex: '#64748b' },
];

// ── Tab Configurations ───────────────────────────────────────────────────

export type SubsystemTab = 'work_item' | 'library' | 'page';

interface TabConfig {
  id: SubsystemTab;
  label: string;
  emptyTitle: string;
  emptyDescription: string;
}

const TAB_CONFIGS: Record<SubsystemTab, TabConfig> = {
  work_item: {
    id: 'work_item',
    label: 'Work Items',
    emptyTitle: 'No work item labels yet',
    emptyDescription:
      'Create labels to categorize tasks, bug reports, and experiment runs for this project.',
  },
  library: {
    id: 'library',
    label: 'Library',
    emptyTitle: 'No library labels yet',
    emptyDescription:
      'Create labels to organize research papers, citations, and literature collections.',
  },
  page: {
    id: 'page',
    label: 'Pages',
    emptyTitle: 'No page labels yet',
    emptyDescription:
      'Create labels to tag pages, milestone revisions, and work items.',
  },
};

// ── Empty State 3D Illustration ──────────────────────────────────────────

function EmptyStateIllustration({ className }: { className?: string }) {
  return (
    <svg
      width="96"
      height="96"
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect
        x="36"
        y="14"
        width="44"
        height="56"
        rx="8"
        className="stroke-border/50 fill-muted/30"
        strokeWidth="1.5"
      />
      <rect
        x="28"
        y="22"
        width="44"
        height="56"
        rx="8"
        className="stroke-border fill-card"
        strokeWidth="1.5"
      />
      <rect
        x="20"
        y="30"
        width="44"
        height="56"
        rx="8"
        className="stroke-border fill-background"
        strokeWidth="1.5"
      />
      <g transform="translate(34, 48) scale(0.68)">
        <path
          d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8 8a2 2 0 0 0 2.828 0l7.172-7.172a2 2 0 0 0 0-2.828l-8-8z"
          className="stroke-muted-foreground/50"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle
          cx="7"
          cy="7"
          r="1.5"
          className="fill-muted-foreground/50"
        />
      </g>
    </svg>
  );
}

// ── Sortable Label Row (@dnd-kit/sortable) ───────────────────────────────

interface SortableLabelRowProps {
  label: Label;
  canReorder: boolean;
  onEdit: (label: Label) => void;
  onDelete: (label: Label) => void;
}

function SortableLabelRow({
  label,
  canReorder,
  onEdit,
  onDelete,
}: SortableLabelRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: label.id, disabled: !canReorder });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(canReorder ? attributes : {})}
      {...(canReorder ? listeners : {})}
      className={cn(
        'relative bg-background hover:bg-muted/40 px-4 py-2.5 min-h-10 flex items-center justify-between transition-colors group select-none',
        canReorder && 'cursor-grab active:cursor-grabbing touch-none',
        isDragging && 'opacity-30 bg-muted/40',
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-3">
        <Tag
          className="size-3.5 shrink-0 fill-current"
          style={{ color: label.color || '#ef4444' }}
        />
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0 flex-1">
          <span className="text-13 font-medium text-foreground truncate">
            {label.name}
          </span>
          {label.description && (
            <span className="text-12 text-muted-foreground truncate hidden md:inline-block max-w-md">
              {label.description}
            </span>
          )}
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            className="relative size-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="More label options"
          >
            <MoreHorizontal className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36 p-1 shadow-overlay">
          <DropdownMenuItem
            onClick={() => onEdit(label)}
            className="cursor-pointer gap-2 text-12 py-1.5 rounded-md"
          >
            <Pencil className="size-3.5 text-muted-foreground" />
            <span>Edit label</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDelete(label)}
            className="cursor-pointer gap-2 text-12 py-1.5 rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
          >
            <Trash2 className="size-3.5" />
            <span>Delete label</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ── Inline Form Component (for Add & Edit) ───────────────────────────────

interface LabelInlineFormProps {
  initialName?: string;
  initialColor?: string;
  initialDescription?: string;
  placeholder?: string;
  submitLabel?: string;
  onSubmit: (name: string, color: string, description?: string) => Promise<void> | void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

function LabelInlineForm({
  initialName = '',
  initialColor = '#0c66e4',
  initialDescription = '',
  placeholder = 'Label name',
  submitLabel = 'Add',
  onSubmit,
  onCancel,
  isSubmitting = false,
}: LabelInlineFormProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [description, setDescription] = useState(initialDescription);
  const [isColorOpen, setIsColorOpen] = useState(false);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim() || isSubmitting) return;
    onSubmit(name.trim(), color, description.trim() || undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 w-full">
      {/* Row 1: Uniform 36px (h-9) Color Swatch + Label Name + Description */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(220px,280px)_1fr] gap-2.5 w-full">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Color Picker Popover */}
          <Popover open={isColorOpen} onOpenChange={setIsColorOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                aria-label="Choose label color"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-9 rounded-md border border-border bg-background flex items-center justify-center hover:bg-muted/50 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                title="Choose color"
              >
                <span
                  className="size-3.5 rounded-full ring-1 ring-border/30 shrink-0"
                  style={{ backgroundColor: color }}
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-2.5 bg-popover border-border shadow-overlay">
              <div className="grid grid-cols-6 gap-2">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={c.name}
                    onClick={() => {
                      setColor(c.hex);
                      setIsColorOpen(false);
                    }}
                    className={cn(
                      "relative size-6 rounded-full transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ring-offset-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden",
                      color.toLowerCase() === c.hex.toLowerCase() && "ring-2 ring-primary ring-offset-2 scale-105"
                    )}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                  >
                    {color.toLowerCase() === c.hex.toLowerCase() && (
                      <Check className="size-3 text-white stroke-[3]" />
                    )}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {/* Name Input (36px h-9 per DESIGN.md) */}
          <Input
            autoFocus
            aria-label="Label name"
            placeholder={placeholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onCancel();
              }
            }}
            maxLength={255}
            className="flex-1 min-w-0 h-9 text-13 bg-background border-border rounded-md px-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {/* Description Input (upgraded from tiny h-7 text-12 to standard h-9 text-13) */}
        <Input
          aria-label="Label description"
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          maxLength={500}
          className="w-full min-w-0 h-9 text-13 bg-background border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      {/* Row 2: Bottom-Right Form Actions (Cancel + Add / Save) */}
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          className="relative h-8 px-3 text-12 font-medium rounded-md border-border bg-background hover:bg-muted text-foreground cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
        >
          Cancel
        </Button>

        <Button
          type="submit"
          size="sm"
          disabled={!name.trim() || isSubmitting}
          className="relative h-8 px-3.5 text-12 font-medium cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

// ── Main Page Component ──────────────────────────────────────────────────

export default function LabelPage() {
  const { projectId } = useParams() as { projectId: string };
  const { project, isLoading: isLoadingProject, isError } = useProjectDetails(projectId);

  // Subsystem Tab State (Default: Work Items)
  const [activeTab, setActiveTab] = useState<SubsystemTab>('work_item');
  const currentTabConfig = TAB_CONFIGS[activeTab];

  // Fetch all labels for the project
  const { data: allLabels = [], isLoading: isLoadingLabels } = useProjectLabels(projectId);

  const createMutation = useCreateProjectLabel(projectId);
  const updateMutation = useUpdateProjectLabel(projectId);
  const deleteMutation = useDeleteProjectLabel(projectId);
  const reorderMutation = useReorderProjectLabels(projectId);

  // Search Query
  const [searchQuery, setSearchQuery] = useState('');

  // Creation & Editing States
  const [isCreating, setIsCreating] = useState(false);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);

  // Delete State
  const [deletingLabel, setDeletingLabel] = useState<Label | null>(null);

  // Collapsible search state
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isSearching = isSearchExpanded || Boolean(searchQuery);

  // Drag-and-drop reorder state (@dnd-kit/sortable)
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // Filter labels for active tab
  const tabLabels = useMemo(() => {
    return allLabels.filter((l) => {
      const t = (l.type || 'work_item') as SubsystemTab;
      return t === activeTab;
    });
  }, [allLabels, activeTab]);

  const canReorder = !searchQuery.trim() && tabLabels.length > 1;

  const filteredLabels = useMemo(() => {
    if (!searchQuery.trim()) return tabLabels;
    const q = searchQuery.toLowerCase().trim();
    return tabLabels.filter((l) => l.name.toLowerCase().includes(q));
  }, [tabLabels, searchQuery]);

  // ── Tab Switching Handler ────────────────────────────────────────────────
  const handleTabChange = (tab: SubsystemTab) => {
    setActiveTab(tab);
    setIsCreating(false);
    setEditingLabelId(null);
    setSearchQuery('');
    setIsSearchExpanded(false);
    setActiveDragId(null);
  };

  // ── Actions ─────────────────────────────────────────────────────────────

  const handleCreateLabel = async (name: string, color: string, description?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const isDuplicate = tabLabels.some(
      (l) => l.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      toast.error(`A label named "${trimmed}" already exists in ${currentTabConfig.label}`);
      return;
    }

    try {
      await createMutation.mutateAsync({
        name: trimmed,
        color,
        description,
        type: activeTab,
      });
    } catch (_err) {
      /* handled by mutation onError */
      return;
    }
    setIsCreating(false);
  };

  const handleUpdateLabel = async (
    labelId: string,
    name: string,
    color: string,
    description?: string,
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const isDuplicate = tabLabels.some(
      (l) => l.name.toLowerCase() === trimmed.toLowerCase() && l.id !== labelId
    );
    if (isDuplicate) {
      toast.error(`A label named "${trimmed}" already exists in ${currentTabConfig.label}`);
      return;
    }

    try {
      await updateMutation.mutateAsync({
        labelId,
        name: trimmed,
        color,
        description: description || null,
        type: activeTab,
      });
    } catch (_err) {
      /* handled by mutation onError */
      return;
    }
    setEditingLabelId(null);
  };

  const confirmDelete = async () => {
    if (!deletingLabel) return;
    try {
      await deleteMutation.mutateAsync(deletingLabel.id);
    } catch (_err) {
      /* handled by mutation onError */
      return;
    }
    setDeletingLabel(null);
  };

  // ── Drag & Drop Reordering (@dnd-kit/sortable) ──────────────────────────

  const activeDragLabel = useMemo(
    () => (activeDragId ? tabLabels.find((l) => l.id === activeDragId) ?? null : null),
    [activeDragId, tabLabels],
  );

  const handleDndStart = (event: DragStartEvent) => {
    if (!canReorder) return;
    setActiveDragId(String(event.active.id));
  };

  const handleDndEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);

    if (!canReorder || !over || active.id === over.id) return;

    const oldIndex = tabLabels.findIndex((l) => l.id === String(active.id));
    const newIndex = tabLabels.findIndex((l) => l.id === String(over.id));
    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

    const nextList = arrayMove(tabLabels, oldIndex, newIndex);
    const itemsToReorder = nextList.map((l, idx) => ({
      id: l.id,
      sortOrder: idx,
    }));

    try {
      await reorderMutation.mutateAsync(itemsToReorder);
    } catch (_err) {
      /* handled by mutation onError */
    }
  };

  const handleDndCancel = () => {
    setActiveDragId(null);
  };

  // ── Loading & Error States ──────────────────────────────────────────────

  if (isLoadingLabels || isLoadingProject) {
    return (
      <PageLayout>
        <PageHeader title="Labels" icon={Tag} />
        <PageContent maxWidth="lg">
          <div className="space-y-6">
            <Skeleton className="h-8 w-48 rounded motion-reduce:animate-none" />
            <Skeleton className="h-4 w-80 rounded motion-reduce:animate-none" />
            <div className="flex justify-between gap-4">
              <Skeleton className="h-8 w-64 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-8 w-24 rounded-md motion-reduce:animate-none" />
            </div>
            <Skeleton className="h-48 w-full rounded-lg motion-reduce:animate-none" />
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (isError || !project) {
    return (
      <PageLayout>
        <PageHeader title="Labels" icon={Tag} />
        <PageContent maxWidth="lg">
          <WorkspaceErrorState
            title="Unable to load project labels"
            description="Could not fetch project labels."
          />
        </PageContent>
      </PageLayout>
    );
  }

  const hasLabels = tabLabels.length > 0;

  return (
    <PageLayout>
      <PageHeader title="Labels" icon={Tag} />
      <PageContent maxWidth="lg">
        <div className="space-y-4">
          {/* ── Neutral White/Gray Tab Bar + Collapsible Search + Add Label ── */}
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['work_item', 'library', 'page'] as const).map((tabKey) => {
                const config = TAB_CONFIGS[tabKey];
                const isActive = activeTab === tabKey;
                return (
                  <Button
                    key={tabKey}
                    type="button"
                    onClick={() => handleTabChange(tabKey)}
                    aria-current={isActive ? 'page' : undefined}
                    variant="ghost" className={cn(
                      "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-3 text-inherit hover:bg-transparent justify-start", 'inline-flex h-8 items-center gap-2 rounded-md px-3 text-13 font-medium transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0',
                      isActive
                        ? 'bg-muted text-foreground'
                        : 'bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                    )}
                  >
                    <span>{config.label}</span>
                  </Button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                role="search"
                tabIndex={isSearching ? -1 : 0}
                aria-label="Search labels"
                className={cn(
                  'flex items-center transition-[width,background-color,border-color] duration-150 ease-out h-8 rounded-md overflow-hidden group focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none shrink-0',
                  isSearching
                    ? 'relative w-48 sm:w-56 border border-border bg-background'
                    : 'relative w-8 hover:bg-muted cursor-pointer',
                )}
                onClick={() => {
                  if (!isSearchExpanded) {
                    setIsSearchExpanded(true);
                    window.setTimeout(() => searchInputRef.current?.focus(), 50);
                  }
                }}
                onKeyDown={(e) => {
                  if (!isSearchExpanded && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setIsSearchExpanded(true);
                    window.setTimeout(() => searchInputRef.current?.focus(), 50);
                  }
                }}
              >
                <Search
                  className={cn(
                    'absolute top-1/2 -translate-y-1/2 size-3.5 transition-[left,transform,color] duration-150 ease-out z-10 text-muted-foreground shrink-0',
                    isSearching
                      ? 'left-2.5 translate-x-0'
                      : 'left-1/2 -translate-x-1/2 group-hover:text-foreground',
                  )}
                />
                <Input
                  ref={searchInputRef}
                  aria-label="Search labels"
                  placeholder="Search labels..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onBlur={() => !searchQuery && setIsSearchExpanded(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsSearchExpanded(false);
                      setSearchQuery('');
                    }
                  }}
                  className={cn(
                    'h-full text-13 py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground transition-opacity duration-150 pl-8 pr-8 text-foreground',
                    isSearching ? 'opacity-100' : 'opacity-0 pointer-events-none',
                  )}
                />
                {isSearching && (
                  <Button
                    type="button"
                    aria-label="Clear search"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchQuery('');
                      setIsSearchExpanded(false);
                    }}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0.5 text-inherit hover:bg-transparent absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-sm cursor-pointer transition-colors"
                  >
                    <X className="size-3.5 shrink-0" />
                  </Button>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setIsCreating(true);
                  setEditingLabelId(null);
                }}
                className="relative h-8 px-3 text-12 font-medium cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                Add label
              </Button>
            </div>
          </div>

          {/* ── Main Content Area ── */}
          {!hasLabels && !isCreating ? (
            /* ── Empty State ── */
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <EmptyStateIllustration className="size-24 mb-4 text-muted-foreground" />
              <h3 className="text-16 font-semibold text-foreground">
                {currentTabConfig.emptyTitle}
              </h3>
              <p className="text-13 text-muted-foreground mt-1.5 max-w-sm leading-normal">
                {currentTabConfig.emptyDescription}
              </p>
            </div>
          ) : !hasLabels && isCreating ? (
            /* ── Inline Form when creating first label ── */
            <div className="rounded-lg border border-border bg-background p-3.5 sm:p-4">
              <LabelInlineForm
                initialName=""
                initialColor="#0c66e4"
                placeholder="Label name"
                submitLabel="Add"
                onSubmit={handleCreateLabel}
                onCancel={() => setIsCreating(false)}
                isSubmitting={createMutation.isPending}
              />
            </div>
          ) : (
            /* ── Single Flat Border Labels List (No Double-Border Nesting) ── */
            <div className="rounded-lg border border-border bg-background divide-y divide-border overflow-hidden">
              {isCreating && (
                <div className="p-3 sm:px-4 bg-muted/15">
                  <LabelInlineForm
                    initialName=""
                    initialColor="#0c66e4"
                    placeholder="Label name"
                    submitLabel="Add"
                    onSubmit={handleCreateLabel}
                    onCancel={() => setIsCreating(false)}
                    isSubmitting={createMutation.isPending}
                  />
                </div>
              )}

              {filteredLabels.length === 0 ? (
                <div className="py-10 text-center text-13 text-muted-foreground">
                  No labels matching &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={handleDndStart}
                  onDragEnd={(e) => void handleDndEnd(e)}
                  onDragCancel={handleDndCancel}
                >
                  <SortableContext
                    items={filteredLabels.map((l) => l.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {filteredLabels.map((label) =>
                      editingLabelId === label.id ? (
                        <div key={label.id} className="p-3 sm:px-4 bg-muted/15">
                          <LabelInlineForm
                            initialName={label.name}
                            initialColor={label.color || '#ef4444'}
                            initialDescription={label.description || ''}
                            placeholder="Label name"
                            submitLabel="Save"
                            onSubmit={(name, color, description) =>
                              handleUpdateLabel(label.id, name, color, description)
                            }
                            onCancel={() => setEditingLabelId(null)}
                            isSubmitting={updateMutation.isPending}
                          />
                        </div>
                      ) : (
                        <SortableLabelRow
                          key={label.id}
                          label={label}
                          canReorder={canReorder}
                          onEdit={(lbl) => {
                            setEditingLabelId(lbl.id);
                            setIsCreating(false);
                          }}
                          onDelete={setDeletingLabel}
                        />
                      ),
                    )}
                  </SortableContext>

                  <DragOverlay dropAnimation={null}>
                    {activeDragLabel ? (
                      <div className="rounded-md border border-primary/40 bg-background px-4 py-2.5 min-h-10 flex items-center gap-2.5 shadow-overlay cursor-grabbing">
                        <Tag
                          className="size-3.5 shrink-0 fill-current"
                          style={{ color: activeDragLabel.color || '#ef4444' }}
                        />
                        <span className="text-13 font-medium text-foreground truncate">
                          {activeDragLabel.name}
                        </span>
                        {activeDragLabel.description && (
                          <span className="text-12 text-muted-foreground truncate hidden md:inline-block max-w-md">
                            {activeDragLabel.description}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              )}
            </div>
          )}
        </div>
      </PageContent>

      {/* ── Delete Confirmation Modal ── */}
      {Boolean(deletingLabel) && (
        <ConfirmDeleteDialog
          open={Boolean(deletingLabel)}
          onOpenChange={(open) => !open && setDeletingLabel(null)}
          onConfirm={confirmDelete}
          isLoading={deleteMutation.isPending}
          title="Delete label"
          description={`Are you sure you want to delete "${deletingLabel?.name || ''}" from ${currentTabConfig.label}? This label will be unassigned from any associated items.`}
          confirmLabel="Delete label"
          cancelLabel="Cancel"
        />
      )}
    </PageLayout>
  );
}
