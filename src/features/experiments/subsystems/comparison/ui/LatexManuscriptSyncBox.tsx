'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { ManuscriptPageOption } from '../../../types/group.types';

interface LatexManuscriptSyncBoxProps {
  manuscriptPages: ManuscriptPageOption[];
  selectedPageId: string;
  onSelectPageId: (pageId: string) => void;
  targetFilePath: string;
  onTargetFilePathChange: (path: string) => void;
  placeholderPath: string;
  hasSource: boolean;
  isSyncing: boolean;
  syncedPageLink: { href: string; filePath: string } | null;
  onSync: () => void;
  onNavigateAway: () => void;
}

export function LatexManuscriptSyncBox({
  manuscriptPages,
  selectedPageId,
  onSelectPageId,
  targetFilePath,
  onTargetFilePathChange,
  placeholderPath,
  hasSource,
  isSyncing,
  syncedPageLink,
  onSync,
  onNavigateAway,
}: LatexManuscriptSyncBoxProps) {
  if (manuscriptPages.length === 0) return null;

  return (
    <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-12 font-medium text-foreground shrink-0">
          Sync to LaTeX Page
        </span>
        {syncedPageLink && (
          <Link
            href={syncedPageLink.href}
            onClick={onNavigateAway}
            className="inline-flex items-center gap-1 min-w-0 text-11 font-medium text-primary hover:underline"
          >
            <span className="truncate max-w-[180px]">
              Open {syncedPageLink.filePath}
            </span>
            <ArrowUpRight className="size-3 shrink-0" strokeWidth={1.5} />
          </Link>
        )}
      </div>

      <div className="space-y-2">
        <Select value={selectedPageId} onValueChange={onSelectPageId}>
          <SelectTrigger
            size="sm"
            aria-label="Target manuscript page"
            className="w-full min-w-0 text-12 bg-background border-border rounded-md cursor-pointer"
          >
            <SelectValue placeholder="Select manuscript page" />
          </SelectTrigger>
          <SelectContent
            position="popper"
            className="w-[var(--radix-select-trigger-width)] max-w-[min(24rem,calc(100vw-2rem))] max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
          >
            {manuscriptPages.map((pg) => (
              <SelectItem
                key={pg.id}
                value={pg.id}
                className="text-12 rounded-md py-1.5 px-2"
              >
                {pg.title || 'Untitled Manuscript'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Input
            value={targetFilePath}
            onChange={(e) => onTargetFilePathChange(e.target.value)}
            placeholder={placeholderPath}
            aria-label="Target LaTeX file path"
            className="h-8 flex-1 min-w-0 text-11 font-mono bg-background border-border rounded-md"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedPageId || !hasSource || isSyncing}
            onClick={onSync}
            className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer shrink-0"
          >
            {isSyncing ? 'Syncing...' : 'Sync'}
          </Button>
        </div>
      </div>
    </div>
  );
}
