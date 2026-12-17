'use client';

import React from 'react';
import { Check, X } from 'lucide-react';
import type { EditorPatchItem } from '@/features/ai';
import type { PendingPatchFileSummary } from '../hooks/useAiPatchReview';
import { Button } from '@/shared/components/ui/button';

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
            <Button variant="outline"
              key={file.filePath}
              type="button"
              onClick={() => onReviewPatch(file.firstPatch)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1.5 whitespace-normal inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-background border border-border text-foreground hover:border-foreground/30 hover:bg-muted/60 transition-colors cursor-pointer font-mono text-11"
              title={`Review diff in ${file.filePath}`}
            >
              <span className="truncate max-w-[130px]">{file.filePath}</span>
              {file.count > 1 && (
                <span className="text-10 text-muted-foreground font-sans">
                  ({file.count})
                </span>
              )}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <Button variant="ghost"
          type="button"
          onClick={onDismiss}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          title="Dismiss changes"
          aria-label="Dismiss changes"
        >
          <X className="size-3.5" aria-hidden="true" />
        </Button>

        <Button variant="ghost"
          type="button"
          onClick={onApplyAll}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title="Apply all changes"
          aria-label="Apply all changes"
        >
          <Check className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
