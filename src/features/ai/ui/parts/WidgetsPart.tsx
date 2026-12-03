'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock3,
  ExternalLink,
  FileText,
  GitCompare,
  ListTodo,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type {
  EditorPatchesWidget,
  EditorPatchItem,
  ResponseWidget,
} from '../../types/message';
import { RevertControl } from './RevertControl';

function normalizePriority(priority?: string) {
  const value = (priority || 'none').toLowerCase();
  if (value === 'urgent') {
    return { label: 'Urgent', dotClass: 'bg-destructive' };
  }
  if (value === 'high') {
    return { label: 'High', dotClass: 'bg-warning' };
  }
  if (value === 'medium') {
    return { label: 'Medium', dotClass: 'bg-primary' };
  }
  if (value === 'low') {
    return { label: 'Low', dotClass: 'bg-success' };
  }
  return { label: 'None', dotClass: 'bg-muted-foreground' };
}

function StatBadge({
  icon: Icon,
  label,
  tone = 'default',
}: {
  icon: LucideIcon;
  label: string;
  tone?: 'default' | 'good' | 'warn';
}) {
  const toneIndicator = {
    default: {
      iconClass: 'text-muted-foreground',
    },
    good: { iconClass: 'text-success' },
    warn: { iconClass: 'text-warning' },
  }[tone];

  return (
    <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-sm border border-border bg-card text-11 font-medium text-foreground shrink-0">
      <Icon
        className={cn('size-3 shrink-0', toneIndicator.iconClass)}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

function MetricSummaryCard({
  widget,
}: {
  widget: Extract<ResponseWidget, { type: 'metric_summary' }>;
}) {
  return (
    <div className="rounded-md border border-border bg-card p-4">
      <h4 className="text-xs font-semibold text-muted-foreground">
        {widget.title}
      </h4>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {widget.metrics.map((metric, i) => (
          <div key={i} className="border-t border-border/50 pt-2.5">
            <p className="text-xs text-muted-foreground">{metric.label}</p>
            <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-foreground">
              {metric.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkItemOverviewCard({
  widget,
}: {
  widget: Extract<ResponseWidget, { type: 'work_item_overview' }>;
}) {
  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-foreground">
            {widget.title}
          </h4>
          {widget.subtitle && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {widget.subtitle}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-11">
          <StatBadge icon={ListTodo} label={`${widget.total} Total`} />
          <StatBadge
            icon={CheckCircle2}
            label={`${widget.done} Done`}
            tone="good"
          />
          {widget.overdue > 0 && (
            <StatBadge
              icon={AlertTriangle}
              label={`${widget.overdue} Overdue`}
              tone="warn"
            />
          )}
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {widget.groups.map((group, groupIdx) => (
          <div key={groupIdx} className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
            <div className="divide-y divide-border-subtle">
              {group.workItems.map((item, itemIdx) => {
                const priority = normalizePriority(item.priority);
                return (
                  <div
                    key={item.id || itemIdx}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {item.completed ? (
                        <CheckCircle2
                          className="size-3.5 text-success shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <CircleDot
                          className="size-3.5 text-muted-foreground/60 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`truncate ${
                          item.completed
                            ? 'line-through text-muted-foreground'
                            : 'text-foreground'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.project?.name && (
                        <span className="hidden sm:inline text-11 px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground">
                          {item.project.name}
                        </span>
                      )}
                      {item.assignee && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <UserRound className="size-3 shrink-0" aria-hidden="true" />
                          <span>{item.assignee}</span>
                        </span>
                      )}
                      {item.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs ${
                            item.isOverdue
                              ? 'text-destructive font-medium'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <Clock3 className="size-3 shrink-0" aria-hidden="true" />
                          <span>
                            {new Date(item.dueDate).toLocaleDateString(
                              undefined,
                              {
                                month: 'short',
                                day: 'numeric',
                              },
                            )}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-sm border border-border bg-card text-11 font-medium text-foreground shrink-0">
                        <span
                          className={cn(
                            'size-1.5 rounded-full shrink-0',
                            priority.dotClass,
                          )}
                          aria-hidden="true"
                        />
                        <span>{priority.label}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const NO_PATCHES: EditorPatchItem[] = [];

const PATCH_WARNING_COPY: Readonly<Record<string, string>> = {
  live_coauthor_conflict:
    'A collaborator is actively editing near these lines. Review carefully before applying.',
  anchor_not_found:
    'The target text may have changed since this edit was drafted. Review before applying.',
  stale_file:
    'This file was modified after the edit was generated. Review before applying.',
  missing_citation:
    'A referenced citation key was not found in the project bibliography.',
};

function formatPatchWarning(warning: string): string {
  const trimmed = warning.trim();
  if (!trimmed) return '';
  const direct = PATCH_WARNING_COPY[trimmed.toLowerCase()];
  if (direct) return direct;
  const codePrefix = trimmed.split(/[:\s]/)[0]?.toLowerCase() ?? '';
  if (PATCH_WARNING_COPY[codePrefix]) {
    return PATCH_WARNING_COPY[codePrefix];
  }
  if (/^[a-z][a-z0-9_]+$/.test(trimmed)) {
    return 'Review this edit carefully before applying.';
  }
  return trimmed;
}

function EditorPatchesCard({
  widget,
  onReviewEditorPatch,
}: {
  widget: EditorPatchesWidget;
  onReviewEditorPatch?: (patch: EditorPatchItem) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const patches = widget.patches ?? NO_PATCHES;

  const isMultiple = patches.length > 1;
  const cleanTitle = (
    widget.title || (isMultiple ? 'Proposed LaTeX Edits' : 'Proposed LaTeX Edit')
  ).replace(/\s*\(\d+\)\s*$/, '');

  const validProvenance = (widget.provenance || []).filter((item) => {
    const safeUrl = item.url?.trim() || '';
    return safeUrl.startsWith('https://') || safeUrl.startsWith('http://');
  });

  const stats = React.useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const p of patches) {
      const addedLines = p.replaceText ? p.replaceText.split('\n').length : 0;
      const removedLines = p.searchText ? p.searchText.split('\n').length : 0;
      added += addedLines;
      removed += removedLines;
    }
    return {
      added: added || patches.length,
      removed,
    };
  }, [patches]);

  const uniqueFiles = React.useMemo(() => {
    const map = new Map<
      string,
      { filePath: string; count: number; firstPatch: EditorPatchItem }
    >();
    for (const p of patches) {
      const existing = map.get(p.filePath);
      if (!existing) {
        map.set(p.filePath, {
          filePath: p.filePath,
          count: 1,
          firstPatch: p,
        });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(map.values());
  }, [patches]);

  if (patches.length === 0) return null;

  const hasLiveCoauthorConflict = patches.some((p) =>
    p.warnings?.some((w) => w.includes('live_coauthor_conflict')),
  );

  const summaryLabel =
    uniqueFiles.length === 1
      ? uniqueFiles[0].filePath
      : `${uniqueFiles.length} files changed`;

  return (
    <div className="rounded-lg border border-border/80 bg-background overflow-hidden text-xs my-2">
      {/* Golden Standard Summary Row */}
      <div className="flex items-center justify-between gap-3 px-3 py-2 select-none">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 flex-1 hover:opacity-85 transition-opacity cursor-pointer text-left"
          aria-expanded={expanded}
          title={expanded ? 'Collapse files' : 'Expand files'}
        >
          <span className="sr-only">{cleanTitle}</span>
          <span className="text-12 font-medium text-foreground truncate">
            {summaryLabel}
          </span>

          <div className="flex items-center gap-1 font-mono text-11 tabular-nums shrink-0">
            <span className="text-success font-medium">+{stats.added}</span>
            <span className="text-destructive font-medium">-{stats.removed}</span>
          </div>

          <ChevronRight
            className={cn(
              'size-3.5 text-muted-foreground/70 transition-transform shrink-0',
              expanded && 'rotate-90',
            )}
            aria-hidden="true"
          />

          {widget.streaming && (
            <span className="ml-1 inline-flex items-center rounded-sm bg-ai/10 px-1.5 py-px text-10 font-medium text-ai shrink-0">
              Live preview
            </span>
          )}

          {hasLiveCoauthorConflict && (
            <span
              className="ml-1 inline-flex items-center gap-1 rounded-sm bg-warning/10 px-1.5 py-px text-10 font-medium text-warning shrink-0"
              title="A collaborator is actively editing near the patched lines. Expand to inspect before applying."
            >
              <AlertTriangle className="size-2.5 shrink-0" aria-hidden="true" />
              <span>Co-author editing</span>
            </span>
          )}
        </button>

        {onReviewEditorPatch && (
          <button
            type="button"
            onClick={() => onReviewEditorPatch(uniqueFiles[0]?.firstPatch || patches[0])}
            className="inline-flex items-center gap-1.5 rounded border border-border/80 bg-background px-2.5 py-1 text-11 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            title="Review changes in Code Editor"
          >
            <FileText className="size-3 text-muted-foreground" aria-hidden="true" />
            <span>Review</span>
          </button>
        )}
      </div>

      {validProvenance.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-muted/20 px-3 py-1 text-10 text-muted-foreground">
          <span className="font-medium">Source:</span>
          {validProvenance.map((item, idx) => (
            <a
              key={`${item.repo}-${item.commitSha}-${idx}`}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${item.repo}/${item.path} @ ${item.commitSha}`}
              className="inline-flex items-center gap-1 font-mono hover:text-foreground transition-colors"
            >
              <span>{`${item.repo}@${item.commitSha.slice(0, 7)}`}</span>
              <ExternalLink className="size-2.5 shrink-0" aria-hidden="true" />
            </a>
          ))}
        </div>
      )}

      {/* Disclosed File Rows */}
      {expanded && (
        <div className="border-t border-border/60 divide-y divide-border/60 bg-muted/10">
          {patches.map((patch, idx) => {
            const lineRef =
              typeof patch.fromLine === 'number'
                ? typeof patch.toLine === 'number' && patch.toLine > patch.fromLine
                  ? `L${patch.fromLine}-${patch.toLine}`
                  : `L${patch.fromLine}`
                : null;

            return (
              <div key={patch.id || idx} className="p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <FileText className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                    <span
                      className="font-mono text-11 font-medium text-foreground/90 shrink-0"
                      title={patch.filePath}
                    >
                      {patch.filePath}
                    </span>
                    {lineRef && (
                      <span className="font-mono text-10 text-muted-foreground shrink-0 tabular-nums">
                        {lineRef}
                      </span>
                    )}
                    <span className="text-muted-foreground/30 shrink-0">·</span>
                    <span className="text-11 text-muted-foreground truncate" title={patch.title}>
                      {patch.title}
                    </span>
                  </div>

                  {onReviewEditorPatch && (
                    <button
                      type="button"
                      onClick={() => onReviewEditorPatch(patch)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                      title="Review diff in Code Editor"
                    >
                      <GitCompare className="size-3 text-muted-foreground" aria-hidden="true" />
                      <span>Review Diff</span>
                    </button>
                  )}
                </div>

                {patch.warnings && patch.warnings.length > 0 && (
                  <div className="flex items-start gap-1 text-11 text-warning bg-warning/5 rounded px-2 py-0.5">
                    <AlertTriangle className="size-3 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      {patch.warnings
                        .map(formatPatchWarning)
                        .filter(Boolean)
                        .join(' ')}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface WidgetsPartProps {
  widgets?: ResponseWidget[];
  onReviewEditorPatch?: (patch: EditorPatchItem) => void;
}

export function WidgetsPart({
  widgets,
  onReviewEditorPatch,
}: WidgetsPartProps) {
  if (!widgets || widgets.length === 0) return null;

  return (
    <div className="my-2.5 space-y-2.5">
      {widgets.map((widget, index) => {
        switch (widget.type) {
          case 'work_item_overview':
            return <WorkItemOverviewCard key={index} widget={widget} />;
          case 'editor_patches':
            return (
              <EditorPatchesCard
                key={index}
                widget={widget}
                onReviewEditorPatch={onReviewEditorPatch}
              />
            );
          case 'revertible_turn':
            return <RevertControl key={index} widget={widget} />;
          case 'metric_summary':
            return <MetricSummaryCard key={index} widget={widget} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
