'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Label } from '@/shared/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useExperimentLibraryPapersCoordinator } from '../../core/coordinator/group.coordinator';
import { useDebouncedSearchValue } from '../../core/coordinator/run-picker.coordinator';
import type { LibraryPaperOption } from '../../types/group.types';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
interface GroupPaperPickerFieldProps {
  spaceId: string | null;
  modalOpen: boolean;
  value: string;
  onChange: (value: string) => void;
  noPaperValue: string;
  hasInitialPaperRef: boolean;
}

function formatPaperLabel(paper: LibraryPaperOption): string {
  return paper.year ? `${paper.title} (${paper.year})` : paper.title;
}

export function GroupPaperPickerField({
  spaceId,
  modalOpen,
  value,
  onChange,
  noPaperValue,
  hasInitialPaperRef,
}: GroupPaperPickerFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [lastPickedPaper, setLastPickedPaper] = useState<LibraryPaperOption | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const debouncedSearch = useDebouncedSearchValue(pickerOpen ? search : '');
  const { papers: unfilteredPapers } = useExperimentLibraryPapersCoordinator(
    spaceId,
    modalOpen,
  );
  const { papers: searchedPapers, isFetching } = useExperimentLibraryPapersCoordinator(
    spaceId,
    modalOpen && pickerOpen && debouncedSearch.length > 0,
    debouncedSearch,
  );

  useEffect(() => {
    if (!pickerOpen) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(id);
  }, [pickerOpen]);

  const activePapers =
    debouncedSearch.length > 0 && pickerOpen
      ? searchedPapers
      : search.trim().length > 0
        ? unfilteredPapers.filter((p) =>
            p.title.toLowerCase().includes(search.trim().toLowerCase()),
          )
        : unfilteredPapers;

  const selectedPaper =
    value === noPaperValue
      ? null
      : (searchedPapers.find((p) => p.id === value) ??
          unfilteredPapers.find((p) => p.id === value) ??
          (lastPickedPaper?.id === value ? lastPickedPaper : null));

  const shouldRenderField =
    unfilteredPapers.length > 0 ||
    hasInitialPaperRef ||
    value !== noPaperValue;

  if (!shouldRenderField) {
    return null;
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setPickerOpen(nextOpen);
    if (!nextOpen) {
      setSearch('');
    }
  };

  return (
    <div className="space-y-1.5">
      <Label htmlFor="exp-group-paper" className="text-12 font-medium text-foreground">
        Reference Paper
      </Label>
      <Popover modal={true} open={pickerOpen} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button variant="ghost"
            id="exp-group-paper"
            type="button"
            role="combobox"
            aria-expanded={pickerOpen}
            aria-label="Reference Paper"
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-3 flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-left text-13 text-foreground transition-colors hover:border-border-hover focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
          >
            <span
              className={cn(
                'truncate',
                !selectedPaper && 'text-muted-foreground',
              )}
            >
              {selectedPaper ? formatPaperLabel(selectedPaper) : 'No linked paper'}
            </span>
            <ChevronDown className="size-4 opacity-50 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={4}
          onWheel={(e) => e.stopPropagation()}
          onEscapeKeyDown={(e) => {
            e.stopPropagation();
            handleOpenChange(false);
          }}
          className="w-[var(--radix-popover-trigger-width)] p-0 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 overflow-hidden z-[60] pointer-events-auto"
        >
          <div className="flex items-center gap-2 px-2.5 h-8.5 border-b border-border">
            <Search className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <Input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleOpenChange(false);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const first = activePapers[0];
                  if (first) {
                    setLastPickedPaper(first);
                    onChange(first.id);
                    handleOpenChange(false);
                  }
                }
              }}
              placeholder="Search library papers..."
              aria-label="Search reference papers"
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
            />
            {search && (
              <Button variant="ghost"
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear paper search"
                className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 h-auto has-[>svg]:px-0.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
              >
                <X className="size-3 shrink-0" strokeWidth={1.5} />
              </Button>
            )}
          </div>

          <div
            role="listbox"
            aria-label="Reference papers"
            className="max-h-60 overflow-y-auto overscroll-contain p-1 space-y-0.5"
          >
            <Button variant="ghost"
              type="button"
              role="option"
              aria-selected={value === noPaperValue}
              onClick={() => {
                setLastPickedPaper(null);
                onChange(noPaperValue);
                handleOpenChange(false);
              }}
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-13 cursor-pointer hover:bg-muted',
                value === noPaperValue && 'bg-muted/70 font-medium',
              )}
            >
              <span>None</span>
              {value === noPaperValue && (
                <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              )}
            </Button>

            {activePapers.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-12 text-muted-foreground">
                {isFetching ? 'Searching papers...' : 'No matching papers'}
              </p>
            ) : (
              activePapers.map((paper) => {
                const isSelected = paper.id === value;
                return (
                  <Button variant="ghost"
                    key={paper.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setLastPickedPaper(paper);
                      onChange(paper.id);
                      handleOpenChange(false);
                    }}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-13 cursor-pointer hover:bg-muted',
                      isSelected && 'bg-muted/70 font-medium',
                    )}
                  >
                    <span className="truncate">{formatPaperLabel(paper)}</span>
                    {isSelected && (
                      <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    )}
                  </Button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
