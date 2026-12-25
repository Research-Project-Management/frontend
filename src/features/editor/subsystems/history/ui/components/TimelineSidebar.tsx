'use client';

import React, { useState } from 'react';
import {
  Tag,
  MoreVertical,
  Download,
  RotateCcw,
  GitCompare,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { toErrorProp } from '@/features/editor/domain/utils/type-guards';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type { ProjectVersionListItem } from '@/features/editor/domain/types/history.types';
import { VersionLabels } from './VersionLabels';

const VERSION_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatVersionTime(dateStr?: string | null): string {
  if (!dateStr) return 'Just now';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Recently';
    return VERSION_TIME_FORMATTER.format(d);
  } catch (_err) {
    // Fallback when Intl formatting fails on invalid date input
    return 'Recently';
  }
}

function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatEditedFiles(changedFiles?: string[]): string | null {
  if (!changedFiles || changedFiles.length === 0) return null;
  const cleaned = changedFiles.map((p) => p.replace(/^\//, ''));
  if (cleaned.length === 1) return `Edited ${cleaned[0]}`;
  if (cleaned.length === 2) return `Edited ${cleaned[0]}, ${cleaned[1]}`;
  return `Edited ${cleaned[0]} +${cleaned.length - 1} more`;
}

export interface TimelineSidebarProps {
  versions: ProjectVersionListItem[];
  isLoadingVersions: boolean;
  error?: unknown;
  onRetry?: () => void;
  filter: 'all' | 'labelled';
  setFilter: (filter: 'all' | 'labelled') => void;
  selectedTargetVersion: number | null;
  customBaseVersion: number | null;
  onSelectVersion: (version: number, shiftKey?: boolean) => void;
  onCompareFromVersion?: (version: number) => void;
  onClearCustomCompare?: () => void;
  onAddLabel: (version: number, label: string) => Promise<unknown> | void;
  onDeleteLabel: (labelId: string) => void;
  onDownloadVersion?: (version: number) => void;
  onRestoreVersion?: (version: number) => void;
  canRestoreVersion?: boolean;
  restoreDisabledReason?: string;
  canManageLabels?: boolean;
  isAddingLabelLoading?: boolean;
}

export function TimelineSidebar({
  versions,
  isLoadingVersions,
  error,
  onRetry,
  filter,
  setFilter,
  selectedTargetVersion,
  customBaseVersion,
  onSelectVersion,
  onCompareFromVersion,
  onClearCustomCompare,
  onAddLabel,
  onDeleteLabel,
  onDownloadVersion,
  onRestoreVersion,
  canRestoreVersion = true,
  restoreDisabledReason,
  canManageLabels = true,
  isAddingLabelLoading = false,
}: TimelineSidebarProps) {
  const [labelingVersion, setLabelingVersion] = useState<number | null>(null);

  const filteredVersions = React.useMemo(() => {
    if (filter === 'labelled') {
      return versions.filter((v) => v.labels && v.labels.length > 0);
    }
    return versions;
  }, [versions, filter]);

  const customBaseItem = React.useMemo(
    () => (customBaseVersion != null ? versions.find((v) => v.version === customBaseVersion) : null),
    [versions, customBaseVersion],
  );
  const targetItem = React.useMemo(
    () => (selectedTargetVersion != null ? versions.find((v) => v.version === selectedTargetVersion) : null),
    [versions, selectedTargetVersion],
  );

  return (
    <aside className="w-full lg:w-80 xl:w-88 lg:border-l border-border h-full flex flex-col bg-surface shrink-0 overflow-hidden">
      {/* Top Filter: All history / Labels */}
      <div className="h-9 flex items-center px-3 border-b border-border shrink-0 bg-background">
        <div
          role="tablist"
          aria-label="History filter"
          className="flex items-center gap-1.5"
        >
          <Button
            variant="ghost"
            size="sm"
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={cn(
              'h-7 px-2.5 rounded-md text-xs whitespace-nowrap cursor-pointer',
              filter === 'all'
                ? 'bg-muted text-foreground font-semibold hover:bg-muted'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium',
            )}
          >
            All history
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            role="tab"
            aria-selected={filter === 'labelled'}
            onClick={() => setFilter('labelled')}
            className={cn(
              'h-7 px-2.5 rounded-md text-xs whitespace-nowrap cursor-pointer',
              filter === 'labelled'
                ? 'bg-muted text-foreground font-semibold hover:bg-muted'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium',
            )}
          >
            Labels
          </Button>
        </div>
      </div>

      {/* Custom Range Indicator (only shown when user Shift+clicks or picks "Compare from here") */}
      {customBaseVersion != null && customBaseItem && targetItem && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-primary/10 border-b border-primary/20 text-12 text-foreground shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <GitCompare className="size-3 text-primary shrink-0" />
            <span className="truncate">
              {formatVersionTime(customBaseItem.createdAt)} → {formatVersionTime(targetItem.createdAt)}
            </span>
          </div>
          {onClearCustomCompare && (
            <Button variant="ghost"
              type="button"
              onClick={onClearCustomCompare}
              aria-label="Clear custom comparison"
              title="Reset comparison"
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-5 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <X className="size-3" />
            </Button>
          )}
        </div>
      )}

      {/* Versions List */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-2 space-y-1.5 sidebar-scrollbar">
        {isLoadingVersions ? (
          <div className="space-y-1.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-md border border-border/70 bg-card space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-28 rounded-sm" />
                  <Skeleton className="size-4 rounded-sm shrink-0" />
                </div>
                <Skeleton className="h-3 w-36 rounded-sm" />
                <div className="flex items-center gap-1.5">
                  <Skeleton className="size-2.5 rounded-full shrink-0" />
                  <Skeleton className="h-3 w-20 rounded-sm" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState
            isCompact
            title="Failed to load history"
            description="Could not fetch version history."
            error={toErrorProp(error)}
            action={
              onRetry ? (
                <Button size="sm" variant="outline" onClick={onRetry} className="h-7 text-xs cursor-pointer">
                  Try again
                </Button>
              ) : undefined
            }
          />
        ) : filteredVersions.length === 0 ? (
          <EmptyState
            isCompact
            variant="document"
            title="No versions found"
            description={
              filter === 'labelled'
                ? 'No labelled versions yet.'
                : 'Versions appear automatically as you edit.'
            }
          />
        ) : (
          filteredVersions.map((v) => {
            const isCurrentState =
              filter === 'all' && v.version === versions[0]?.version;
            const isTarget = selectedTargetVersion === v.version;
            const isCustomBase = customBaseVersion === v.version;
            const isInCustomRange =
              customBaseVersion != null &&
              selectedTargetVersion != null &&
              v.version > customBaseVersion &&
              v.version < selectedTargetVersion;
            const isAddingLabel = labelingVersion === v.version;
            const author = v.author || v.createdBy || null;
            const authorLabel = author?.name || null;
            const editedSummary = formatEditedFiles(v.changedFiles);

            return (
              <div
                key={v.id || v.version}
                role="button"
                tabIndex={0}
                onClick={(e) => onSelectVersion(v.version, e.shiftKey)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectVersion(v.version, e.shiftKey);
                  }
                }}
                className={cn(
                  'group relative flex flex-col p-2.5 rounded-md border transition-colors cursor-pointer text-left',
                  isTarget
                    ? 'bg-primary/10 border-primary/40'
                    : isCustomBase
                      ? 'bg-primary/5 border-primary/30'
                      : isInCustomRange
                        ? 'bg-muted/50 border-primary/20'
                        : 'bg-card hover:bg-muted/40 border-border/70',
                )}
              >
                {/* Top Row: Timestamp & Actions Menu */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-medium text-foreground truncate">
                      {formatVersionTime(v.createdAt)}
                    </span>
                    {isCurrentState && (
                      <span className="shrink-0 rounded-sm bg-primary/15 px-1.5 py-0.5 text-11 font-medium text-primary">
                        Current state
                      </span>
                    )}
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost"
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        aria-label="Version actions"
                        className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-6 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                      >
                        <MoreVertical className="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      onClick={(e) => e.stopPropagation()}
                      className="w-52 text-xs"
                    >
                      {canManageLabels && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            setLabelingVersion(v.version);
                          }}
                          className="gap-2 cursor-pointer"
                        >
                          <Tag className="size-3.5 text-muted-foreground" />
                          <span>Label this version</span>
                        </DropdownMenuItem>
                      )}
                      {onCompareFromVersion &&
                        versions.length > 1 &&
                        (!isTarget || v.version !== versions[0]?.version) && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onCompareFromVersion(v.version);
                            }}
                            className="gap-2 cursor-pointer"
                          >
                            <GitCompare className="size-3.5 text-muted-foreground" />
                            <span>
                              {isTarget ? 'Compare with current' : 'Compare with selected'}
                            </span>
                          </DropdownMenuItem>
                        )}
                      {onDownloadVersion && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onDownloadVersion(v.version);
                          }}
                          className="gap-2 cursor-pointer"
                        >
                          <Download className="size-3.5 text-muted-foreground" />
                          <span>Download this version (.zip)</span>
                        </DropdownMenuItem>
                      )}
                      {onRestoreVersion && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            disabled={!canRestoreVersion || isCurrentState}
                            title={
                              isCurrentState
                                ? 'This is already the current page state.'
                                : !canRestoreVersion
                                  ? restoreDisabledReason
                                  : undefined
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!canRestoreVersion || isCurrentState) return;
                              onRestoreVersion(v.version);
                            }}
                            className="gap-2 cursor-pointer"
                          >
                            <RotateCcw className="size-3.5 text-muted-foreground" />
                            <span>Restore page to this version</span>
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Edited Files Summary */}
                {editedSummary && (
                  <p className="mt-0.5 text-12 text-muted-foreground truncate">
                    {editedSummary}
                  </p>
                )}

                {/* Author */}
                {authorLabel && (
                  <div className="flex items-center gap-1.5 mt-1 text-12 text-muted-foreground">
                    {author?.avatar ? (
                      <img
                        src={author.avatar}
                        alt={authorLabel}
                        className="size-4 rounded-full object-cover shrink-0 border border-border/60"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="size-4 rounded-full bg-primary/15 text-primary text-[9px] font-semibold flex items-center justify-center shrink-0"
                      >
                        {getAuthorInitials(authorLabel)}
                      </span>
                    )}
                    <span className="truncate">{authorLabel}</span>
                  </div>
                )}

                {/* Labels & Inline Add Form */}
                <VersionLabels
                  version={v.version}
                  labels={v.labels}
                  isAdding={isAddingLabel}
                  isSubmitting={isAddingLabelLoading}
                  canManageLabels={canManageLabels}
                  onAdd={onAddLabel}
                  onDelete={onDeleteLabel}
                  onCancelAdd={() => setLabelingVersion(null)}
                />
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
