'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Progress } from '@/shared/components/ui/progress';
import { ScrollArea } from '@/shared/components/ui/scroll-area';
import { CheckCircle2, AlertCircle, RefreshCw, Loader2, X } from 'lucide-react';
import { deriveProcessModalPhase, deriveProcessModalDisplayMode, classifyProcessItemStage, type ProcessModalState } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { cn } from '@/shared/lib/utils';

interface ProcessModalProps {
  state: ProcessModalState;
  onClose: () => void;
  onMinimize?: () => void;
  onRestore?: () => void;
}

function formatSourceLabel(raw?: string): string {
  if (!raw) return "-";
  const str = raw.trim();
  if (str.startsWith("http://") || str.startsWith("https://")) {
    try {
      const url = new URL(str);
      const pathname = url.pathname;
      const lastSeg = pathname.split("/").filter(Boolean).pop();
      if (lastSeg && lastSeg.length > 2) {
        return decodeURIComponent(lastSeg);
      }
      return `${url.hostname}${pathname}`;
    } catch {
      return str;
    }
  }
  return str;
}

function formatIngestionError(rawError?: string): string {
  if (!rawError) return "Extraction failed";
  // Strip internal saga rollback stage prefix for clean UI presentation
  const sagaMatch = rawError.match(/Saga rolled back after stage \w+:\s*(.*)/i);
  const clean = sagaMatch ? sagaMatch[1] : rawError;
  return clean || "Extraction failed";
}

const emptySubscribe = () => () => {};

