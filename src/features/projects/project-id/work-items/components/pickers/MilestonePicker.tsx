'use client';

import React, { useMemo, useState } from 'react';
import { Diamond, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';
import { useMilestonesQuery } from '@/features/projects/project-id/milestones/hooks/use-milestones';
import type { Milestone } from '@/features/projects/project-id/milestones/types/milestone.types';
import { Input } from '@/shared/components/ui/input';

export interface MilestonePickerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
  projectId: string;
  actionBtnClass?: string;
  isReadOnly?: boolean;
  defaultLabel?: string;
  children?: React.ReactNode;
}

interface MilestonePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  milestones: Milestone[];
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
}

function MilestonePickerDialog({
  open,
  onOpenChange,
  milestones,
  milestoneId,
  setMilestoneId,
}: MilestonePickerDialogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [draftMilestoneId, setDraftMilestoneId] = useState<string | null>(milestoneId);

  const filteredMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return milestones;
    return milestones.filter(
      (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
    );
  }, [milestones, searchQuery]);

  const showClear = Boolean(milestoneId || draftMilestoneId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onKeyDown={(e) => e.stopPropagation()}
        className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogTitle className="sr-only">Select milestone</DialogTitle>
        <DialogDescription className="sr-only">
          Search and select a milestone for this work item.
        </DialogDescription>

        <div className="h-11 px-3.5 flex items-center gap-2.5 shrink-0">
          <Search className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <Input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type to search milestones..."
            aria-label="Search milestones"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>

        <div
          role="listbox"
          aria-label="Milestones"
          className="flex-1 min-h-0 max-h-72 overflow-y-auto px-2 py-1.5 space-y-0.5"
        >
          {filteredMilestones.length === 0 ? (
            <div className="py-10 text-center text-12 text-muted-foreground">
              {milestones.length === 0 ? 'No milestones found' : 'No matching milestones found'}
            </div>
          ) : (
            filteredMilestones.map((m) => {
              const isSelected = draftMilestoneId === m.id;
              return (
                <div
                  key={m.id}
                  role="option"
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => setDraftMilestoneId((prev) => (prev === m.id ? null : m.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDraftMilestoneId((prev) => (prev === m.id ? null : m.id));
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-md text-13 flex items-center justify-start gap-2.5 text-left hover:bg-muted text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                >
                  <Checkbox
                    checked={isSelected}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none shrink-0"
                  />
                  <span className="truncate text-foreground">{m.name}</span>
                </div>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
          {showClear ? (
            <Button
              type="button"
              onClick={() => {
                setMilestoneId(null);
                onOpenChange(false);
              }}
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 text-12 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5 shrink-0" />
              <span>Remove milestone</span>
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setMilestoneId(draftMilestoneId);
                onOpenChange(false);
              }}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MilestonePicker({
  open,
  onOpenChange,
  milestoneId,
  setMilestoneId,
  projectId,
  actionBtnClass,
  isReadOnly = false,
  defaultLabel = 'Milestone',
  children,
}: MilestonePickerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

  const { data } = useMilestonesQuery(projectId);

  const milestones = useMemo<Milestone[]>(() => {
    if (!data) return [];
    if (Array.isArray(data)) return data as Milestone[];
    if (Array.isArray(data.milestones)) return data.milestones;
    return [];
  }, [data]);

  const selectedMilestone = useMemo(
    () => (milestoneId ? milestones.find((m) => m.id === milestoneId) ?? null : null),
    [milestoneId, milestones],
  );

  return (
    <>
      {children ? (
        <span
          className="inline-flex"
          onClick={() => {
            if (!isReadOnly) setIsOpen(true);
          }}
        >
          {children}
        </span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isReadOnly}
          onClick={() => setIsOpen(true)}
          className={cn(
            'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
            actionBtnClass,
            isOpen && 'bg-muted border-border',
            selectedMilestone && 'font-medium',
          )}
          title={selectedMilestone ? selectedMilestone.name : defaultLabel}
        >
          <Diamond className="size-3.5 shrink-0 text-foreground" />
          <span className="truncate max-w-[140px]">
            {selectedMilestone ? selectedMilestone.name : defaultLabel}
          </span>
        </Button>
      )}

      {isOpen && (
        <MilestonePickerDialog
          open={isOpen}
          onOpenChange={setIsOpen}
          milestones={milestones}
          milestoneId={milestoneId}
          setMilestoneId={setMilestoneId}
        />
      )}
    </>
  );
}
