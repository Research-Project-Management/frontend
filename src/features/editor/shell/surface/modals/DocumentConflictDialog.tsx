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
        className="w-[95vw] sm:max-w-4xl max-h-[85vh] flex flex-col gap-0 text-foreground bg-background border border-border shadow-raised-200 p-0 rounded-md overflow-hidden"
        data-testid="document-conflict-dialog"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="shrink-0 space-y-1 px-6 pt-6 pb-4">
          <DialogTitle className="text-15 font-semibold text-foreground tracking-tight">
            Changes need review
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground">
            A newer saved version of <span className="font-medium text-foreground">{fileName}</span> is available while your local edits are still unsaved. Your local changes are preserved until you choose how to continue.
          </DialogDescription>
        </DialogHeader>

        {diffSummary && (
          <div
            className="mx-6 mb-4 grid shrink-0 grid-cols-3 divide-x rounded-md border border-border bg-muted/20"
            data-testid="conflict-diff-metrics"
          >
            <div className="px-3 py-2">
              <div className="text-11 text-muted-foreground">Local changes</div>
              <div className="mt-0.5 font-mono text-12 text-success">+{diffSummary.addedLines} lines</div>
            </div>
            <div className="px-3 py-2">
              <div className="text-11 text-muted-foreground">Latest saved version</div>
              <div className="mt-0.5 font-mono text-12 text-foreground">−{diffSummary.removedLines} lines</div>
            </div>
            <div className="px-3 py-2">
              <div className="text-11 text-muted-foreground">Character delta</div>
              <div className="mt-0.5 font-mono text-12 text-foreground">
                {diffSummary.charDelta >= 0 ? `+${diffSummary.charDelta}` : diffSummary.charDelta}
              </div>
            </div>
          </div>
        )}

        <div className="mx-6 flex shrink-0 border-b border-border" role="tablist" aria-label="Conflict resolution view">
          <Button
            variant="ghost"
            type="button"
            data-testid="tab-diff"
            role="tab"
            aria-selected={activeTab === 'diff'}
            onClick={() => setActiveTab('diff')}
            className={`h-8 rounded-none border-b-2 px-3 text-12 font-medium transition-colors ${
              activeTab === 'diff'
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Diff Preview
          </Button>
          <Button
            variant="ghost"
            type="button"
            data-testid="tab-merge"
            role="tab"
            aria-selected={activeTab === 'merge'}
            onClick={() => setActiveTab('merge')}
            className={`h-8 rounded-none border-b-2 px-3 text-12 font-medium transition-colors ${
              activeTab === 'merge'
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Merge Editor
          </Button>
        </div>

        {activeTab === 'diff' ? (
          <div className="mx-6 mt-4 flex-1 min-h-0 overflow-y-auto rounded-md border border-border bg-muted/20 p-3 font-mono text-xs space-y-1">
            {diffSummary?.identical ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                Both versions have identical content.
              </div>
            ) : (
              <div className="space-y-1">
                {diffSummary?.preview.map((line, idx) => {
                  const isAdded = line.type === 'added';
                  return (
                    <div
                      key={idx}
                      className={`flex items-start px-2 py-0.5 rounded leading-relaxed text-11 ${
                        isAdded
                          ? 'bg-success/15 text-success'
                          : 'bg-destructive/15 text-destructive'
                      }`}
                    >
                      <span className="w-12 select-none shrink-0 opacity-60">
                        {isAdded ? `+${line.lineNumber}` : `−${line.lineNumber}`}
                      </span>
                      <span className="w-4 select-none shrink-0 font-semibold">
                        {isAdded ? '+' : '−'}
                      </span>
                      <pre className="font-mono whitespace-pre-wrap break-all flex-1 m-0">
                        {line.text}
                      </pre>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="mx-6 mt-4 flex-1 min-h-0 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="text-11 text-muted-foreground">
                Review the combined content before saving:
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground relative after:absolute after:-inset-1 after:content-['']"
                  onClick={() => setMergedText(conflict.localContent)}
                >
                  Reset to local
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground relative after:absolute after:-inset-1 after:content-['']"
                  onClick={() => setMergedText(conflict.remoteContent)}
                >
                  Reset to server
                </Button>
              </div>
            </div>
            <Textarea
              className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-canvas flex-1 w-full p-2.5 font-mono text-xs bg-canvas text-foreground border border-input rounded-md resize-none focus:outline-none focus:ring-1 focus:ring-ring"
              value={mergedText}
              onChange={(e) => setMergedText(e.target.value)}
              spellCheck={false}
              aria-label="Merged document content"
              data-testid="conflict-merge-textarea"
            />
          </div>
        )}

        <DialogFooter className="mt-4 shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-between gap-2 border-t border-border px-6 py-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex flex-col justify-center gap-0.5 sm:mr-2">
              <span className="text-11 text-muted-foreground">Nothing is overwritten automatically.</span>
              <span className="text-11 text-muted-foreground">Choose a version or review the changes.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs h-8 cursor-pointer relative after:absolute after:-inset-1 after:content-['']"
              onClick={() => onResolve('keep-local')}
              data-testid="btn-keep-local"
            >
              Keep my changes
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs h-8 cursor-pointer relative after:absolute after:-inset-1 after:content-['']"
              onClick={() => onResolve('take-remote')}
              data-testid="btn-take-remote"
            >
              Use latest version
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            className="text-xs bg-primary text-primary-foreground hover:bg-primary/90 h-8 cursor-pointer relative after:absolute after:-inset-1 after:content-['']"
            onClick={() => {
              if (activeTab === 'diff') {
                setActiveTab('merge');
                return;
              }
              onResolve('custom-merge', mergedText);
            }}
            data-testid="btn-apply-merge"
          >
            {activeTab === 'diff' ? 'Review and merge' : 'Save merged changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default DocumentConflictDialog;
