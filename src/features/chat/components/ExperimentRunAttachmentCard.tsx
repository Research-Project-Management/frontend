'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, FlaskConical, Lock, Trophy } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { ChatAttachment } from '../types/chat.types';

export function isExperimentRunAttachment(att: ChatAttachment): boolean {
  return (
    att.type === 'experiment_run' ||
    att.mimeType === 'application/x-flux-experiment-run' ||
    Boolean(att.experimentRun?.runId) ||
    /\/experiments\?runId=/.test(att.url || '')
  );
}

function formatMetricScalar(val: number): string {
  if (Number.isInteger(val)) return String(val);
  if (Math.abs(val) < 0.001 && val !== 0) return val.toExponential(2);
  return Number(val.toFixed(4)).toString();
}

interface ExperimentRunAttachmentCardProps {
  attachment: ChatAttachment;
}

export function ExperimentRunAttachmentCard({
  attachment,
}: ExperimentRunAttachmentCardProps) {
  const meta = attachment.experimentRun;
  const metricEntries = meta?.metrics ? Object.entries(meta.metrics).slice(0, 4) : [];
  const status = meta?.status || 'completed';

  return (
    <Link
      href={attachment.url || '/experiments'}
      data-testid="chat-experiment-run-card"
      className="group/exprun flex flex-col gap-1.5 px-3 py-2.5 rounded-md border border-border bg-background hover:bg-muted/50 transition-colors max-w-sm min-w-[220px]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="size-7 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <FlaskConical className="size-3.5 text-primary" strokeWidth={1.6} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-12 text-foreground">
                {attachment.name}
              </span>
              {meta?.groupCode && (
                <span className="font-mono text-10 px-1 py-0.2 rounded-sm bg-muted text-muted-foreground border border-border/60 shrink-0">
                  {meta.groupCode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-10 text-muted-foreground">
              <span
                className={cn(
                  'size-1.5 rounded-full shrink-0',
                  status === 'completed'
                    ? 'bg-success'
                    : status === 'failed'
                      ? 'bg-destructive'
                      : 'bg-warning',
                )}
              />
              <span className="capitalize">{status}</span>
              {meta?.isSota && (
                <span className="inline-flex items-center gap-0.5 text-warning font-medium">
                  <Trophy className="size-2.5" />
                  SOTA
                </span>
              )}
              {meta?.isBaseline && (
                <span className="text-primary font-medium">Baseline</span>
              )}
              {meta?.isFrozen && (
                <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                  <Lock className="size-2.5" />
                  Frozen
                </span>
              )}
            </div>
          </div>
        </div>
        <ArrowUpRight className="size-3.5 text-muted-foreground group-hover/exprun:text-foreground shrink-0 transition-colors" />
      </div>

      {metricEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
          {metricEntries.map(([key, value]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-muted/70 border border-border/60 font-mono text-10 tabular-nums"
            >
              <span className="text-muted-foreground">{key}</span>
              <span className="font-medium text-foreground">
                {formatMetricScalar(value)}
              </span>
            </span>
          ))}
        </div>
      )}
    </Link>
  );
}
