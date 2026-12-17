'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useContext, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { formatAiError } from '../../engine/notify';
import {
  fluxTransport,
  invalidateWorkspaceAfterRevert,
} from '../../engine/queries';
import type {
  RevertibleTurnItem,
  RevertibleTurnWidget,
} from '../../types/message';
import { getToolMeta } from '../registry/tools';

function getItemKey(item: RevertibleTurnItem): string {
  return item.mutation_id || item.entity_id;
}

function resolveItemTitle(item: RevertibleTurnItem): string {
  const raw = (item.label || item.summary || '').trim();
  if (raw) return raw;
  if (item.entity_type) {
    const cleanType = item.entity_type.replace(/_/g, ' ');
    return `${cleanType.charAt(0).toUpperCase()}${cleanType.slice(1)} (${item.entity_id.slice(0, 8)})`;
  }
  return item.entity_id.slice(0, 12) || 'Workspace change';
}

function resolveActionBadge(item: RevertibleTurnItem): string {
  if (item.tool && item.tool.trim()) {
    return getToolMeta(item.tool).doneLabel;
  }
  const entityType = (item.entity_type || '').trim().toLowerCase();
  if (entityType === 'work_item') return 'Work item';
  if (entityType === 'label') return 'Label';
  if (entityType === 'comment') return 'Comment';
  if (entityType === 'library_item') return 'Paper';
  if (entityType === 'collection' || entityType === 'collection_items') {
    return 'Collection';
  }
  if (entityType === 'note') return 'Note';
  if (entityType === 'page' || entityType === 'file') return 'Document';
  return 'Modified';
}

