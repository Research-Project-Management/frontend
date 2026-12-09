'use client';

import React, { useState } from 'react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { useSpaceAuditLogsCoordinator } from '../core/repro.coordinator';

interface SpaceAuditLogPopoverProps {
  spaceId: string | null;
}

function formatShortTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SpaceAuditLogPopover({ spaceId }: SpaceAuditLogPopoverProps) {
  const [open, setOpen] = useState(false);
  const { items, chainValid, brokenAtIndex, totalEntries, isLoading } =
    useSpaceAuditLogsCoordinator(spaceId, open);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-8 px-3 rounded-md text-13 font-medium shadow-none cursor-pointer',
            open && 'bg-muted',
          )}
        >
          <span>Audit Log</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[440px] max-w-[calc(100vw-2rem)] p-3 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay space-y-2"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
          <div className="min-w-0">
            <span className="block text-13 font-semibold text-foreground">
              Audit Ledger
            </span>
            <span className="block text-11 text-muted-foreground tabular-nums">
              {`${totalEntries} ${totalEntries === 1 ? 'entry' : 'entries'}`}
            </span>
          </div>

          <Badge
            variant="outline"
            className={cn(
              'gap-1.5 shrink-0',
              chainValid
                ? 'bg-success/10 text-success border-success/20'
                : 'bg-destructive/10 text-destructive border-destructive/30',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full shrink-0',
                chainValid ? 'bg-success' : 'bg-destructive',
              )}
            />
            <span>
              {chainValid
                ? 'Chain verified'
                : `Broken at #${brokenAtIndex ?? '?'}`}
            </span>
          </Badge>
        </div>

        {isLoading ? (
          <div className="space-y-1.5 py-1">
            <Skeleton className="h-8 w-full rounded-md" />
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-4 text-center text-12 text-muted-foreground">
            No freeze or capsule attestation events recorded yet.
          </p>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-border/60">
            {items.map((entry) => (
              <div
                key={entry.id}
                className="py-2 flex items-center justify-between gap-3 text-12"
              >
                <div className="min-w-0">
                  <div className="font-mono text-12 font-medium text-foreground truncate">
                    {entry.action}
                  </div>
                  <div className="text-11 text-muted-foreground tabular-nums">
                    {formatShortTimestamp(entry.createdAt)}
                  </div>
                </div>

                <div className="flex items-center gap-1 font-mono text-11 text-muted-foreground shrink-0">
                  <span>{entry.prevHash.slice(0, 7)}</span>
                  <span>→</span>
                  <ArchivalTag value={entry.entryHash} borderless={false}>
                    {entry.entryHash.slice(0, 8)}
                  </ArchivalTag>
                </div>
              </div>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
