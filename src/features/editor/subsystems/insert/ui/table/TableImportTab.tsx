'use client';

/**
 * TableImportTab.tsx
 *
 * Tab panel for pasting Excel/TSV, CSV, or raw LaTeX tabular code into the table grid.
 */

import React from 'react';
import { Button } from '@/shared/components/ui/button';
import { Textarea } from '@/shared/components/ui/textarea';

export interface TableImportTabProps {
  importText: string;
  onChangeText: (value: string) => void;
  onCancel: () => void;
  onImport: () => void;
}

export function TableImportTab({
  importText,
  onChangeText,
  onCancel,
  onImport,
}: TableImportTabProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        <p className="text-12 text-muted-foreground">
          Paste cells copied from Excel or Google Sheets, CSV data, or an existing{' '}
          <code className="font-mono text-11 text-foreground">{'\\begin{tabular}'}</code> block.
        </p>
        <Textarea
          value={importText}
          onChange={(e) => onChangeText(e.target.value)}
          aria-label="Paste Excel, CSV, or LaTeX code"
          placeholder="Paste TSV, CSV, or \begin{tabular}...\end{tabular} snippet..."
          rows={8}
          className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-background w-full flex-1 min-h-[180px] p-3 text-12 font-mono rounded-md border border-border bg-background resize-none outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      <div className="px-5 py-3 border-t border-border bg-background flex items-center justify-end gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          className="h-8 px-3 text-12 cursor-pointer shadow-none"
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!importText.trim()}
          onClick={onImport}
          className="h-8 px-3 text-12 font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none"
        >
          Import to grid
        </Button>
      </div>
    </div>
  );
}
