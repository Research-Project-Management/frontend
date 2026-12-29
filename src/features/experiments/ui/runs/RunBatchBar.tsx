'use client';

import React, { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Box, Download, FileCode2, GitCompare, RotateCcw, Trash2, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { useExperimentsUIStore } from '../../core/store/ui.store';

const emptySubscribe = () => () => {};
const subscribeClientTrue = () => true;
const subscribeServerFalse = () => false;

interface RunBatchBarProps {
  isTrash: boolean;
  canEdit: boolean;
  onExportCsv: (ids: string[]) => void;
  onRestoreSelected: (ids: string[]) => void;
  onDeleteSelected: (ids: string[]) => void;
  onHardDeleteSelected?: (ids: string[]) => void;
}

export function RunBatchBar({
  isTrash,
  canEdit,
  onExportCsv,
  onRestoreSelected,
  onDeleteSelected,
  onHardDeleteSelected,
}: RunBatchBarProps) {
  const selectedRunIds = useExperimentsUIStore((s) => s.selectedRunIds);
  const clearSelectedRuns = useExperimentsUIStore((s) => s.clearSelectedRuns);
  const setCompareRunIds = useExperimentsUIStore((s) => s.setCompareRunIds);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const openModal = useExperimentsUIStore((s) => s.openModal);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    subscribeClientTrue,
    subscribeServerFalse,
  );

  const ids = Array.from(selectedRunIds);
  const count = ids.length;

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  const compareButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={count < 2}
      onClick={() => {
        setCompareRunIds(ids);
        setActiveView('compare-runs');
      }}
      className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer shadow-none"
    >
      <GitCompare className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
      <span>Compare</span>
    </Button>
  );

  return createPortal(
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="experiments-batch-bar"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 bg-background border border-border rounded-md select-none shadow-raised-200 max-w-[calc(100vw-1.5rem)] overflow-x-auto scrollbar-none"
        >
          <div className="flex items-center gap-1.5 pr-2.5 border-r border-border">
            <span className="text-12 font-medium text-foreground whitespace-nowrap">
              <span className="font-mono tabular-nums">{count}</span> selected
            </span>
          </div>

          {!isTrash && (
            <>
              {count < 2 ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      className="inline-flex rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {compareButton}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Select 2+ runs to compare
                  </TooltipContent>
                </Tooltip>
              ) : (
                compareButton
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openModal('export-latex', { runIds: ids })}
                className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer shadow-none"
              >
                <FileCode2 className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                <span>Export LaTeX</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onExportCsv(ids)}
                className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer shadow-none"
              >
                <Download className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                <span>Export CSV</span>
              </Button>

              {canEdit && count === 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openModal('create-capsule', { runId: ids[0] })}
                  className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer shadow-none"
                >
                  <Box className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                  <span>Package Capsule</span>
                </Button>
              )}
            </>
          )}

          {canEdit &&
            (isTrash ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRestoreSelected(ids)}
                  className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer shadow-none"
                >
                  <RotateCcw className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                  <span>Restore</span>
                </Button>
                {onHardDeleteSelected && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onHardDeleteSelected(ids)}
                    className="h-8 px-2.5 gap-1.5 text-12 font-medium text-destructive hover:bg-destructive/10 hover:text-destructive rounded-md cursor-pointer shadow-none"
                  >
                    <Trash2 className="size-3.5 shrink-0 text-destructive" strokeWidth={1.5} />
                    <span>Delete Permanently</span>
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDeleteSelected(ids)}
                className="h-8 px-2.5 gap-1.5 text-12 font-medium text-destructive hover:bg-destructive/10 hover:text-destructive rounded-md cursor-pointer shadow-none"
              >
                <Trash2 className="size-3.5 shrink-0 text-destructive" strokeWidth={1.5} />
                <span>Trash</span>
              </Button>
            ))}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-xs"
                type="button"
                onClick={clearSelectedRuns}
                aria-label="Clear selection"
              className="relative flex size-6 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer ml-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
              >
                <X className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={8}>
              Clear selection (Esc)
            </TooltipContent>
          </Tooltip>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
