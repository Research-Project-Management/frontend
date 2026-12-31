'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, GitBranch, GitCommitHorizontal } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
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

const DEFAULT_BRANCH_SUGGESTIONS = ['main', 'dev'] as const;
const NO_BRANCH_VALUE = '__no_branch__';
const GIT_SHA_PATTERN = /^[0-9a-f]{7,40}$/i;

export interface GitRefPopoverProps {
  run: Pick<ExperimentRunItem, 'gitBranch' | 'gitCommit'>;
  editable: boolean;
  branchSuggestions?: readonly string[];
  onSave: (patch: Pick<UpdateRunPayload, 'gitBranch' | 'gitCommit'>) => void;
}

export function GitRefPopover({
  run,
  editable,
  branchSuggestions = [],
  onSave,
}: GitRefPopoverProps) {
  const [open, setOpen] = useState(false);
  const [branchDraft, setBranchDraft] = useState(run.gitBranch ?? '');
  const [commitDraft, setCommitDraft] = useState(run.gitCommit ?? '');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setBranchDraft(run.gitBranch ?? '');
      setCommitDraft(run.gitCommit ?? '');
    }
    setOpen(nextOpen);
  };

  const trimmedBranch = branchDraft.trim();
  const trimmedCommit = commitDraft.trim();
  const isCommitValid = trimmedCommit.length === 0 || GIT_SHA_PATTERN.test(trimmedCommit);
  const hasAnyValue = Boolean(run.gitBranch || run.gitCommit);
  const hasDraftValue = Boolean(trimmedBranch || trimmedCommit);

  const suggestions = useMemo(() => {
    const merged = new Set<string>(DEFAULT_BRANCH_SUGGESTIONS);
    if (run.gitBranch?.trim()) merged.add(run.gitBranch.trim());
    for (const b of branchSuggestions) {
      const clean = b.trim();
      if (clean) merged.add(clean);
    }
    return Array.from(merged);
  }, [run.gitBranch, branchSuggestions]);

  const handleSave = () => {
    if (!editable || !isCommitValid) return;
    const nextBranch = trimmedBranch || null;
    const nextCommit = trimmedCommit || null;
    if (
      nextBranch !== (run.gitBranch ?? null) ||
      nextCommit !== (run.gitCommit ?? null)
    ) {
      onSave({ gitBranch: nextBranch, gitCommit: nextCommit });
    }
    setOpen(false);
  };

  const handleClear = () => {
    if (!editable) return;
    if (run.gitBranch || run.gitCommit) {
      onSave({ gitBranch: null, gitCommit: null });
    }
    setBranchDraft('');
    setCommitDraft('');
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
  ) : (
    <span className="font-sans text-muted-foreground">—</span>
  );

  return (
    <div className="flex items-center gap-1 min-w-0">
      {editable ? (
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button variant="ghost"
              type="button"
              aria-label="Edit manual source code reference"
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2', 'flex flex-1 items-center gap-1.5 h-7 px-2 rounded-md font-mono text-12 text-foreground min-w-0 text-left transition-colors cursor-pointer',
                'hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                open && 'bg-muted',
              )}
            >
              {displayBody}
            </Button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-2rem)] max-w-[380px] gap-0 overflow-hidden rounded-md border border-border bg-background p-0 shadow-raised-200">
            <DialogHeader className="px-5 pb-2 pt-4 text-left">
              <DialogTitle className="text-14 font-semibold tracking-tight">Source code</DialogTitle>
              <DialogDescription className="sr-only">
                Edit the manual source code reference for this run.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 px-5 py-3">
              <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-2.5 py-2">
                <div className="min-w-0">
                  <p className="text-12 font-medium text-foreground">Manual reference</p>
                  <p className="text-11 text-muted-foreground">Not connected to a Git provider</p>
                </div>
                <Badge variant="outline" className="shrink-0 text-10 font-normal text-muted-foreground">
                  Unverified
                </Badge>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="run-git-branch-input" className="text-11 font-medium text-muted-foreground">
                  Branch
                </Label>
                <Select
                  value={trimmedBranch || NO_BRANCH_VALUE}
                  onValueChange={(value) => setBranchDraft(value === NO_BRANCH_VALUE ? '' : value)}
                >
                  <SelectTrigger id="run-git-branch-input" aria-label="Git branch" className="h-8 w-full text-12 font-mono">
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
                      <SelectValue className="min-w-0 flex-1 text-left" placeholder="Select branch" />
                    </span>
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] text-12">
                    <SelectItem value={NO_BRANCH_VALUE} className="font-mono text-12">
                      No branch
                    </SelectItem>
                    {suggestions.map((branch) => (
                      <SelectItem key={branch} value={branch} className="font-mono text-12">
                        {branch}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="run-git-commit-input" className="text-11 font-medium text-muted-foreground">
                  Commit SHA
                </Label>
                <div className="relative">
                  <GitCommitHorizontal className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="run-git-commit-input"
                    value={commitDraft}
                    onChange={(e) => setCommitDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSave();
                      }
                    }}
                    placeholder="a1b2c3d"
                    aria-invalid={!isCommitValid}
                    className="h-8 pl-8 text-12 font-mono"
                  />
                </div>
                {!isCommitValid && (
                  <p className="text-11 text-destructive">
                    Enter 7–40 hexadecimal characters (0–9, a–f).
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="flex-row items-center justify-between gap-2 px-5 pb-4 pt-2">
              {(hasAnyValue || hasDraftValue) ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClear}
                  className="h-7 px-2 text-11 text-muted-foreground hover:text-destructive"
                >
                  Clear
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-1.5">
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
                  disabled={!isCommitValid}
                  className="h-7 px-2.5 text-11"
                >
                  Save
                </Button>
              </div>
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
