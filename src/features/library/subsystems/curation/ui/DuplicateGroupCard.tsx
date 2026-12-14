'use client';

import React, { useMemo } from 'react';
import { openInNewTab, buildReaderPaperUrl } from '@/features/library/core/coordinator/citation.coordinator';
import {
  GitMerge, FileText, Calendar, ExternalLink, ChevronRight, Columns,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { getItemAuthorsSummary } from '@/features/library/core/view-models/library.view-model';
import { inspectItemDifferences } from '@/features/library/subsystems/curation/core/curation.view-model';
import type { Item, DuplicateGroup } from '@/features/library/types/core.types';

export function InlineDiffView({
  items,
  recommendedMasterId,
}: {
  items: Item[];
  recommendedMasterId?: string;
}) {
  const diff = useMemo(
    () => inspectItemDifferences(items, recommendedMasterId || items[0]?.id),
    [items, recommendedMasterId],
  );

  return (
    <div className="p-4 bg-muted border-t border-border space-y-2.5">
      <div className="flex items-center justify-between text-11 text-foreground font-medium">
        <span className="flex items-center gap-1.5 font-semibold text-foreground">
          <Columns className="size-3.5 text-foreground" />
          Field-by-Field Comparison
        </span>
        <div className="flex items-center gap-2">
          {diff.conflictCount > 0 ? (
            <Badge variant="outline" className="text-10 h-4 px-1.5 border-warning/30 text-warning bg-warning/10 font-normal">
              {diff.conflictCount} conflict(s)
            </Badge>
          ) : (
            <Badge variant="outline" className="text-10 h-4 px-1.5 border-success/30 text-success bg-success/10 font-normal">
              Identical
            </Badge>
          )}
          <span className="text-10 font-mono">{diff.fields.length} fields evaluated</span>
        </div>
      </div>

      <div className="rounded-md border border-border overflow-hidden bg-background">
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-left border-collapse text-11">
            <thead className="sticky top-0 bg-muted backdrop-blur-xs z-10 border-b border-border">
              <tr className="text-foreground font-medium">
                <th className="w-36 px-3 py-1.5">Field</th>
                {items.map((it, idx) => (
                  <th key={it.id || idx} className="px-3 py-1.5">Version {idx + 1}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {diff.fields.map((field) => (
                <tr
                  key={field.key}
                  className={cn('transition-colors', field.hasConflict ? 'bg-warning/5 hover:bg-warning/10' : 'hover:bg-muted')}
                >
                  <td className="px-3 py-2 font-medium text-foreground align-top">
                    <div className="space-y-0.5">
                      <span>{field.label}</span>
                      {field.hasConflict ? (
                        <span className="block text-9 text-warning font-mono">conflict</span>
                      ) : (
                        <span className="block text-9 text-muted-foreground font-mono">identical</span>
                      )}
                    </div>
                  </td>
                  {field.options.map((opt, optIdx) => (
                    <td key={`${opt.itemId || 'opt'}-${optIdx}`} className="px-3 py-2 align-top text-foreground">
                      <div className="line-clamp-3 leading-relaxed text-11">
                        {opt.isEmpty ? <span className="italic text-muted-foreground">(Empty)</span> : opt.displayValue}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function getMatchReasonLabel(group: DuplicateGroup): string {
  switch (group.matchType) {
    case 'DOI':
      return 'Matching DOI';
    case 'ARXIV':
      return 'Matching arXiv ID';
    case 'PMID':
      return 'Matching PMID';
    case 'ISBN':
      return 'Matching ISBN';
    case 'INGESTION_SUSPECT':
      return 'Ingestion Suspect';
    default:
      return 'Matching Title & Author';
  }
}

export interface DuplicateGroupCardProps {
  group: DuplicateGroup;
  groupIdx: number;
  groupKey: string;
  spaceId: string;
  canEdit: boolean;
  activeItemId: string | null;
  isSelectedGroup: boolean;
  isChecked: boolean;
  isDiffExpanded: boolean;
  onSelectGroup: (groupKey: string, e: React.MouseEvent) => void;
  onToggleChecked: (groupKey: string) => void;
  onToggleInlineDiff: (groupKey: string, e: React.MouseEvent) => void;
  onDismissGroup: (groupKey: string) => void;
  onOpenMerge: (group: DuplicateGroup, groupKey: string) => void;
  onSelectItem: (groupKey: string, itemId: string) => void;
}

export function DuplicateGroupCard({
  group,
  groupIdx,
  groupKey,
  spaceId,
  canEdit,
  activeItemId,
  isSelectedGroup,
  isChecked,
  isDiffExpanded,
  onSelectGroup,
  onToggleChecked,
  onToggleInlineDiff,
  onDismissGroup,
  onOpenMerge,
  onSelectItem,
}: DuplicateGroupCardProps) {
  const items = (group.items || []) as Item[];
  const isHighConfidence = group.confidence === 'high';
  const itemTypes = Array.from(new Set(items.map((it) => it.itemType).filter(Boolean)));
  const hasMismatchedTypes = itemTypes.length > 1;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => onSelectGroup(groupKey, e)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggleChecked(groupKey);
        }
      }}
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 140px' }}
      className={cn(
        'rounded-md border bg-card overflow-hidden transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
        isSelectedGroup
          ? 'border-primary ring-1 ring-primary'
          : 'border-border hover:border-border-hover',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-background border-b border-border">
        <div className="flex items-center gap-2.5">
          {canEdit && (
            <div
              role="presentation"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center"
            >
              <Checkbox
                checked={isChecked}
                onCheckedChange={() => onToggleChecked(groupKey)}
                aria-label={`Select duplicate group #${groupIdx + 1}`}
                className="cursor-pointer"
              />
            </div>
          )}
          <span className="text-12 font-semibold text-foreground">Group #{groupIdx + 1}</span>
          <Badge variant={isHighConfidence ? 'default' : 'secondary'} className="text-11 font-normal h-5 rounded-md">
            {getMatchReasonLabel(group)}
          </Badge>
          <Badge variant="outline" className="text-10 text-foreground font-normal h-5 rounded-md">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Badge>
          {hasMismatchedTypes && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="text-10 text-warning border-warning/30 bg-warning/10 font-normal h-5 rounded-md cursor-default">
                  Cross-Type Group
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="top">Cross-Type Group — master type will be unified on merge</TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => onToggleInlineDiff(groupKey, e)}
            className={cn(
              'h-8 px-2.5 text-12 gap-1.5 transition-colors cursor-pointer',
              isDiffExpanded ? 'bg-primary/10 text-primary font-medium' : 'text-foreground hover:bg-muted',
            )}
          >
            <Columns className="size-3.5" />
            <span>{isDiffExpanded ? 'Hide Diff' : 'Inline Diff'}</span>
          </Button>

          {canEdit && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => { e.stopPropagation(); onDismissGroup(groupKey); }}
                className="h-8 px-2.5 text-12 text-foreground hover:bg-muted cursor-pointer"
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                onClick={(e) => { e.stopPropagation(); onOpenMerge(group, groupKey); }}
                className="h-8 px-3 text-12 gap-1.5 font-medium shadow-none cursor-pointer"
              >
                <GitMerge className="h-3.5 w-3.5" />
                Merge this group
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="divide-y divide-border-subtle">
        {items.map((item, itemIdx) => {
          const isSelected = activeItemId === item.id;
          const authorFormatted = getItemAuthorsSummary(item);
          const authorStr = authorFormatted !== '-' && authorFormatted !== '—' ? authorFormatted : '';

          return (
            <div
              key={item.id || itemIdx}
              onClick={(e) => {
                e.stopPropagation();
                onSelectItem(groupKey, item.id);
              }}
              onDoubleClick={() => openInNewTab(buildReaderPaperUrl(item.id, { spaceId: item.projectId || spaceId }))}
              className={cn(
                'flex items-center justify-between gap-4 px-5 py-3 cursor-pointer transition-colors text-13',
                isSelected ? 'bg-muted' : 'hover:bg-muted',
              )}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <FileText className="h-4 w-4 text-foreground shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-foreground truncate">
                    {item.title || 'Untitled item'}
                  </div>
                  <div className="flex items-center gap-2 text-11 text-foreground mt-0.5 truncate">
                    {authorStr && <span>{authorStr}</span>}
                    {item.year && (
                      <span className="flex items-center gap-0.5">
                        • <Calendar className="h-3 w-3 inline" /> {item.year}
                      </span>
                    )}
                    {item.publicationTitle && <span>• {item.publicationTitle}</span>}
                    {item.doi && (
                      <span className="font-mono text-10 text-foreground">
                        • DOI: {item.doi}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        openInNewTab(buildReaderPaperUrl(item.id, { spaceId: item.projectId || spaceId }));
                      }}
                      className="size-7 text-foreground hover:bg-muted cursor-pointer"
                      aria-label="Open in Reader"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Open in Reader</TooltipContent>
                </Tooltip>
                <ChevronRight className="h-4 w-4 text-foreground" />
              </div>
            </div>
          );
        })}
      </div>

      {isDiffExpanded && (
        <InlineDiffView
          items={items}
          recommendedMasterId={group.recommendedMasterId}
        />
      )}
    </div>
  );
}
