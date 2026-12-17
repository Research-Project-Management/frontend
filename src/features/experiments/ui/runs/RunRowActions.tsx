'use client';

import React, { useState } from 'react';
import {
  Award,
  Box,
  CopyPlus,
  Download,
  FileCode2,
  Flag,
  Info,
  Lock,
  MoreVertical,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/shared/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../types/run.types';

import { Button } from '@/shared/components/ui/button';
export interface RunActionHandlers {
  onInspect: (runId: string) => void;
  onCloneRun?: (runId: string) => void;
  onToggleStar?: (run: ExperimentRunItem) => void;
  onToggleBaseline?: (run: ExperimentRunItem) => void;
  onToggleSota?: (run: ExperimentRunItem) => void;
  onPackageCapsule?: (runId: string) => void;
  onFreezeRun?: (run: ExperimentRunItem) => void;
  onExportLatex?: (runId: string) => void;
  onExportCsv?: (run: ExperimentRunItem) => void;
  onDelete?: (run: ExperimentRunItem) => void;
  onRestore?: (runId: string) => void;
}

const MENU_ITEM_CLASS =
  'h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors';

interface RunContextMenuProps extends RunActionHandlers {
  run: ExperimentRunItem;
  isTrash: boolean;
  canEdit: boolean;
  children: React.ReactNode;
}

export function RunContextMenu({
  run,
  isTrash,
  canEdit,
  onInspect,
  onCloneRun,
  onToggleStar,
  onToggleBaseline,
  onToggleSota,
  onPackageCapsule,
  onFreezeRun,
  onExportLatex,
  onExportCsv,
  onDelete,
  onRestore,
  children,
}: RunContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent
        collisionPadding={12}
        className="min-w-[13.5rem] w-max max-w-xs p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay select-none space-y-0.5"
      >
        <ContextMenuItem onClick={() => onInspect(run.id)} className={MENU_ITEM_CLASS}>
          <Info className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
          <span>Inspect details</span>
        </ContextMenuItem>

        {!isTrash && canEdit && onCloneRun && (
          <ContextMenuItem onClick={() => onCloneRun(run.id)} className={MENU_ITEM_CLASS}>
            <CopyPlus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            <span>Clone run</span>
          </ContextMenuItem>
        )}

        {isTrash ? (
          canEdit && onRestore ? (
            <ContextMenuItem onClick={() => onRestore(run.id)} className={MENU_ITEM_CLASS}>
              <RotateCcw className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              <span>Restore</span>
            </ContextMenuItem>
          ) : null
        ) : (
          <>
            {canEdit && !run.isFrozen && (
              <>
                <ContextMenuItem onClick={() => onToggleStar?.(run)} className={MENU_ITEM_CLASS}>
                  <Star className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>{run.isStarred ? 'Remove star' : 'Star run'}</span>
                </ContextMenuItem>
                <ContextMenuItem onClick={() => onToggleBaseline?.(run)} className={MENU_ITEM_CLASS}>
                  <Flag className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>{run.isBaseline ? 'Unmark Baseline' : 'Mark as Baseline'}</span>
                </ContextMenuItem>
                <ContextMenuItem onClick={() => onToggleSota?.(run)} className={MENU_ITEM_CLASS}>
                  <Award className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>{run.isSota ? 'Unmark SOTA' : 'Mark as SOTA'}</span>
                </ContextMenuItem>
              </>
            )}

            {(onExportLatex || onExportCsv || (canEdit && onPackageCapsule)) && (
              <ContextMenuSeparator className="my-1" />
            )}

            {onExportLatex && (
              <ContextMenuItem onClick={() => onExportLatex(run.id)} className={MENU_ITEM_CLASS}>
                <FileCode2 className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Export LaTeX...</span>
              </ContextMenuItem>
            )}

            {onExportCsv && (
              <ContextMenuItem onClick={() => onExportCsv(run)} className={MENU_ITEM_CLASS}>
                <Download className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Export CSV</span>
              </ContextMenuItem>
            )}

            {canEdit && onPackageCapsule && (
              <ContextMenuItem onClick={() => onPackageCapsule(run.id)} className={MENU_ITEM_CLASS}>
                <Box className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Package Capsule...</span>
              </ContextMenuItem>
            )}

            {canEdit && !run.isFrozen && onFreezeRun && (
              <ContextMenuItem onClick={() => onFreezeRun(run)} className={MENU_ITEM_CLASS}>
                <Lock className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Freeze run...</span>
              </ContextMenuItem>
            )}

            {canEdit && onDelete && !run.isFrozen && (
              <>
                <ContextMenuSeparator className="my-1" />
                <ContextMenuItem
                  onClick={() => onDelete(run)}
                  className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
                >
                  <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                  <span>Move to trash</span>
                </ContextMenuItem>
              </>
            )}
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

interface RunRowActionsProps extends RunActionHandlers {
  run: ExperimentRunItem;
  isTrash: boolean;
  canEdit: boolean;
}

export function RunRowActions({
  run,
  isTrash,
  canEdit,
  onInspect,
  onCloneRun,
  onToggleStar,
  onToggleBaseline,
  onToggleSota,
  onPackageCapsule,
  onFreezeRun,
  onExportLatex,
  onExportCsv,
  onDelete,
  onRestore,
}: RunRowActionsProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (isTrash && !canEdit) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex items-center justify-end transition-opacity duration-150',
        isOpen
          ? 'opacity-100'
          : 'opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100',
      )}
    >
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label={`Actions for ${run.name}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              'relative size-6 rounded-md p-0 flex items-center justify-center transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden',
              isOpen
                ? 'bg-background text-foreground border border-border hover:bg-background'
                : 'text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border',
            )}
          >
            <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="bottom"
          align="end"
          sideOffset={4}
          collisionPadding={12}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
          className="min-w-[13.5rem] w-max max-w-xs p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay select-none space-y-0.5"
        >
          <DropdownMenuItem onClick={() => onInspect(run.id)} className={MENU_ITEM_CLASS}>
            <Info className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            <span>Inspect details</span>
          </DropdownMenuItem>

          {!isTrash && canEdit && onCloneRun && (
            <DropdownMenuItem onClick={() => onCloneRun(run.id)} className={MENU_ITEM_CLASS}>
              <CopyPlus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              <span>Clone run</span>
            </DropdownMenuItem>
          )}

          {isTrash ? (
            canEdit && onRestore ? (
              <DropdownMenuItem onClick={() => onRestore(run.id)} className={MENU_ITEM_CLASS}>
                <RotateCcw className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Restore</span>
              </DropdownMenuItem>
            ) : null
          ) : (
            <>
              {canEdit && !run.isFrozen && (
                <>
                  <DropdownMenuItem onClick={() => onToggleStar?.(run)} className={MENU_ITEM_CLASS}>
                    <Star className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    <span>{run.isStarred ? 'Remove star' : 'Star run'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onToggleBaseline?.(run)} className={MENU_ITEM_CLASS}>
                    <Flag className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    <span>{run.isBaseline ? 'Unmark Baseline' : 'Mark as Baseline'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onToggleSota?.(run)} className={MENU_ITEM_CLASS}>
                    <Award className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    <span>{run.isSota ? 'Unmark SOTA' : 'Mark as SOTA'}</span>
                  </DropdownMenuItem>
                </>
              )}

              {(onExportLatex || onExportCsv || (canEdit && onPackageCapsule)) && (
                <DropdownMenuSeparator className="my-1" />
              )}

              {onExportLatex && (
                <DropdownMenuItem onClick={() => onExportLatex(run.id)} className={MENU_ITEM_CLASS}>
                  <FileCode2 className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Export LaTeX...</span>
                </DropdownMenuItem>
              )}

              {onExportCsv && (
                <DropdownMenuItem onClick={() => onExportCsv(run)} className={MENU_ITEM_CLASS}>
                  <Download className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Export CSV</span>
                </DropdownMenuItem>
              )}

              {canEdit && onPackageCapsule && (
                <DropdownMenuItem onClick={() => onPackageCapsule(run.id)} className={MENU_ITEM_CLASS}>
                  <Box className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Package Capsule...</span>
                </DropdownMenuItem>
              )}

              {canEdit && !run.isFrozen && onFreezeRun && (
                <DropdownMenuItem onClick={() => onFreezeRun(run)} className={MENU_ITEM_CLASS}>
                  <Lock className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Freeze run...</span>
                </DropdownMenuItem>
              )}

              {canEdit && onDelete && !run.isFrozen && (
                <>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem
                    onClick={() => onDelete(run)}
                    className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
                  >
                    <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                    <span>Move to trash</span>
                  </DropdownMenuItem>
                </>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
