'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Loader2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { MessagePart } from '../../types/message';
import { getAgentActivityLabel } from '../registry/agents';
import {
  getToolDisplayLabel,
  getToolMeta,
  type ToolPartData,
} from '../registry/tools';
import {
  buildCollapsedTracePreview,
  extractToolRowSummary,
  groupConsecutiveTools,
  type GroupedToolTraceEntry,
} from './tool-summary';

export type TracePartData =
  | ToolPartData
  | Extract<MessagePart, { type: 'agent-handoff' }>;

function ToolInspectorPanel({
  parts,
}: {
  parts: readonly ToolPartData[];
}) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = (part: ToolPartData, index: number) => {
    const payload = {
      tool: part.toolName,
      status: part.status,
      input: part.input,
      output: part.output,
      error: part.error,
    };
    void navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopiedIdx(index);
    setTimeout(() => {
      setCopiedIdx((cur) => (cur === index ? null : cur));
    }, 1500);
  };

  return (
    <div className="mt-1.5 ml-5 rounded-md border border-border bg-card p-2.5 text-11 font-mono space-y-3 max-h-64 overflow-y-auto">
      {parts.map((part, idx) => {
        const meta = getToolMeta(part.toolName);
        const inspectorLabel =
          part.status === 'calling' ? meta.label : meta.doneLabel;
        return (
        <div
          key={part.toolCallId || idx}
          className={cn(
            'space-y-2',
            idx > 0 && 'pt-2.5 border-t border-border/60',
          )}
        >
          <div className="flex items-center justify-between pb-1 border-b border-border/50 text-muted-foreground font-sans text-11">
            <span className="font-medium text-foreground/85">
              {inspectorLabel}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(part, idx)}
              aria-label={copiedIdx === idx ? 'Copied' : 'Copy JSON'}
              title={copiedIdx === idx ? 'Copied' : 'Copy JSON'}
              className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded p-0.5"
            >
              {copiedIdx === idx ? (
                <Check className="size-3 text-success" aria-hidden="true" />
              ) : (
                <Copy className="size-3" aria-hidden="true" />
              )}
            </button>
          </div>

          {part.advisory && (
            <div className="font-sans text-11 text-muted-foreground bg-background border border-border rounded px-2 py-1.5 leading-snug">
              {part.advisory}
            </div>
          )}

          {part.spilled && (
            <div className="font-sans text-11 text-muted-foreground bg-background border border-border rounded px-2 py-1.5 tabular-nums">
              Output truncated for context (
              {part.spilled.omittedChars.toLocaleString()} of{' '}
              {part.spilled.totalChars.toLocaleString()} characters omitted).
            </div>
          )}

          {part.input && (
            <div className="space-y-1">
              <p className="text-11 text-muted-foreground font-sans font-medium">
                Input:
              </p>
              <pre className="text-foreground/90 whitespace-pre-wrap break-all bg-background p-2 rounded border border-border/70 text-11">
                {JSON.stringify(part.input, null, 2)}
              </pre>
            </div>
          )}

          {part.output && (
            <div className="space-y-1">
              <p className="text-11 text-muted-foreground font-sans font-medium">
                Output:
              </p>
              <pre className="text-foreground/90 whitespace-pre-wrap break-all bg-background p-2 rounded border border-border/70 text-11">
                {JSON.stringify(part.output, null, 2)}
              </pre>
            </div>
          )}
        </div>
        );
      })}
    </div>
  );
}

const INTERNAL_ID_KEYS = new Set([
  'project_id',
  'projectId',
  'space_id',
  'spaceId',
  'thread_id',
  'threadId',
  'chat_id',
  'chatId',
  'user_id',
  'userId',
]);

function hasMeaningfulInput(input: unknown): boolean {
  if (!input || typeof input !== 'object') return Boolean(input);
  if (Array.isArray(input)) return input.length > 0;
  return Object.entries(input as Record<string, unknown>).some(
    ([key, val]) =>
      !INTERNAL_ID_KEYS.has(key) &&
      val !== undefined &&
      val !== null &&
      val !== '',
  );
}

function hasInspectablePayload(part: ToolPartData): boolean {
  return Boolean(
    hasMeaningfulInput(part.input) ||
      part.output ||
      part.spilled ||
      part.advisory,
  );
}

export interface ToolPartProps {
  part: ToolPartData;
  /** Omit repeated verb/icon prefix when rendered inside a homogeneous batch sublist */
  compactSubItem?: boolean;
}