export function RevertControl({ widget }: { widget: RevertibleTurnWidget }) {
  const queryClient = useContext(QueryClientContext);

  const [pending, setPending] = useState<RevertibleTurnItem[]>(
    () => widget.data.items ?? [],
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set((widget.data.items ?? []).map(getItemKey)),
  );
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<
    'idle' | 'reverting' | 'reverted' | 'error'
  >('idle');
  const [revertedTotal, setRevertedTotal] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const remainingCount =
    pending.length || (status === 'reverted' ? 0 : widget.data.count);
  const selectedItems = pending.filter((item) => selected.has(getItemKey(item)));
  const selectedTargetIds = selectedItems.map(getItemKey);

  const toggleItem = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const runRevert = async (targetIds?: string[]) => {
    if (status === 'reverting' || status === 'reverted') return;
    setStatus('reverting');
    setErrorMsg('');

    const isSelective =
      Boolean(targetIds?.length) &&
      ((targetIds?.length ?? 0) < pending.length || revertedTotal > 0);

    try {
      const res = await fluxTransport.revertTurn(
        widget.data.traceId,
        widget.data.spaceId,
        isSelective ? targetIds : undefined,
      );

      const doneIds = new Set<string>();
      for (const r of res.results) {
        if (r.status === 'reverted' || r.status === 'already_gone') {
          if (r.entity_id) doneIds.add(r.entity_id);
          const maybeMutId = (r as { mutation_id?: string }).mutation_id;
          if (maybeMutId) doneIds.add(maybeMutId);
        }
      }

      const nextPending =
        pending.length > 0
          ? pending.filter(
              (item) =>
                !doneIds.has(item.entity_id) &&
                !(item.mutation_id && doneIds.has(item.mutation_id)),
            )
          : [];
      const removedCount = pending.length - nextPending.length;
      const nextTotal =
        revertedTotal +
        (removedCount > 0 ? removedCount : res.reverted_count || 0);

      if (doneIds.size > 0 || res.reverted_count > 0) {
        invalidateWorkspaceAfterRevert(queryClient, widget.data.spaceId);
      }

      if (doneIds.size > 0) {
        setPending(nextPending);
        setSelected((prev) => {
          const next = new Set(prev);
          for (const item of pending) {
            if (
              doneIds.has(item.entity_id) ||
              (item.mutation_id && doneIds.has(item.mutation_id))
            ) {
              next.delete(getItemKey(item));
            }
          }
          return next;
        });
        setRevertedTotal(nextTotal);
      }

      const failed = res.results.find((r) => r.status === 'failed');
      if (failed) {
        setStatus('error');
        setErrorMsg(failed.error || 'Could not undo changes.');
        return;
      }

      if (nextPending.length === 0) {
        setRevertedTotal(nextTotal || widget.data.count);
        setStatus('reverted');
        setExpanded(false);
        return;
      }

      setStatus('idle');
    } catch (err: unknown) {
      setStatus('error');
      setErrorMsg(formatAiError(err, 'Could not undo changes.'));
    }
  };

  if (status === 'reverted') {
    const count = revertedTotal || widget.data.count || 1;
    return (
      <div className="inline-flex items-center gap-1.5 py-0.5 text-12 text-muted-foreground">
        <Check
          className="size-3.5 text-muted-foreground shrink-0"
          aria-hidden="true"
        />
        <span>
          Undid {count} {count === 1 ? 'change' : 'changes'}
        </span>
      </div>
    );
  }

  return (
    <div className="py-0.5 text-12">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="ghost" size="sm"
          type="button"
          disabled={status === 'reverting'}
          onClick={() => {
            void runRevert(
              revertedTotal > 0 ? pending.map(getItemKey) : undefined,
            );
          }}
          className="inline-flex items-center gap-1.5 h-7 text-12 font-medium text-muted-foreground hover:text-foreground disabled:opacity-60 transition-colors cursor-pointer rounded-md px-2 hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {status === 'reverting' ? (
            <Loader2
              className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0"
              aria-hidden="true"
            />
          ) : (
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="tabular-nums">Undo ({remainingCount})</span>
        </Button>

        {pending.length > 0 && (
          <Button variant="ghost" size="sm"
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide changes' : 'Preview changes'}
            onClick={() => setExpanded((prev) => !prev)}
            className="has-[>svg]:px-1.5 inline-flex items-center gap-1 h-7 text-11 text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-md px-1.5 hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span>{expanded ? 'Hide' : 'Preview'}</span>
            {expanded ? (
              <ChevronUp className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
            )}
          </Button>
        )}

        {revertedTotal > 0 && (
          <span className="text-11 text-muted-foreground tabular-nums">
            ({revertedTotal} undone)
          </span>
        )}

        {status === 'error' && errorMsg && (
          <span className="text-12 text-destructive">{errorMsg}</span>
        )}
      </div>

      {expanded && pending.length > 0 && (
        <div className="mt-1.5 max-w-[min(100%,56ch)] rounded-md border border-border bg-card px-3 py-2.5 space-y-2">
          <ul className="space-y-1 max-h-56 overflow-y-auto">
            {pending.map((item) => {
              const key = getItemKey(item);
              const checked = selected.has(key);
              const itemTitle = resolveItemTitle(item);
              const actionBadge = resolveActionBadge(item);
              const checkboxId = `revert-chk-${widget.data.traceId}-${key}`;

              return (
                <li
                  key={key}
                  className="flex items-center justify-between gap-3 min-h-7 px-1 rounded-sm hover:bg-muted/50 transition-colors"
                >
                  <label
                    htmlFor={checkboxId}
                    className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer py-0.5"
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      disabled={status === 'reverting'}
                      onCheckedChange={() => toggleItem(key)}
                      aria-label={itemTitle}
                    />
                    <span
                      className="truncate text-12 text-foreground"
                      title={itemTitle}
                    >
                      {itemTitle}
                    </span>
                  </label>
                  <span className="shrink-0 text-11 text-muted-foreground">
                    {actionBadge}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
            <span className="text-11 text-muted-foreground tabular-nums">
              {selectedTargetIds.length} of {pending.length} selected
            </span>
            <Button variant="outline" size="sm"
              type="button"
              disabled={selectedTargetIds.length === 0 || status === 'reverting'}
              onClick={() => {
                void runRevert(selectedTargetIds);
              }}
              className="inline-flex items-center h-7 rounded-md px-2.5 text-12 font-medium text-foreground bg-background border border-border hover:bg-muted disabled:opacity-50 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <span className="tabular-nums">
                Undo selected ({selectedTargetIds.length})
              </span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
