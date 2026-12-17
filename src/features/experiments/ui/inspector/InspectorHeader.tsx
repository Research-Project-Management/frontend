'use client';

import React, { useRef, useState } from 'react';
import { Lock, RotateCcw, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../types/run.types';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
interface InspectorHeaderProps {
  run: ExperimentRunItem;
  canEdit: boolean;
  onRename: (name: string) => void;
  onRestore?: () => void;
  onClose?: () => void;
}

export function InspectorHeader({
  run,
  canEdit,
  onRename,
  onRestore,
  onClose,
}: InspectorHeaderProps) {
  const isTrash = Boolean(run.deletedAt);
  const isFrozen = Boolean(run.isFrozen);
  const editable = canEdit && !isTrash && !isFrozen;
  const [draft, setDraft] = useState(run.name);
  const [prevName, setPrevName] = useState(run.name);
  const [isFocused, setIsFocused] = useState(false);
  const skipNextBlurRef = useRef(false);

  if (run.name !== prevName) {
    setPrevName(run.name);
    if (!isFocused) {
      setDraft(run.name);
    }
  }

  const commit = () => {
    setIsFocused(false);
    if (!editable) return;
    const cleaned = draft.replace(/\r?\n+/g, ' ').trim();
    if (cleaned && cleaned !== run.name) {
      setDraft(cleaned);
      onRename(cleaned);
    } else {
      setDraft(run.name);
    }
  };

  return (
    <div className="sticky top-0 z-10 h-11 px-1.5 flex items-center gap-0.5 w-full min-w-0 border-b border-border bg-background shrink-0 select-none">
      <Tooltip>
        <TooltipTrigger asChild>
          <Input
            type="text"
            value={draft}
            aria-label="Run name"
            readOnly={!editable}
            onFocus={() => setIsFocused(true)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              setIsFocused(false);
              if (skipNextBlurRef.current) {
                skipNextBlurRef.current = false;
                return;
              }
              commit();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                skipNextBlurRef.current = true;
                commit();
                e.currentTarget.blur();
                queueMicrotask(() => {
                  skipNextBlurRef.current = false;
                });
              } else if (e.key === 'Escape') {
                e.preventDefault();
                skipNextBlurRef.current = true;
                setIsFocused(false);
                setDraft(run.name);
                e.currentTarget.blur();
                queueMicrotask(() => {
                  skipNextBlurRef.current = false;
                });
              }
            }}
            className={cn(
              'h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit]', 'flex-1 min-w-0 h-8 px-1.5 text-13 font-semibold tracking-tight text-foreground rounded-md outline-none truncate border transition-colors',
              editable
                ? 'border-transparent cursor-pointer hover:bg-muted hover:border-border focus:cursor-text focus:bg-background focus:border-primary focus:ring-1 focus:ring-ring'
                : 'border-transparent cursor-default',
            )}
          />
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {draft}
        </TooltipContent>
      </Tooltip>

      {isFrozen && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="secondary"
              aria-label="Frozen publication record"
              className="h-5 gap-1 px-1.5 text-10 font-medium shrink-0 cursor-default"
            >
              <Lock className="size-2.5 shrink-0" strokeWidth={1.75} />
              <span>Frozen</span>
            </Badge>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {run.frozenReason
              ? `Frozen record: ${run.frozenReason}`
              : 'Frozen record (immutable metrics & provenance)'}
          </TooltipContent>
        </Tooltip>
      )}

      {isTrash && canEdit && onRestore && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm"
              type="button"
              onClick={onRestore}
              aria-label="Restore run"
              className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
            >
              <RotateCcw className="size-3.5 shrink-0" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Restore run
          </TooltipContent>
        </Tooltip>
      )}

      {onClose && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm"
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="lg:hidden relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
            >
              <X className="size-4 shrink-0" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Close inspector
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