export default function ProcessModal({
  state,
  onClose,
  onMinimize,
  onRestore,
}: ProcessModalProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const data = state.data;
  const total = data?.total || 1;
  const processed = data?.processed || 0;
  const percentage =
    data?.percentage ??
    (state.isComplete ? 100 : Math.round((processed / total) * 100));
  const items = data?.items || [];

  const batchPhase = deriveProcessModalPhase(state);
  const displayMode = deriveProcessModalDisplayMode(state);
  const isRunning = batchPhase === "RUNNING";
  const isErroredPhase = batchPhase === "FAILED" || batchPhase === "ABORTED";
  const isCompletedPhase =
    batchPhase === "COMPLETED" || batchPhase === "PARTIAL_FAILURE";

  // Auto-dismiss minimized pill when processing completes without errors
  useEffect(() => {
    if (displayMode === "MINIMIZED_PILL" && batchPhase === "COMPLETED") {
      const timer = setTimeout(() => {
        onClose();
      }, 3000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [displayMode, batchPhase, onClose]);

  // Compute active item index: the first item that is not yet in a terminal stage
  const activeIndex = !isRunning
    ? -1
    : items.findIndex((item) => {
        const stage = classifyProcessItemStage(item, batchPhase, false);
        return stage !== "SUCCEEDED" && stage !== "FAILED";
      });

  // ── Floating Minimized Widget ──────────────────────────────────────────────
  if (displayMode === "MINIMIZED_PILL") {
    if (!mounted || typeof document === "undefined") return null;

    return createPortal(
      <div
        onClick={onRestore}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onRestore?.();
          }
        }}
        role="button"
        tabIndex={0}
        aria-live="polite"
        aria-label="Click to view details"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 h-8 px-2.5 rounded-md border border-border bg-background shadow-raised-200 cursor-pointer hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors text-12 font-medium text-foreground select-none overflow-hidden group"
      >
        {/* Subtle Progress Bar Underline */}
        {isRunning && (
          <div
            className="absolute bottom-0 left-0 h-[2px] bg-primary transition-colors duration-300 ease-out"
            style={{ width: `${percentage}%` }}
          />
        )}

        {/* Status Icon */}
        {isErroredPhase ? (
          <AlertCircle className="size-3.5 text-destructive shrink-0" />
        ) : isCompletedPhase ? (
          <CheckCircle2 className="size-3.5 text-success shrink-0" />
        ) : (
          <Loader2 className="size-3.5 animate-spin text-foreground shrink-0 motion-reduce:animate-none" />
        )}

        {/* Status Label & Metrics */}
        <div className="flex items-center gap-1.5 leading-none">
          <span>
            {isErroredPhase
              ? "Processing failed"
              : isCompletedPhase
                ? "Processing complete"
                : total > 1
                  ? `Processing ${processed}/${total}`
                  : "Processing"}
          </span>
          {isRunning && (
            <span className="font-mono text-11 tabular-nums text-foreground font-normal">
              ({percentage}%)
            </span>
          )}
        </div>

        {/* Dismiss Button when Complete or Errored */}
        {(isCompletedPhase || isErroredPhase) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0.5 text-inherit hover:bg-transparent hover:bg-muted size-4 p-0.5 rounded-xs hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center ml-0.5 cursor-pointer outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label="Dismiss"
              >
                <X className="size-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6} className="text-11">
              Dismiss
            </TooltipContent>
          </Tooltip>
        )}
      </div>,
      document.body,
    );
  }

  if (displayMode === "HIDDEN") return null;

  // ── Main Process Modal ──────────────────────────────────────────────────────
  return (
    <Dialog
      open={displayMode === "EXPANDED"}
      onOpenChange={(open) => {
        if (!open) {
          if (isRunning && onMinimize) {
            onMinimize();
          } else {
            onClose();
          }
        }
      }}
    >
      <DialogContent className="w-[95vw] sm:max-w-[720px] p-5 sm:p-6 rounded-xl border border-border bg-background shadow-raised-200 font-sans gap-0 overflow-hidden">
        {/* Modal Header */}
        <div className="pb-3 flex items-start justify-between">
          <DialogHeader className="text-left">
            <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
              Metadata Retrieval
            </DialogTitle>
            <DialogDescription className="sr-only">
              Metadata Retrieval Process
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Modal Body */}
        <div className="space-y-3 bg-background">
          {/* Progress Overview */}
          <div className="space-y-2 pb-2">
            <div className="flex items-center justify-between text-12 font-medium">
              <span className="text-foreground">
                {isRunning
                  ? "Processing files..."
                  : isErroredPhase
                    ? "Processing failed"
                    : "All files processed"}
              </span>
              <span className="font-mono tabular-nums text-foreground font-semibold">
                {percentage}%
              </span>
            </div>

            {/* Global Progress Component */}
            <Progress
              value={percentage}
              className={cn(
                "h-1.5 w-full bg-muted",
                isErroredPhase && "[&>[data-slot=progress-indicator]]:bg-destructive",
              )}
            />
          </div>

          {/* Error Banner if any */}
          {state.error && (
            <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-12 text-destructive">
              {state.error}
            </div>
          )}

          {/* 2-Column Table: Attachment Name | Item Name */}
          {items.length > 0 && (
            <div className="pt-1">
              <div className="rounded-lg border border-border overflow-hidden bg-background">
                {/* Column Headers with gray fill */}
                <div className="grid grid-cols-[40%_60%] px-3.5 py-2 bg-muted border-b border-border text-11 font-medium text-foreground select-none">
                  <span>Attachment Name</span>
                  <span>Item Name</span>
                </div>

                {/* Rows wrapped in scrollable container with clean subtle dividers */}
                <ScrollArea
                  type="always"
                  className="max-h-[300px] [&>[data-slot=scroll-area-viewport]]:max-h-[300px]"
                >
                  <div className="divide-y divide-border-subtle">
                    {items.map((item, idx) => {
                      const itemStage = classifyProcessItemStage(
                        item,
                        batchPhase,
                        idx === activeIndex,
                      );
                      const isItemSuccess = itemStage === "SUCCEEDED";
                      const isItemFailed = itemStage === "FAILED";
                      const isItemProcessing = itemStage === "ACTIVE";

                    return (
                      <div
                        key={item.id || item.title || idx}
                        className="grid grid-cols-[40%_60%] px-3.5 py-2.5 items-center gap-3 hover:bg-muted transition-colors"
                      >
                        {/* Column 1: Attachment Name */}
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isItemSuccess ? (
                            <CheckCircle2 className="size-4 text-success shrink-0" />
                          ) : isItemProcessing ? (
                            <RefreshCw className="size-3.5 text-primary animate-spin [animation-duration:2s] shrink-0" />
                          ) : isItemFailed ? (
                            <AlertCircle className="size-4 text-destructive shrink-0" />
                          ) : (
                            <span className="size-4 rounded-full border border-border shrink-0" />
                          )}
                          <span
                            className="truncate text-12 text-foreground font-normal"
                            title={item.title}
                          >
                            {formatSourceLabel(item.title)}
                          </span>
                        </div>

                        {/* Column 2: Item Name */}
                        <div className="min-w-0">
                          {isItemSuccess ? (
                            <span
                              className="truncate block text-foreground font-normal text-12"
                              title={item.itemName || item.title}
                            >
                              {item.itemName || item.title}
                            </span>
                          ) : isItemProcessing ? (
                            <span className="text-foreground text-12 font-normal flex items-center gap-1.5">
                              {(item.status as string) === "UPLOADING"
                                ? "Uploading file..."
                                : "Extracting metadata..."}
                            </span>
                          ) : isItemFailed ? (
                            <span
                              className="truncate block text-destructive text-12 font-normal"
                              title={item.error || "Failed"}
                            >
                              {formatIngestionError(item.error)}
                            </span>
                          ) : (
                            <span className="text-foreground text-12 font-normal">
                              -
                            </span>
                          )}
                        </div>
                      </div>
                    );
                    })}
                  </div>
                </ScrollArea>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="pt-2 flex items-center justify-end gap-2">
          {isRunning && onMinimize ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onMinimize}
              className="h-8 px-4 text-13 font-medium rounded-md cursor-pointer"
            >
              Minimize
            </Button>
          ) : null}
          <Button
            type="button"
            variant={isRunning ? "outline" : "default"}
            size="sm"
            onClick={isRunning && onMinimize ? onMinimize : onClose}
            className="h-8 px-4 text-13 font-medium rounded-md cursor-pointer"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
