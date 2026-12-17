'use client';

import React, { useState, useMemo, useRef } from 'react';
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
  useUserLabels,
  useCreateUserLabel,
  useUpdateUserLabel,
  useDeleteUserLabel,
} from '../hooks/use-user-labels';
import type { Label } from '../types/label.types';

const ConfirmDeleteDialog = dynamic(
  () =>
    import('@/shared/components/ui/confirm-delete-dialog').then(
      (m) => m.ConfirmDeleteDialog,
    ),
  { ssr: false },
);

// ── Color Preset Palette (synchronized with Project Settings LabelPage) ──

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
      <div className="grid grid-cols-1 md:grid-cols-[minmax(220px,280px)_1fr] gap-2.5 w-full">
        <div className="flex items-center gap-2.5 min-w-0">
          <Popover open={isColorOpen} onOpenChange={setIsColorOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon"
                type="button"
                aria-label="Choose label color"
                className="p-0 relative size-9 rounded-md border border-border bg-background flex items-center justify-center hover:bg-muted/50 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                title="Choose color"
              >
                <span
                  className="size-3.5 rounded-full ring-1 ring-border/30 shrink-0"
                  style={{ backgroundColor: color }}
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-2.5 bg-popover border-border shadow-overlay"
            >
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
                      'relative size-6 rounded-full transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ring-offset-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden',
                      color.toLowerCase() === c.hex.toLowerCase() &&
                        'ring-2 ring-primary ring-offset-2 scale-105',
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

export default function LabelsPage() {
  const { data: rawLabels = [], isLoading: isLoadingLabels, isError } = useUserLabels();
  const createMutation = useCreateUserLabel();
  const updateMutation = useUpdateUserLabel();
  const deleteMutation = useDeleteUserLabel();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isSearching = isSearchExpanded || searchQuery.length > 0;

  const [isCreating, setIsCreating] = useState(false);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [deletingLabel, setDeletingLabel] = useState<Label | null>(null);

  const filteredLabels = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return rawLabels;
    return rawLabels.filter(
      (label) =>
        label.name.toLowerCase().includes(q) ||
        (label.description && label.description.toLowerCase().includes(q)),
    );
  }, [rawLabels, searchQuery]);

  const handleCreateLabel = async (name: string, color: string, description?: string) => {
    const normalized = name.toLowerCase();
    if (rawLabels.some((l) => l.name.toLowerCase() === normalized)) {
      toast.error(`A label with name "${name}" already exists`);
      return;
    }
    try {
      await createMutation.mutateAsync({ name, color, description });
    } catch (_err) {
      /* Mutation onError handles toast feedback */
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
    const normalized = name.toLowerCase();
    if (rawLabels.some((l) => l.name.toLowerCase() === normalized && l.id !== labelId)) {
      toast.error(`A label with name "${name}" already exists`);
      return;
    }
    try {
      await updateMutation.mutateAsync({
        labelId,
        name,
        color,
        description: description ?? null,
      });
    } catch (_err) {
      /* Mutation onError handles toast feedback */
      return;
    }
    setEditingLabelId(null);
  };

  const confirmDelete = async () => {
    if (!deletingLabel) return;
    try {
      await deleteMutation.mutateAsync(deletingLabel.id);
    } catch (_err) {
      /* Mutation onError handles toast feedback */
      return;
    }
    setDeletingLabel(null);
  };

  if (isLoadingLabels) {
    return (
      <PageLayout>
        <PageHeader title="Labels" icon={Tag} />
        <PageContent maxWidth="lg">
          <div className="space-y-6">
            <Skeleton className="h-8 w-48 rounded motion-reduce:animate-none" />
            <div className="flex justify-between gap-4">
              <Skeleton className="h-8 w-32 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-8 w-24 rounded-md motion-reduce:animate-none" />
            </div>
            <Skeleton className="h-48 w-full rounded-lg motion-reduce:animate-none" />
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (isError) {
    return (
      <PageLayout>
        <PageHeader title="Labels" icon={Tag} />
        <PageContent maxWidth="lg">
          <WorkspaceErrorState
            title="Unable to load labels"
            description="An error occurred while fetching your labels. Please try again."
          />
        </PageContent>
      </PageLayout>
    );
  }

  const hasLabels = rawLabels.length > 0;

  return (
    <PageLayout>
      <PageHeader title="Labels" icon={Tag} />

      <PageContent maxWidth="lg">
        <div className="space-y-4">
          {/* ── Unified Header Bar: Collapsible Search + Add Label ── */}
          <div className="flex items-center justify-end gap-2">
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
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }
                }}
                onKeyDown={(e) => {
                  if (!isSearchExpanded && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setIsSearchExpanded(true);
                    requestAnimationFrame(() => searchInputRef.current?.focus());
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
                  <Button variant="ghost" size="icon"
                    type="button"
                    aria-label="Clear search"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchQuery('');
                      setIsSearchExpanded(false);
                    }}
                    className="size-auto absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-sm cursor-pointer transition-colors"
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
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <EmptyStateIllustration className="size-24 mb-4 text-muted-foreground" />
              <h3 className="text-16 font-semibold text-foreground">No labels yet</h3>
              <p className="text-13 text-muted-foreground mt-1.5 max-w-sm leading-normal">
                Create labels to categorize, differentiate, and organize your personal work across Flux.
              </p>
            </div>
          ) : !hasLabels && isCreating ? (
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
                <div className="px-4 py-12 text-center text-13 text-muted-foreground">
                  No labels matching &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                filteredLabels.map((label) =>
                  editingLabelId === label.id ? (
                    <div key={label.id} className="p-3 sm:px-4 bg-muted/15">
                      <LabelInlineForm
                        initialName={label.name}
                        initialColor={label.color || '#0c66e4'}
                        initialDescription={label.description || ''}
                        placeholder="Label name"
                        submitLabel="Save"
                        onSubmit={(name, color, desc) =>
                          handleUpdateLabel(label.id, name, color, desc)
                        }
                        onCancel={() => setEditingLabelId(null)}
                        isSubmitting={updateMutation.isPending}
                      />
                    </div>
                  ) : (
                    <div
                      key={label.id}
                      className="relative bg-background hover:bg-muted/40 px-4 py-2.5 min-h-10 flex items-center justify-between transition-colors group select-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-3">
                        <Tag
                          className="size-3.5 shrink-0 fill-current"
                          style={{ color: label.color || '#0c66e4' }}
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
                          <Button variant="ghost" size="icon"
                            type="button"
                            className="p-0 relative size-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            aria-label="More label options"
                          >
                            <MoreHorizontal className="size-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-36 p-1 shadow-overlay">
                          <DropdownMenuItem
                            onClick={() => {
                              setIsCreating(false);
                              setEditingLabelId(label.id);
                            }}
                            className="cursor-pointer gap-2 text-12 py-1.5 rounded-md"
                          >
                            <Pencil className="size-3.5 text-muted-foreground" />
                            <span>Edit label</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setDeletingLabel(label)}
                            className="cursor-pointer gap-2 text-12 py-1.5 rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete label</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ),
                )
              )}
            </div>
          )}
        </div>
      </PageContent>

      <ConfirmDeleteDialog
        open={Boolean(deletingLabel)}
        onOpenChange={(open) => !open && setDeletingLabel(null)}
        title="Delete label"
        description={
          deletingLabel
            ? `Are you sure you want to delete "${deletingLabel.name}"? This action cannot be undone.`
            : ''
        }
        onConfirm={confirmDelete}
        isLoading={deleteMutation.isPending}
      />
    </PageLayout>
  );
}
