'use client';

import React, { useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { Search, Tag } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useLabelsQuery } from '@/features/projects/project-id/work-items/hooks/use-work-item';
import type {
  Label,
  LabelPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { Input } from '@/shared/components/ui/input';

export type { LabelPickerProps };

export function LabelTagIcon({ className }: { className?: string }) {
  return <Tag className={cn('size-3.5 shrink-0 text-foreground', className)} />;
}

export function LabelChip({
  name,
  color,
  size = 'sm',
  maxWidthClass = 'max-w-[130px]',
  className,
}: {
  name: string;
  color?: string | null;
  size?: 'sm' | 'md';
  maxWidthClass?: string;
  className?: string;
}) {
  const resolvedColor = color || '#6E6E6E';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border border-border bg-background hover:bg-muted font-medium text-foreground leading-none shrink-0 transition-colors',
        size === 'md' ? 'min-h-6 px-2 py-1 text-11' : 'min-h-5 px-1.5 py-1 text-11',
        maxWidthClass,
        className
      )}
    >
      <Tag
        className="size-3 shrink-0"
        style={{ color: resolvedColor, fill: resolvedColor }}
      />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function LabelPicker({
  projectId: propProjectId,
  labels = [],
  setLabels,
  selectedLabelIds,
  onToggleLabel,
  actionBtnClass,
  open,
  onOpenChange,
  disabled = false,
  isReadOnly = false,
  iconOnly = false,
  children,
}: LabelPickerProps) {
  const params = useParams() as { projectId?: string } | null;
  const projectId = propProjectId || params?.projectId;
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

  const activeIds = useMemo<string[]>(() => {
    if (Array.isArray(selectedLabelIds)) return selectedLabelIds;
    return labels
      .map((item) => (typeof item === 'string' ? item : item.id))
      .filter(Boolean);
  }, [selectedLabelIds, labels]);

  const { data: rawLabels } = useLabelsQuery(projectId, 'work_item', {
    enabled: Boolean(projectId) && isOpen,
  });

  const labelList: Label[] = useMemo(() => {
    if (Array.isArray(rawLabels)) return rawLabels;
    const labelsRecord = rawLabels as { labels?: Label[] } | undefined;
    if (Array.isArray(labelsRecord?.labels)) return labelsRecord.labels;
    return [];
  }, [rawLabels]);

  const [search, setSearch] = useState('');

  const filteredLabels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? labelList.filter((l) => l.name.toLowerCase().includes(q)) : labelList;
    const selectedSet = new Set(activeIds);
    return [...list].sort((a, b) => {
      const aSel = selectedSet.has(a.id) ? 0 : 1;
      const bSel = selectedSet.has(b.id) ? 0 : 1;
      return aSel - bSel;
    });
  }, [labelList, search, activeIds]);

  const toggleLabel = (labelId: string) => {
    if (onToggleLabel) {
      onToggleLabel(labelId);
      return;
    }
    setLabels?.((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]
    );
  };

  const isDisabled = disabled || isReadOnly;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild disabled={isDisabled}>
        {children ? (
          children
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
              iconOnly && 'size-6 p-0 has-[>svg]:px-0 justify-center gap-0',
              actionBtnClass,
              isOpen && 'bg-muted border-border',
              activeIds.length > 0 && 'font-medium'
            )}
            title={
              activeIds.length === 0
                ? 'Labels'
                : activeIds.length === 1
                  ? labelList.find((l) => activeIds.includes(l.id))?.name || '1 label'
                  : `${activeIds.length} labels`
            }
          >
            {activeIds.length > 0 ? (
              <Tag
                className="size-3.5 shrink-0"
                style={{
                  color: labelList.find((l) => activeIds.includes(l.id))?.color || 'currentColor',
                  fill: labelList.find((l) => activeIds.includes(l.id))?.color || 'currentColor',
                }}
              />
            ) : (
              <LabelTagIcon className="size-3.5 shrink-0" />
            )}
            {!iconOnly && (
              <span className="truncate">
                {activeIds.length === 0
                  ? 'Labels'
                  : activeIds.length === 1
                    ? labelList.find((l) => activeIds.includes(l.id))?.name || '1 label'
                    : `${activeIds.length} labels`}
              </span>
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-56 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5 px-2.5 h-8 border-b border-border">
          <Search className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            aria-label="Search labels"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none"
          />
        </div>
        <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
          {filteredLabels.length === 0 ? (
            <div className="py-3 text-center text-12 text-muted-foreground">
              No labels found
            </div>
          ) : (
            filteredLabels.map((label) => {
              const isSelected = activeIds.includes(label.id);
              const tint = label.color || '#64748b';
              return (
                <div
                  key={label.id}
                  role="menuitemcheckbox"
                  tabIndex={0}
                  aria-checked={isSelected}
                  onClick={() => toggleLabel(label.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleLabel(label.id);
                    }
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-12 font-normal text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left outline-none focus-visible:bg-muted"
                >
                  <Checkbox
                    checked={isSelected}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="size-3.5 rounded-sm pointer-events-none shrink-0"
                  />
                  <Tag
                    className="size-3.5 shrink-0"
                    style={{ color: tint, fill: tint }}
                  />
                  <span className="truncate">{label.name}</span>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
