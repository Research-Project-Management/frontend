'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, CircleSlash, Disc } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { getRunStatusPresentation } from '../../core/view-models/run.vm';
import type { RunStatus } from '../../types/run.types';

interface RunStatusGlyphProps {
  status: RunStatus;
  showLabel?: boolean;
  className?: string;
}

/**
 * Implements DESIGN.md "State IS the Icon Glyph":
 * - running   -> amber ring (text-warning)
 * - completed -> green check circle (text-success)
 * - failed    -> crimson alert circle (text-destructive)
 * - cancelled -> muted crossed circle (text-muted-foreground)
 */
export function RunStatusGlyph({
  status,
  showLabel = true,
  className,
}: RunStatusGlyphProps) {
  const meta = getRunStatusPresentation(status);

  const renderGlyph = () => {
    switch (status) {
      case 'running':
        return <Disc className="size-3.5 shrink-0 text-warning" strokeWidth={1.75} />;
      case 'completed':
        return <CheckCircle2 className="size-3.5 shrink-0 text-success" strokeWidth={1.75} />;
      case 'failed':
        return <AlertCircle className="size-3.5 shrink-0 text-destructive" strokeWidth={1.75} />;
      case 'cancelled':
      default:
        return (
          <CircleSlash className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        );
    }
  };

  return (
    <span className={cn('inline-flex items-center gap-1.5 select-none', className)}>
      {renderGlyph()}
      {showLabel && (
        <span
          className={cn(
            'text-12 leading-none',
            meta.isCancelled ? 'text-muted-foreground' : 'text-foreground',
          )}
        >
          {meta.label}
        </span>
      )}
    </span>
  );
}
