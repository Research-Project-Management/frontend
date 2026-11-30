'use client';

import React, { useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { Tag } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useLabelsQuery } from '@/features/projects/project-id/work-items/hooks/use-work-item';
import type {
  Label,
  LabelPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';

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
      title={name}
      style={{
        backgroundColor: `color-mix(in srgb, ${resolvedColor} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${resolvedColor} 26%, transparent)`,
        color: `color-mix(in srgb, ${resolvedColor} 68%, var(--foreground))`,
      }}
      className={cn(
        'inline-flex items-center rounded-sm border font-medium leading-none shrink-0 transition-colors',
        size === 'md' ? 'h-6 px-2 text-11' : 'h-5 px-1.5 text-11',
        maxWidthClass,
        className
      )}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}

export function LabelPicker({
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
  const projectId = params?.projectId;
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
            title={activeIds.length > 0 ? `Labels (${activeIds.length})` : 'Labels'}
          >
            <LabelTagIcon className="size-3.5 shrink-0" />
            {!iconOnly && (
              <span>{activeIds.length > 0 ? `Labels (${activeIds.length})` : 'Labels'}</span>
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
        <Command className="[&_[data-slot=command-input-wrapper]]:h-8 [&_[data-slot=command-input-wrapper]]:px-2.5 [&_[cmdk-input]]:h-8 [&_[cmdk-input]]:text-12">
          <CommandInput placeholder="Search labels..." aria-label="Search labels" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12">No labels found</CommandEmpty>
            <CommandGroup className="p-1 [&_[cmdk-group-items]]:space-y-0.5">
              {labelList.map((label) => {
                const isSelected = activeIds.includes(label.id);
                return (
                  <CommandItem
                    key={label.id}
                    value={`${label.name} ${label.id}`}
                    onSelect={() => toggleLabel(label.id)}
                    className="flex items-center gap-2.5 px-2 py-1.5 text-12 font-normal cursor-pointer"
                  >
                    <Checkbox
                      checked={isSelected}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="size-3.5 rounded-sm pointer-events-none shrink-0"
                    />
                    <LabelChip
                      name={label.name}
                      color={label.color}
                      maxWidthClass="max-w-[164px]"
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
