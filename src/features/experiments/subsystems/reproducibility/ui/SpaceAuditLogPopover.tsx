'use client';

import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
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
            'h-8 px-2.5 gap-1.5 rounded-md text-12 font-medium shadow-none cursor-pointer',
            open && 'bg-muted',
          )}
        >
          <ShieldCheck className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
          <span>Audit Chain</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[460px] max-w-[calc(100vw-2rem)] p-3 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/70">
          <div className="space-y-0.5 min-w-0">
            <span className="block text-12 font-semibold text-foreground">
              SHA-256 Merkle Audit Ledger
            </span>
            <span className="block text-11 text-muted-foreground tabular-nums">
              {`${totalEntries} tamper-evident ${totalEntries === 1 ? 'event' : 'events'} in space`}
            </span>
          </div>

          <Badge
            variant={chainValid ? 'completed' : 'outline'}
            className={cn(
              'h-5 gap-1 text-11 shrink-0',
              !chainValid &&
                'border-destructive/40 bg-destructive/10 text-destructive',
            )}
          >
            {chainValid ? (
              <ShieldCheck className="size-3 shrink-0" strokeWidth={1.5} />
            ) : (
              <ShieldAlert className="size-3 shrink-0" strokeWidth={1.5} />
            )}
            <span>
              {chainValid
                ? 'Chain verified'
                : `Broken at #${brokenAtIndex ?? '?'}`}
            </span>
          </Badge>
        </div>

        {isLoading ? (
          <div className="space-y-1.5">
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-4 text-center text-12 text-muted-foreground">
            No immutable freeze or capsule attestation events recorded yet.
          </p>
        ) : (
          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
            {items.map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-border bg-background px-2.5 py-2 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-11">
                  <span className="font-mono font-medium text-foreground truncate">
                    {entry.action}
                  </span>
                  <span className="text-muted-foreground tabular-nums shrink-0">
                    {formatShortTimestamp(entry.createdAt)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-10 text-muted-foreground">
                  <span className="uppercase tracking-wider">
                    {`${entry.entityType} · ${entry.entityId.slice(0, 8)}`}
                  </span>
                  <div className="flex items-center gap-1 font-mono shrink-0">
                    <span>{entry.prevHash.slice(0, 7)}</span>
                    <span>→</span>
                    <ArchivalTag value={entry.entryHash} borderless={false}>
                      {entry.entryHash.slice(0, 8)}
                    </ArchivalTag>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
