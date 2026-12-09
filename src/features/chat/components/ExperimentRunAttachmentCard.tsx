'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, FlaskConical } from 'lucide-react';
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
  const firstMetric = meta?.metrics ? Object.entries(meta.metrics)[0] : undefined;

  const subtitleParts: string[] = [];
  if (meta?.groupCode) subtitleParts.push(meta.groupCode);
  if (firstMetric && typeof firstMetric[1] === 'number') {
    subtitleParts.push(`${firstMetric[0]} ${formatMetricScalar(firstMetric[1])}`);
  } else if (meta?.status) {
    subtitleParts.push(meta.status);
  }
  const subtitle = subtitleParts.join(' · ') || 'Experiment run';

  return (
    <Link
      href={attachment.url || '/experiments'}
      data-testid="chat-experiment-run-card"
      className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-border bg-background hover:bg-muted text-12 transition-colors max-w-xs group/file"
    >
      <div className="size-8 rounded-md bg-muted flex items-center justify-center shrink-0 border border-border">
        <FlaskConical className="size-4 text-foreground" strokeWidth={1.5} />
      </div>
      <div className="flex flex-col min-w-0 pr-1">
        <span className="truncate font-medium text-foreground text-12">
          {attachment.name}
        </span>
        <span className="truncate text-11 text-muted-foreground font-mono tabular-nums">
          {subtitle}
        </span>
      </div>
      <ArrowUpRight
        className="size-3.5 text-muted-foreground group-hover/file:text-foreground shrink-0 ml-auto transition-colors"
        strokeWidth={1.5}
      />
    </Link>
  );
}
