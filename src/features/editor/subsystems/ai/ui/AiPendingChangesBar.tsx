'use client';

import React from 'react';
import { Check, X } from 'lucide-react';
import type { EditorPatchItem } from '@/features/ai';
import type { PendingPatchFileSummary } from '../hooks/useAiPatchReview';

export interface AiPendingChangesBarProps {
  uniqueFiles: PendingPatchFileSummary[];
  onReviewPatch: (patch: EditorPatchItem) => void;
  onDismiss: () => void;
  onApplyAll: () => void;
}

export function AiPendingChangesBar({
  uniqueFiles,
  onReviewPatch,
  onDismiss,
  onApplyAll,
}: AiPendingChangesBarProps) {
  return (
    <div
      role="region"
      aria-label="Pending file changes"
      className="mx-3 mb-1 px-2.5 py-1.5 rounded-md border border-border bg-card flex items-center justify-between gap-2 text-xs select-none shrink-0"
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        <span className="font-medium text-foreground/80 shrink-0 text-11">
          Changes:
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {uniqueFiles.map((file) => (
            <button
              key={file.filePath}
              type="button"
              onClick={() => onReviewPatch(file.firstPatch)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-background border border-border text-foreground hover:border-foreground/30 hover:bg-muted/60 transition-colors cursor-pointer font-mono text-11"
              title={`Review diff in ${file.filePath}`}
            >
              <span className="truncate max-w-[130px]">{file.filePath}</span>
              {file.count > 1 && (
                <span className="text-10 text-muted-foreground font-sans">
                  ({file.count})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          title="Dismiss changes"
          aria-label="Dismiss changes"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onApplyAll}
          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title="Apply all changes"
          aria-label="Apply all changes"
        >
          <Check className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
