'use client';

/**
 * DocumentConflictDialog.tsx
 *
 * Review surface for a document that needs reconciliation before it can be saved.
 *
 * Provides:
 * - Summary metrics (added/removed lines, character delta via computeUnsyncedEditDiffSummary)
 * - Visual Diff inspection comparing local and remote versions
 * - Interactive Merge Editor allowing a deliberate custom resolution
 * - Safe actions that preserve the local draft until the user chooses a version
 */

import React, { useState, useMemo } from 'react';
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
import { Textarea } from '@/shared/components/ui/textarea';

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
  const [activeTab, setActiveTab] = useState<'diff' | 'merge'>('diff');
  const [draftState, setDraftState] = useState<{
    conflictRef: DocumentConflict | null | undefined;
    text: string;
  }>({
    conflictRef: conflict,
    text: conflict?.localContent ?? '',
  });

  const mergedText =
    draftState.conflictRef === conflict ? draftState.text : (conflict?.localContent ?? '');
  const setMergedText = (nextText: string) => {
    setDraftState({ conflictRef: conflict, text: nextText });
  };

  const diffSummary: UnsyncedEditDiffSummary | null = useMemo(() => {
    if (!conflict) return null;
    return computeUnsyncedEditDiffSummary(conflict.localContent, conflict.remoteContent, 30);
  }, [conflict]);

  if (!conflict) return null;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose?.()}>
      <DialogContent
        className="w-[95vw] sm:max-w-3xl max-h-[82vh] flex flex-col gap-0 text-foreground bg-background border border-border shadow-raised-200 p-0 rounded-md overflow-hidden"
        data-testid="document-conflict-dialog"
      >
        <DialogHeader className="shrink-0 flex-row items-center justify-between border-b border-border px-5 py-3.5 pr-12">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight truncate">
            Conflict in <span className="font-mono font-medium">{fileName}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            A newer saved version of {fileName} is available while your local edits are unsaved.
          </DialogDescription>
        </DialogHeader>

        <div
          className="flex shrink-0 items-center justify-between border-b border-border px-5 bg-muted/15"
          role="tablist"
          aria-label="Conflict resolution view"
        >
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              type="button"
              data-testid="tab-diff"
              role="tab"
              aria-selected={activeTab === 'diff'}
              onClick={() => setActiveTab('diff')}
              className={`h-9 rounded-none border-b-2 px-3 text-12 font-medium transition-colors ${
                activeTab === 'diff'
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              Diff
            </Button>
            <Button
              variant="ghost"
              type="button"
              data-testid="tab-merge"
              role="tab"
              aria-selected={activeTab === 'merge'}
              onClick={() => setActiveTab('merge')}
              className={`h-9 rounded-none border-b-2 px-3 text-12 font-medium transition-colors ${
                activeTab === 'merge'
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              Merge editor
            </Button>
          </div>

          {diffSummary && !diffSummary.identical && (
            <div
              className="flex items-center gap-2 font-mono text-12"
              data-testid="conflict-diff-metrics"
            >
              <span className="text-success">+{diffSummary.addedLines}</span>
              <span className="text-destructive">−{diffSummary.removedLines}</span>
            </div>
          )}
        </div>

        {activeTab === 'diff' ? (
          <div className="flex-1 min-h-0 overflow-y-auto bg-background font-mono text-13">
            {diffSummary?.identical ? (
              <div className="flex items-center justify-center h-36 text-13 font-sans text-muted-foreground">
                Both versions have identical content.
              </div>
            ) : (
              <div className="divide-y divide-border/30">
                {diffSummary?.preview.map((line, idx) => {
                  const isAdded = line.type === 'added';
                  return (
                    <div
                      key={idx}
                      className={`flex items-start px-4 py-1 leading-relaxed ${
                        isAdded
                          ? 'bg-success/10 text-foreground'
                          : 'bg-destructive/10 text-foreground'
                      }`}
                    >
                      <span className="w-10 select-none shrink-0 text-right pr-3 text-12 text-foreground/60">
                        {line.lineNumber}
                      </span>
                      <span
                        className={`w-5 select-none shrink-0 font-semibold ${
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
        ) : (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-end gap-1.5 border-b border-border/60 px-5 py-1.5 bg-muted/10 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-12 px-2 text-muted-foreground hover:text-foreground"
                onClick={() => setMergedText(conflict.localContent)}
              >
                Reset to local
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-12 px-2 text-muted-foreground hover:text-foreground"
                onClick={() => setMergedText(conflict.remoteContent)}
              >
                Reset to server
              </Button>
            </div>
            <Textarea
              className="field-sizing-fixed min-h-[280px] block text-[length:inherit] dark:bg-canvas flex-1 w-full px-5 py-3 font-mono text-13 leading-relaxed bg-canvas text-foreground border-0 rounded-none resize-none focus:outline-none focus-visible:ring-0"
              value={mergedText}
              onChange={(e) => setMergedText(e.target.value)}
              spellCheck={false}
              aria-label="Merged document content"
              data-testid="conflict-merge-textarea"
            />
          </div>
        )}

        <DialogFooter className="shrink-0 flex flex-row items-center justify-between gap-2 border-t border-border px-5 py-3 bg-muted/10">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-12 h-8 cursor-pointer"
            onClick={() => onResolve('take-remote')}
            data-testid="btn-take-remote"
          >
            Use server version
          </Button>
          <div className="flex items-center gap-2">
            {activeTab === 'diff' ? (
              <Button
                type="button"
                size="sm"
                className="text-12 h-8 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => onResolve('keep-local')}
                data-testid="btn-keep-local"
              >
                Keep my changes
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="text-12 h-8 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => onResolve('custom-merge', mergedText)}
                data-testid="btn-apply-merge"
              >
                Save merged changes
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default DocumentConflictDialog;