export function ToolPart({ part, compactSubItem = false }: ToolPartProps) {
  const [open, setOpen] = useState(false);

  const meta = getToolMeta(part.toolName);
  const Icon = meta.icon;
  const displayLabel = getToolDisplayLabel(part.toolName, part.status);
  const summary = useMemo(() => extractToolRowSummary(part), [part]);

  const hasInspectorData = hasInspectablePayload(part);

  const visibleLabels = summary.labels.slice(0, 3);
  const extraLabelCount = summary.labels.length - visibleLabels.length;

  return (
    <div className="group/tool py-0.5">
      <div className="flex items-center gap-1.5 min-h-6 max-w-full">
        {compactSubItem ? (
          <span
            aria-hidden="true"
            className="size-1 rounded-full bg-muted-foreground/50 shrink-0 mx-1"
          />
        ) : part.status === 'calling' ? (
          <Loader2
            className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0"
            aria-label="Executing"
          />
        ) : part.status === 'error' ? (
          <AlertCircle
            className="size-3.5 text-destructive shrink-0"
            aria-label="Failed"
          />
        ) : (
          <Icon
            className="size-3.5 text-muted-foreground shrink-0"
            aria-label="Completed"
          />
        )}

        <div className="flex items-center gap-1.5 min-w-0 flex-wrap text-12 leading-snug">
          {!compactSubItem && (
            <span className="font-medium text-foreground/90 shrink-0">
              {displayLabel}
            </span>
          )}

          {summary.identifier && (
            <span className="font-mono text-11 text-muted-foreground bg-background border border-border rounded-[3px] px-1 py-px leading-tight tabular-nums shrink-0">
              {summary.identifier}
            </span>
          )}

          {summary.subject && (
            <span
              className={cn(
                'truncate max-w-[46ch]',
                compactSubItem
                  ? 'text-foreground/90'
                  : 'text-muted-foreground',
              )}
              title={summary.subject}
            >
              {!compactSubItem && !summary.identifier
                ? `· ${summary.subject}`
                : summary.subject}
            </span>
          )}

          {visibleLabels.length > 0 && (
            <span className="inline-flex items-center gap-1 shrink-0">
              {visibleLabels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center h-[18px] px-1.5 rounded-sm bg-muted/70 border border-border text-11 text-foreground/80 leading-none"
                >
                  {lbl}
                </span>
              ))}
              {extraLabelCount > 0 && (
                <span className="text-11 text-muted-foreground tabular-nums">
                  +{extraLabelCount}
                </span>
              )}
            </span>
          )}

          {summary.traits.length > 0 && (
            <span className="text-11 text-muted-foreground shrink-0">
              · {summary.traits.join(' · ')}
            </span>
          )}

          {hasInspectorData && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className={cn(
                'text-11 px-1.5 py-0.5 rounded-sm transition-opacity cursor-pointer shrink-0 font-medium outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring',
                open
                  ? 'opacity-100 bg-muted text-foreground'
                  : 'opacity-0 group-hover/tool:opacity-100 [@media(hover:none)]:opacity-100 text-muted-foreground hover:text-foreground hover:bg-muted/70',
              )}
              title={open ? 'Hide details' : 'Inspect tool input and output'}
            >
              {open ? 'Hide' : 'Details'}
            </button>
          )}
        </div>
      </div>

      {part.error && (
        <div className="mt-1 ml-5 text-12 text-destructive bg-card border border-destructive/25 rounded-md px-2.5 py-1.5 break-words">
          {part.error}
        </div>
      )}

      {open && hasInspectorData && <ToolInspectorPanel parts={[part]} />}
    </div>
  );
}

function GroupedInlineListRow({
  entry,
}: {
  entry: Extract<GroupedToolTraceEntry, { kind: 'inline-list' }>;
}) {
  const [open, setOpen] = useState(false);
  const meta = getToolMeta(entry.toolName);
  const Icon = meta.icon;
  const hasInspectorData = entry.parts.some(hasInspectablePayload);

  return (
    <div className="group/tool py-0.5">
      <div className="flex items-center gap-1.5 min-h-6 max-w-full text-12 leading-snug">
        <Icon
          className="size-3.5 text-muted-foreground shrink-0"
          aria-label="Completed"
        />
        <span className="font-medium text-foreground/90 shrink-0">
          {entry.headerLabel}
        </span>
        <span
          className="text-muted-foreground truncate max-w-[52ch]"
          title={entry.subjects.join(', ')}
        >
          · {entry.subjects.join(', ')}
        </span>

        {hasInspectorData && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className={cn(
              'text-11 px-1.5 py-0.5 rounded-sm transition-opacity cursor-pointer shrink-0 font-medium outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring',
              open
                ? 'opacity-100 bg-muted text-foreground'
                : 'opacity-0 group-hover/tool:opacity-100 [@media(hover:none)]:opacity-100 text-muted-foreground hover:text-foreground hover:bg-muted/70',
            )}
            title={open ? 'Hide details' : 'Inspect batched tool calls'}
          >
            {open ? 'Hide' : 'Details'}
          </button>
        )}
      </div>

      {open && hasInspectorData && <ToolInspectorPanel parts={entry.parts} />}
    </div>
  );
}

