'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem, UpdateRunPayload } from '../../types/run.types';
import { LogRunSourceFields } from '../modals/LogRunSourceFields';

export interface GitRefPopoverProps {
  run: Pick<ExperimentRunItem, 'gitRepository' | 'gitBranch' | 'gitCommit'>;
  editable: boolean;
  onSave: (patch: Pick<UpdateRunPayload, 'gitRepository' | 'gitBranch'>) => void;
}

export function GitRefPopover({
  run,
  editable,
  onSave,
}: GitRefPopoverProps) {
  const [open, setOpen] = useState(false);
  const [repositoryDraft, setRepositoryDraft] = useState(run.gitRepository ?? '');
  const [branchDraft, setBranchDraft] = useState(run.gitBranch ?? '');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setRepositoryDraft(run.gitRepository ?? '');
      setBranchDraft(run.gitBranch ?? '');
    }
    setOpen(nextOpen);
  };

  const trimmedBranch = branchDraft.trim();
  const trimmedRepository = repositoryDraft.trim();
  const hasAnyValue = Boolean(run.gitRepository || run.gitBranch || run.gitCommit);

  const handleSave = () => {
    if (!editable) return;
    const nextBranch = trimmedBranch || null;
    const nextRepository = trimmedRepository || null;
    if (
      nextRepository !== (run.gitRepository ?? null) ||
      nextBranch !== (run.gitBranch ?? null)
    ) {
      onSave({ gitRepository: nextRepository, gitBranch: nextBranch });
    }
    setOpen(false);
  };

  const handleCopyCommit = async () => {
    if (!run.gitCommit || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(run.gitCommit);
    } catch (_err) {
      // Ignore clipboard write failure in restricted browser contexts
      return;
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
  };

  const displayBody = hasAnyValue ? (
    <>
      {run.gitRepository && (
        <span className="truncate max-w-[150px] text-11">
          {run.gitRepository}
        </span>
      )}
      {run.gitBranch && (
        <span className="truncate max-w-[110px]">
          {run.gitBranch}
        </span>
      )}
      {run.gitCommit && (
        <span className="shrink-0">
          <ArchivalTag value={run.gitCommit.slice(0, 7)} borderless={false} copyable={!editable} />
        </span>
      )}
    </>
  ) : null;

  return (
    <div className="flex items-center gap-1 min-w-0">
      {editable ? (
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button variant="ghost"
              type="button"
              aria-label="Edit Git reference"
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2', 'flex flex-1 items-center gap-1.5 h-7 px-2 rounded-md font-mono text-12 text-foreground min-w-0 text-left transition-colors cursor-pointer',
                'hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                open && 'bg-muted',
              )}
            >
              {displayBody}
            </Button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-2rem)] sm:max-w-[480px] sm:min-h-[297px] max-h-[85dvh] gap-0 overflow-y-auto rounded-md border border-border bg-background p-0 shadow-raised-200">
            <DialogHeader className="px-5 pb-2 pt-4 text-left">
              <DialogTitle className="text-14 font-semibold tracking-tight">Git reference</DialogTitle>
              <DialogDescription className="sr-only">
                Select the connected repository and branch for this run. The commit is resolved automatically.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 px-5 py-3">
              <LogRunSourceFields
                repository={trimmedRepository}
                branch={trimmedBranch}
                onRepositoryChange={(value) => {
                  setRepositoryDraft(value);
                  setBranchDraft('');
                }}
                onBranchChange={setBranchDraft}
              />

            </div>

            <DialogFooter className="flex-row items-center justify-end gap-1.5 px-5 pb-4 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="h-7 px-2.5 text-11"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  className="h-7 px-2.5 text-11"
                >
                  Save
                </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <div className="flex flex-1 items-center gap-1.5 h-7 px-2 rounded-md font-mono text-12 text-foreground min-w-0">
          {displayBody}
        </div>
      )}

      {run.gitCommit && (
        <Button variant="ghost" size="icon-xs"
          type="button"
          onClick={() => void handleCopyCommit()}
          title={copied ? 'Copied SHA' : `Copy commit SHA (${run.gitCommit})`}
          aria-label="Copy commit SHA"
          className="size-6 shrink-0 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {copied ? (
            <Check className="size-3 text-success" />
          ) : (
            <Copy className="size-3" />
          )}
        </Button>
      )}
    </div>
  );
}
