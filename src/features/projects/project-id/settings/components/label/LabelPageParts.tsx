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
import { ErrorState } from '@/shared/components/ui/ErrorState';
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
} from '../../hooks/use-label';
import type { Label } from '../../types/label.types';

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

export const TAB_CONFIGS: Record<SubsystemTab, TabConfig> = {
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

export function EmptyStateIllustration({ className }: { className?: string }) {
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

export function SortableLabelRow({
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

export function LabelInlineForm({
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
