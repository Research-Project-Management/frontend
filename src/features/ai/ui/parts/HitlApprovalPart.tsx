'use client';

import React, { memo, useId, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type {
  FluxMessage,
  HitlDecision,
  HitlInterrupt,
  MessagePart,
} from '../../types/message';
import { getToolMeta } from '../registry/tools';
import { ClarificationCard } from './ClarificationCard';
import {
  extractGenericFields,
  extractMergeData,
  extractTrashItems,
  resolveActionMeta,
  shortId,
  stripTrailingUuid,
  type AffectedItem,
} from './hitl-meta';
import { PlanReviewCard } from './PlanReviewCard';

export type HitlPartData = Extract<MessagePart, { type: 'hitl' }>;

export function findActiveHitlApproval(
  messages: readonly FluxMessage[],
): HitlPartData | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.role !== 'assistant') continue;
    for (let j = msg.parts.length - 1; j >= 0; j--) {
      const part = msg.parts[j];
      if (!part || part.type !== 'hitl') continue;
      if (part.status !== 'pending' && part.status !== 'submitting') continue;
      const first = part.interrupts[0];
      if (
        part.interrupts.length === 1 &&
        (first?.kind === 'clarification' || first?.kind === 'plan_review')
      ) {
        continue;
      }
      return part;
    }
  }
  return null;
}

export interface HitlApprovalPartProps {
  part: HitlPartData;
  onResume?: (decisions: HitlDecision[]) => void | Promise<void>;
  compact?: boolean;
  dockActiveClarification?: boolean;
}

function AffectedItemRow({
  item,
  compact,
  badge,
}: {
  item: AffectedItem;
  compact: boolean;
  badge?: { label: string; className: string };
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 min-h-8">
      <div className="flex items-center gap-2 min-w-0">
        {badge && (
          <span
            className={cn(
              'h-5 px-1.5 rounded-sm text-11 font-medium inline-flex items-center shrink-0',
              badge.className,
            )}
          >
            {badge.label}
          </span>
        )}
        <span
          className={cn(
            'font-medium text-foreground truncate',
            compact ? 'text-12' : 'text-13',
          )}
          title={item.title || item.id || undefined}
        >
          {item.title || 'Untitled item'}
        </span>
      </div>

      {!item.title && item.id && (
        <span
          className="font-mono text-11 text-muted-foreground bg-card border border-border rounded-[3px] px-1.5 py-0.5 shrink-0 tabular-nums"
          title={item.id}
        >
          {shortId(item.id)}
        </span>
      )}
    </div>
  );
}

