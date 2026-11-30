'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Code2,
  Copy,
  Loader2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { MessagePart } from '../../types/message';
import { getToolMeta, type ToolPartData } from '../registry/tools';

export type TracePartData =
  | ToolPartData
  | Extract<MessagePart, { type: 'agent-handoff' }>;

const CONTEXT_KEYS = [
  'title',
  'file_path',
  'path',
  'query',
  'identifier',
  'name',
  'action',
  'target_bib_file',
] as const;

function formatToolContext(input?: Record<string, unknown>): string | null {
  if (!input) return null;
  for (const key of CONTEXT_KEYS) {
    const val = input[key];
    if (typeof val === 'string' && val.trim()) {
      const clean = val.trim();
      return clean.length <= 80 ? clean : `${clean.slice(0, 79)}…`;
    }
  }
  return null;
}

export function ToolPart({ part }: { part: ToolPartData }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const meta = getToolMeta(part.toolName);
  const Icon = meta.icon;
  const contextLabel = formatToolContext(part.input);
  const hasInspectorData = Boolean(
    part.input || part.output || part.spilled || part.advisory,
  );

  const handleCopy = () => {
    const payload = {
      tool: part.toolName,
      status: part.status,
      input: part.input,
      output: part.output,
      error: part.error,
    };
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="py-0.5">
      <div className="flex items-center justify-between gap-2 min-h-6">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {part.status === 'calling' ? (
            <Loader2
              className="size-3.5 text-ai animate-spin shrink-0"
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

          <span className="text-xs font-medium text-foreground/90 shrink-0">
            {meta.label}
          </span>

          {contextLabel && (
            <span
              className="text-xs text-muted-foreground truncate min-w-0 flex-1"
              title={contextLabel}
            >
              · {contextLabel}
            </span>
          )}
        </div>

        {hasInspectorData && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={cn(
              'text-11 px-1.5 py-0.5 rounded transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0 font-medium',
              open
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground/70 hover:text-foreground hover:bg-muted/50',
            )}
            title={open ? 'Hide details' : 'Inspect tool input and output'}
          >
            <Code2 className="size-3" />
            <span>{open ? 'Hide' : 'Details'}</span>
          </button>
        )}
      </div>

      {part.error && (
        <div className="mt-1 ml-5 text-xs text-destructive/90 bg-destructive/10 border border-destructive/20 rounded px-2.5 py-1.5 break-words">
          {part.error}
        </div>
      )}

      {open && hasInspectorData && (
        <div className="mt-1.5 ml-5 rounded-md border border-border/60 bg-muted/20 p-2.5 text-11 font-mono space-y-2 max-h-60 overflow-y-auto">
          <div className="flex items-center justify-between pb-1 border-b border-border/40 text-muted-foreground font-sans text-11">
            <span className="font-medium text-foreground/80">
              Call: {part.toolName}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-success" />
                  <span className="text-success">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>
          </div>
          {part.advisory && (
            <div className="font-sans text-11 text-muted-foreground bg-card/80 border border-border/50 rounded px-2 py-1.5 leading-snug">
              {part.advisory}
            </div>
          )}
          {part.spilled && (
            <div className="font-sans text-11 text-muted-foreground bg-card/80 border border-border/50 rounded px-2 py-1.5 tabular-nums">
              Output truncated for context ({part.spilled.omittedChars.toLocaleString()} of{' '}
              {part.spilled.totalChars.toLocaleString()} characters omitted).
            </div>
          )}
          {part.input && (
            <div className="space-y-1">
              <p className="text-11 text-muted-foreground font-sans font-medium">
                Input:
              </p>
              <pre className="text-foreground/90 whitespace-pre-wrap break-all bg-card/60 p-2 rounded border border-border/40 text-11">
                {JSON.stringify(part.input, null, 2)}
              </pre>
            </div>
          )}
          {part.output && (
            <div className="space-y-1">
              <p className="text-11 text-muted-foreground font-sans font-medium">
                Output:
              </p>
              <pre className="text-foreground/90 whitespace-pre-wrap break-all bg-card/60 p-2 rounded border border-border/40 text-11">
                {JSON.stringify(part.output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function getActivityLabel(target: string): string {
  const first = target.split(',')[0]?.trim().toLowerCase() ?? '';
  if (first === 'library_agent' || first === 'library') {
    return 'Searching library…';
  }
  if (first === 'rag_agent' || first === 'rag') {
    return 'Reading documents…';
  }
  if (first === 'web_search_agent' || first === 'web_search') {
    return 'Searching web…';
  }
  if (first === 'project_agent' || first === 'project') {
    return 'Checking project workspace…';
  }
  if (first === 'editor_agent' || first === 'editor') {
    return 'Analyzing manuscript…';
  }
  return 'Working…';
}

export function ToolTraceGroup({
  items,
  isStreaming = false,
}: {
  items: TracePartData[];
  isStreaming?: boolean;
}) {
  const toolItems = items.filter(
    (item): item is ToolPartData => item.type === 'tool',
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
      <div className="my-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3 text-ai animate-spin shrink-0" />
        <span>{getActivityLabel(runningHandoff.to)}</span>
      </div>
    );
  }

  // When there is exactly 1 tool item, render directly to avoid redundant nesting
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

  const runningContext = runningTool
    ? formatToolContext(runningTool.input)
    : null;

  return (
    <div className="my-1.5">
      <button
        type="button"
        onClick={() =>
          setToggleState({
            forDefault: defaultExpanded,
            collapsed: !collapsed,
          })
        }
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary rounded py-0.5"
      >
        {runningTool ? (
          <Loader2 className="size-3.5 text-ai animate-spin shrink-0" />
        ) : hasErrors ? (
          <AlertCircle className="size-3.5 text-destructive shrink-0" />
        ) : (
          <CheckCircle2 className="size-3.5 text-success/80 shrink-0" />
        )}

        <span className="font-medium text-foreground/90 truncate">
          {runningTool ? (
            <>
              {getToolMeta(runningTool.toolName).label}
              {runningContext ? ` · ${runningContext}` : '…'}
            </>
          ) : hasErrors ? (
            `${toolItems.length} steps · failed`
          ) : (
            `${toolItems.length} steps completed`
          )}
        </span>

        <ChevronRight
          className={cn(
            'size-3 text-muted-foreground/60 transition-transform shrink-0',
            !collapsed && 'rotate-90',
          )}
        />
      </button>

      {!collapsed && (
        <div className="ml-2 mt-1 pl-2.5 border-l border-border/60 space-y-1">
          {toolItems.map((item, idx) => (
            <ToolPart key={item.toolCallId || idx} part={item} />
          ))}
        </div>
      )}
    </div>
  );
}
