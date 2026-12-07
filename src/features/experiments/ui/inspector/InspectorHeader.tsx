'use client';

import React, { useState } from 'react';
import { Copy, Lock, MoreVertical, RotateCcw, Star, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useFreezeRunCoordinator } from '../../core/coordinator/evaluation.coordinator';
import type { ExperimentRunItem } from '../../types/run.types';
import { FreezeRunModal } from './FreezeRunModal';

interface InspectorHeaderProps {
  spaceId?: string | null;
  run: ExperimentRunItem;
  canEdit: boolean;
  onRename: (name: string) => void;
  onToggleStar?: () => void;
  onClone?: () => void;
  onRestore?: () => void;
  onClose?: () => void;
}

export function InspectorHeader({
  spaceId = null,
  run,
  canEdit,
  onRename,
  onToggleStar,
  onClone,
  onRestore,
  onClose,
}: InspectorHeaderProps) {
  const isTrash = Boolean(run.deletedAt);
  const isFrozen = Boolean(run.isFrozen);
  const editable = canEdit && !isTrash && !isFrozen;
  const canManageRun = canEdit && !isTrash;
  const [draft, setDraft] = useState(run.name);
  const [confirmFreezeOpen, setConfirmFreezeOpen] = useState(false);
  const { freezeRun, isFreezing } = useFreezeRunCoordinator(spaceId);

  const commit = () => {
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
          <input
            type="text"
            value={draft}
            aria-label="Run name"
            readOnly={!editable}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(run.name);
                e.currentTarget.blur();
              }
            }}
            className={cn(
              'flex-1 min-w-0 h-8 px-1.5 text-13 font-semibold tracking-tight text-foreground rounded-md outline-none truncate border transition-colors',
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

      {canManageRun && onToggleStar && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleStar}
              aria-label={run.isStarred ? 'Remove star' : 'Star run'}
              className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden"
            >
              <Star
                className={cn(
                  'size-3.5 shrink-0',
                  run.isStarred ? 'fill-warning text-warning' : 'text-muted-foreground',
                )}
                strokeWidth={1.5}
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {run.isStarred ? 'Starred (click to unstar)' : 'Star run'}
          </TooltipContent>
        </Tooltip>
      )}

      {canManageRun && (onClone || !isFrozen) && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More run actions"
              className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden"
            >
              <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={4}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="min-w-[11.5rem] p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 select-none space-y-0.5"
          >
            {onClone && (
              <DropdownMenuItem
                onClick={onClone}
                className="h-8 gap-2.5 px-2.5 text-12 font-normal rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted outline-none"
              >
                <Copy className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Clone run</span>
              </DropdownMenuItem>
            )}
            {!isFrozen && spaceId && (
              <>
                {onClone && <DropdownMenuSeparator className="my-1" />}
                <DropdownMenuItem
                  onClick={() => setConfirmFreezeOpen(true)}
                  className="h-8 gap-2.5 px-2.5 text-12 font-normal rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted outline-none"
                >
                  <Lock className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Freeze run...</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {isTrash && canEdit && onRestore && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onRestore}
              aria-label="Restore run"
              className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
            >
              <RotateCcw className="size-3.5 shrink-0" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Restore run
          </TooltipContent>
        </Tooltip>
      )}

      {onClose && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="lg:hidden relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
            >
              <X className="size-4 shrink-0" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Close inspector
          </TooltipContent>
        </Tooltip>
      )}

      <FreezeRunModal
        open={confirmFreezeOpen}
        onOpenChange={setConfirmFreezeOpen}
        runName={run.name}
        isLoading={isFreezing}
        onConfirm={async (reason) => {
          await freezeRun(run.id, reason);
          setConfirmFreezeOpen(false);
        }}
      />
    </div>
  );
}