function InterruptBody({
  intr,
  compact,
  showSubheader,
}: {
  intr: HitlInterrupt;
  compact: boolean;
  showSubheader: boolean;
}) {
  const toolName = intr.tool || '';
  const meta = toolName ? getToolMeta(toolName) : null;

  const bodyTextClass = compact
    ? 'text-12 leading-snug text-muted-foreground'
    : 'text-13 leading-[1.54] text-muted-foreground';

  const renderSubheader = showSubheader && (
    <div className="flex items-center gap-2 mb-1.5">
      <span className="text-12 font-medium text-foreground truncate">
        {meta?.label || toolName || 'Action'}
      </span>
    </div>
  );

  if (toolName === 'trash_items') {
    const items = extractTrashItems(intr.args);
    const visibleItems = items.slice(0, 5);
    const overflowCount = Math.max(0, items.length - visibleItems.length);
    const fallbackDesc = intr.description
      ? stripTrailingUuid(intr.description)
      : '';

    return (
      <div className="py-2.5 first:pt-0 last:pb-0">
        {renderSubheader}
        <p className={bodyTextClass}>
          {items.length === 0 && fallbackDesc
            ? fallbackDesc
            : items.length <= 1
              ? 'Move this library item to Trash? You can restore it from Trash at any time.'
              : `Move ${items.length} library items to Trash? You can restore them from Trash at any time.`}
        </p>

        {visibleItems.length > 0 && (
          <div className="mt-2 rounded-md bg-muted/40 divide-y divide-border-subtle">
            {visibleItems.map((item, idx) => (
              <AffectedItemRow
                key={item.id || `${idx}-${item.title}`}
                item={item}
                compact={compact}
              />
            ))}
            {overflowCount > 0 && (
              <div className="px-2.5 py-1.5 text-11 text-muted-foreground">
                +{overflowCount} more {overflowCount === 1 ? 'item' : 'items'}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (toolName === 'merge_duplicates') {
    const { primary, duplicates } = extractMergeData(intr.args);
    const visibleDuplicates = duplicates.slice(0, 4);
    const overflowCount = Math.max(
      0,
      duplicates.length - visibleDuplicates.length,
    );
    const duplicateCount = duplicates.length || 1;

    return (
      <div className="py-2.5 first:pt-0 last:pb-0">
        {renderSubheader}
        <p className={bodyTextClass}>
          {`Merge ${duplicateCount} duplicate ${
            duplicateCount === 1 ? 'item' : 'items'
          } into the primary record? Metadata and attachments will be consolidated.`}
        </p>

        {(primary.id || primary.title || visibleDuplicates.length > 0) && (
          <div className="mt-2 rounded-md border border-border bg-surface divide-y divide-border-subtle">
            {(primary.id || primary.title) && (
              <AffectedItemRow
                item={primary}
                compact={compact}
                badge={{
                  label: 'Primary',
                  className:
                    'bg-primary-subtle border border-primary-border text-primary',
                }}
              />
            )}
            {visibleDuplicates.map((dup, idx) => (
              <AffectedItemRow
                key={dup.id || `${idx}-${dup.title}`}
                item={dup}
                compact={compact}
                badge={{
                  label: 'Duplicate',
                  className: 'bg-muted text-muted-foreground',
                }}
              />
            ))}
            {overflowCount > 0 && (
              <div className="px-2.5 py-1.5 text-11 text-muted-foreground">
                +{overflowCount} more duplicate{' '}
                {overflowCount === 1 ? 'item' : 'items'}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const cleanedDescription = intr.description
    ? stripTrailingUuid(intr.description)
    : '';
  const fields = extractGenericFields(intr.args);

  return (
    <div className="py-2.5 first:pt-0 last:pb-0 space-y-2">
      {renderSubheader}
      {cleanedDescription ? (
        <p
          className={cn(
            'text-foreground',
            compact ? 'text-12 leading-snug' : 'text-13 leading-[1.54]',
          )}
        >
          {cleanedDescription}
        </p>
      ) : (
        fields.length === 0 && (
          <p
            className={cn(
              'text-muted-foreground',
              compact ? 'text-12 leading-snug' : 'text-13 leading-[1.54]',
            )}
          >
            Review and confirm this action before continuing.
          </p>
        )
      )}
      {fields.length > 0 && (
        <div className="rounded-md border border-border bg-surface divide-y divide-border-subtle">
          {fields.map((field) => (
            <div
              key={field.label}
              className="px-2.5 py-1.5 text-12 flex items-baseline justify-between gap-3"
            >
              <span className="text-muted-foreground shrink-0">
                {field.label}
              </span>
              <span className="text-foreground font-medium text-right break-words min-w-0">
                {field.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const HitlApprovalPart = memo(function HitlApprovalPart({
  part,
  onResume,
  compact = false,
  dockActiveClarification = false,
}: HitlApprovalPartProps) {
  const headingId = useId();

  const isPending = part.status === 'pending';
  const isSubmitting = part.status === 'submitting';
  const isApproved = part.status === 'approved';
  const isRejected = part.status === 'rejected';

  const actionMeta = useMemo(
    () => resolveActionMeta(part.interrupts),
    [part.interrupts],
  );

  const primaryInterrupt = part.interrupts[0];
  if (
    part.interrupts.length === 1 &&
    primaryInterrupt?.kind === 'plan_review' &&
    primaryInterrupt.plan
  ) {
    return (
      <PlanReviewCard
        interruptId={primaryInterrupt.id || part.interruptId}
        plan={primaryInterrupt.plan}
        status={part.status}
        onResume={onResume}
        compact={compact}
      />
    );
  }
  if (
    part.interrupts.length === 1 &&
    primaryInterrupt?.kind === 'clarification' &&
    primaryInterrupt.questions?.length
  ) {
    if (dockActiveClarification && (isPending || isSubmitting)) {
      return null;
    }
    return (
      <ClarificationCard
        interruptId={primaryInterrupt.id || part.interruptId}
        questions={primaryInterrupt.questions}
        status={part.status}
        onResume={onResume}
        compact={compact}
      />
    );
  }
  if (dockActiveClarification && (isPending || isSubmitting)) {
    return null;
  }

  if (isApproved || isRejected) {
    return null;
  }

  const showActionButtons = (isPending || isSubmitting) && Boolean(onResume);

  const handleDecision = (decision: 'approve' | 'reject') => {
    if (!onResume || isSubmitting) return;
    const decisions: HitlDecision[] = part.interrupts.map((intr) => ({
      decision,
      interruptId: intr.id,
    }));
    void onResume(decisions);
  };

  return (
    <div
      role="region"
      aria-labelledby={headingId}
      aria-busy={isSubmitting}
      className={cn(
        'my-2 rounded-lg border border-border bg-card space-y-2.5',
        compact ? 'p-3' : 'p-3.5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h4
          id={headingId}
          className={cn(
            'font-medium text-foreground truncate',
            compact ? 'text-12' : 'text-13',
          )}
        >
          {actionMeta.headerTitle}
        </h4>
      </div>

      <div className="divide-y divide-border-subtle">
        {part.interrupts.length > 0 ? (
          part.interrupts.map((intr) => (
            <InterruptBody
              key={intr.id}
              intr={intr}
              compact={compact}
              showSubheader={part.interrupts.length > 1}
            />
          ))
        ) : (
          <p
            className={cn(
              'text-muted-foreground',
              compact ? 'text-12 leading-snug' : 'text-13 leading-[1.54]',
            )}
          >
            Review and confirm this action before continuing.
          </p>
        )}

        {isRejected && part.reason && part.reason.trim().length > 0 && (
          <p className="pt-2 text-12 text-muted-foreground">{part.reason}</p>
        )}
      </div>

      {showActionButtons && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size={compact ? 'sm' : 'default'}
            disabled={isSubmitting}
            onClick={() => handleDecision('reject')}
            className={cn(
              compact
                ? 'h-7 px-2.5 text-12 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden'
                : 'h-8 px-3 text-13 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden',
            )}
          >
            <span>{actionMeta.cancelLabel}</span>
          </Button>
          <Button
            type="button"
            variant={actionMeta.isDestructive ? 'destructive' : 'default'}
            size={compact ? 'sm' : 'default'}
            disabled={isSubmitting}
            onClick={() => handleDecision('approve')}
            className={cn(
              compact
                ? 'h-7 px-2.5 text-12 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden'
                : 'h-8 px-3 text-13 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden',
            )}
          >
            {isSubmitting && (
              <Loader2
                className="size-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            <span>
              {isSubmitting
                ? actionMeta.submittingLabel
                : actionMeta.confirmLabel}
            </span>
          </Button>
        </div>
      )}
    </div>
  );
});
