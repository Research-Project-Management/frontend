'use client';

/**
 * DocumentConflictDialog.tsx
 *
 * Simple comparison modal when a file was updated elsewhere while local edits exist.
 * Shows what changed and lets the user choose: Use latest or Keep mine.
 */

import React, { useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import {
  computeUnsyncedEditDiffSummary,
  type UnsyncedEditDiffSummary,
} from '@/features/editor/domain/document/unsynced-edit-diff';
import type { DocumentConflict } from '@/features/editor/core/coordinator/session.coordinator';

export interface DocumentConflictDialogProps {
  open: boolean;
  conflict: DocumentConflict | null;
  fileName?: string;
  onResolve: (resolution: 'keep-local' | 'take-remote' | 'custom-merge', mergedContent?: string) => void;
  onClose?: () => void;
}

export function DocumentConflictDialog({
  open,
  conflict,
  fileName = 'document',
  onResolve,
  onClose,
}: DocumentConflictDialogProps) {
  const diffSummary: UnsyncedEditDiffSummary | null = useMemo(() => {
    if (!conflict) return null;
    return computeUnsyncedEditDiffSummary(conflict.localContent, conflict.remoteContent, 30);
  }, [conflict]);

  if (!conflict) return null;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose?.()}>
      <DialogContent
        className="w-[95vw] sm:max-w-2xl max-h-[80vh] flex flex-col gap-0 text-foreground bg-background border border-border shadow-raised-200 p-0 rounded-md overflow-hidden"
        data-testid="document-conflict-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border px-5 py-3.5 pr-12 bg-background">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight truncate">
            <span className="font-mono font-medium">{fileName}</span> was updated elsewhere
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose whether to load the latest version or keep your changes.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto bg-background py-2 font-mono text-13">
          {diffSummary?.identical ? (
            <div className="flex items-center justify-center h-32 text-13 font-sans text-muted-foreground">
              No differences found.
            </div>
          ) : (
            <div className="divide-y divide-border/30">
              {diffSummary?.preview.map((line, idx) => {
                const isAdded = line.type === 'added';
                return (
                  <div
                    key={idx}
                    className={`flex items-start px-5 py-1.5 leading-relaxed ${
                      isAdded
                        ? 'bg-success/10 text-foreground'
                        : 'bg-destructive/10 text-foreground'
                    }`}
                  >
                    <span className="w-9 select-none shrink-0 text-right pr-3 text-12 text-foreground/55">
                      {line.lineNumber}
                    </span>
                    <span
                      className={`w-4 select-none shrink-0 font-semibold ${
                        isAdded ? 'text-success' : 'text-destructive'
                      }`}
                    >
                      {isAdded ? '+' : '−'}
                    </span>
                    <pre className="font-mono whitespace-pre-wrap break-words flex-1 m-0">
                      {line.text}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 flex flex-row items-center sm:justify-between gap-2 border-t border-border px-5 py-3 bg-background">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-12 h-8 cursor-pointer"
            onClick={() => onResolve('take-remote')}
            data-testid="btn-take-remote"
          >
            Use latest
          </Button>
          <Button
            type="button"
            size="sm"
            className="text-12 h-8 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => onResolve('keep-local')}
            data-testid="btn-keep-local"
          >
            Keep mine
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default DocumentConflictDialog;