function GroupedSublistSection({
  entry,
}: {
  entry: Extract<GroupedToolTraceEntry, { kind: 'sublist' }>;
}) {
  const meta = getToolMeta(entry.toolName);
  const Icon = meta.icon;

  return (
    <div className="py-0.5">
      <div className="flex items-center gap-1.5 min-h-6 text-12 leading-snug">
        <Icon
          className="size-3.5 text-muted-foreground shrink-0"
          aria-label="Completed"
        />
        <span className="font-medium text-foreground/90">
          {entry.headerLabel}
        </span>
      </div>
      <div className="ml-4 mt-0.5 space-y-0.5">
        {entry.parts.map((part, idx) => (
          <ToolPart
            key={part.toolCallId || idx}
            part={part}
            compactSubItem
          />
        ))}
      </div>
    </div>
  );
}

export function ToolTraceGroup({
  items,
  isStreaming = false,
}: {
  items: TracePartData[];
  isStreaming?: boolean;
}) {
  const toolItems = useMemo(
    () => items.filter((item): item is ToolPartData => item.type === 'tool'),
    [items],
  );
  const groupedEntries = useMemo(
    () => groupConsecutiveTools(toolItems),
    [toolItems],
  );
  const collapsedPreview = useMemo(
    () => buildCollapsedTracePreview(groupedEntries),
    [groupedEntries],
  );

  const runningTool = toolItems.find((t) => t.status === 'calling');
  const hasErrors = toolItems.some((item) => item.status === 'error');
  const defaultExpanded = isStreaming || hasErrors;

  const [toggleState, setToggleState] = useState<{
    forDefault: boolean;
    collapsed: boolean;
  }>({ forDefault: defaultExpanded, collapsed: !defaultExpanded });

  if (items.length === 0) return null;

  const runningHandoff = items.find(
    (item) => item.type === 'agent-handoff' && item.status === 'calling',
  );

  if (toolItems.length === 0) {
    if (
      !isStreaming ||
      !runningHandoff ||
      runningHandoff.type !== 'agent-handoff'
    ) {
      return null;
    }
    return (
      <div className="my-1 inline-flex items-center gap-1.5 text-12 text-muted-foreground">
        <Loader2 className="size-3 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0" />
        <span>{getAgentActivityLabel(runningHandoff.to)}</span>
      </div>
    );
  }

  // Single standalone tool call renders directly without accordion wrapper
  if (toolItems.length === 1) {
    return (
      <div className="my-1">
        <ToolPart part={toolItems[0]} />
      </div>
    );
  }

  const collapsed =
    toggleState.forDefault === defaultExpanded
      ? toggleState.collapsed
      : !defaultExpanded;

  const runningSummary = runningTool
    ? extractToolRowSummary(runningTool)
    : null;

  return (
    <div className="my-1.5">
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() =>
          setToggleState({
            forDefault: defaultExpanded,
            collapsed: !collapsed,
          })
        }
        className="inline-flex items-center gap-1.5 max-w-full text-12 text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary rounded py-0.5"
      >
        {runningTool ? (
          <Loader2 className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0" />
        ) : hasErrors ? (
          <AlertCircle className="size-3.5 text-destructive shrink-0" />
        ) : (
          <CheckCircle2 className="size-3.5 text-success shrink-0" />
        )}

        <span className="font-medium text-foreground/90 shrink-0 tabular-nums">
          {runningTool ? (
            <>
              {getToolMeta(runningTool.toolName).label}
              {runningSummary?.subject ? ` · ${runningSummary.subject}` : '…'}
            </>
          ) : hasErrors ? (
            `${toolItems.length} steps · failed`
          ) : (
            `${toolItems.length} steps completed`
          )}
        </span>

        {collapsed && !runningTool && !hasErrors && collapsedPreview && (
          <span className="text-muted-foreground truncate max-w-[44ch]">
            · {collapsedPreview}
          </span>
        )}

        <ChevronRight
          className={cn(
            'size-3.5 text-muted-foreground/70 transition-transform motion-reduce:transition-none shrink-0',
            !collapsed && 'rotate-90',
          )}
          aria-hidden="true"
        />
      </button>

      {!collapsed && (
        <div className="ml-2 mt-1 pl-3 border-l border-border space-y-1">
          {groupedEntries.map((entry, idx) => {
            if (entry.kind === 'inline-list') {
              return (
                <GroupedInlineListRow
                  key={`batch-inline-${entry.toolName}-${idx}`}
                  entry={entry}
                />
              );
            }
            if (entry.kind === 'sublist') {
              return (
                <GroupedSublistSection
                  key={`batch-sub-${entry.toolName}-${idx}`}
                  entry={entry}
                />
              );
            }
            return (
              <ToolPart
                key={entry.part.toolCallId || idx}
                part={entry.part}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
