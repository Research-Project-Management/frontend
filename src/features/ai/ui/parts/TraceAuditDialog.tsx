'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Cpu, Loader2 } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { useActiveAiSpace } from '../../context/space';
import { useAiTraceAuditQuery } from '../../engine/queries';

export interface TraceAuditDialogProps {
  traceId: string;
  spaceId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TraceAuditDialog({
  traceId,
  spaceId: explicitSpaceId,
  open,
  onOpenChange,
}: TraceAuditDialogProps) {
  const { spaceId: activeSpaceId } = useActiveAiSpace(explicitSpaceId);
  const { data: records = [], isLoading, error } = useAiTraceAuditQuery(
    traceId,
    activeSpaceId,
    open,
  );
  const [expandedCalls, setExpandedCalls] = useState<Record<number, boolean>>({});

  const totals = useMemo(() => {
    let inputTokens = 0;
    let outputTokens = 0;
    let latencyMs = 0;
    for (const r of records) {
      inputTokens += r.inputTokens || 0;
      outputTokens += r.outputTokens || 0;
      latencyMs += r.latencyMs || 0;
    }
    return { inputTokens, outputTokens, latencyMs };
  }, [records]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-15 font-semibold">
            Model Trace & Prompt Audit
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground font-mono">
            {traceId}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-12 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading trace audit records…</span>
          </div>
        ) : error ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-12 text-destructive">
            {error instanceof Error
              ? error.message
              : 'Could not load trace audit records.'}
          </div>
        ) : records.length === 0 ? (
          <p className="py-8 text-center text-12 text-muted-foreground">
            No model call audit records retained for this trace.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-border bg-card px-3 py-2 shadow-none">
                <p className="text-11 text-muted-foreground">Model calls</p>
                <p className="text-14 font-semibold text-foreground mt-0.5 tabular-nums">
                  {records.length}
                </p>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 shadow-none">
                <p className="text-11 text-muted-foreground">Tokens (in / out)</p>
                <p className="text-14 font-semibold text-foreground mt-0.5 tabular-nums">
                  {totals.inputTokens.toLocaleString()} /{' '}
                  {totals.outputTokens.toLocaleString()}
                </p>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 shadow-none">
                <p className="text-11 text-muted-foreground">Total latency</p>
                <p className="text-14 font-semibold text-foreground mt-0.5 tabular-nums">
                  {totals.latencyMs.toLocaleString()} ms
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {records.map((rec, idx) => {
                const isExpanded = Boolean(expandedCalls[idx]);
                return (
                  <div
                    key={`${rec.role}-${idx}`}
                    className="rounded-md border border-border bg-card shadow-none overflow-hidden"
                  >
                    <Button variant="ghost"
                      type="button"
                      onClick={() =>
                        setExpandedCalls((prev) => ({
                          ...prev,
                          [idx]: !prev[idx],
                        }))
                      }
                      className="h-auto rounded-none font-normal text-inherit text-[length:inherit] w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span className="text-12 font-medium text-foreground truncate">
                          {rec.role}
                        </span>
                        <Badge variant="outline" className="text-10 font-mono font-normal">
                          <Cpu className="size-2.5 mr-1" />
                          {rec.model}
                        </Badge>
                        {!rec.ok && (
                          <Badge variant="destructive" className="text-10 font-normal">
                            Error
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-11 text-muted-foreground shrink-0 tabular-nums">
                        <span>
                          {rec.inputTokens} in / {rec.outputTokens} out
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {rec.latencyMs}ms
                        </span>
                      </div>
                    </Button>

                    {isExpanded && (
                      <div className="border-t border-border bg-muted/20 p-3 space-y-2.5 text-11">
                        {rec.error && (
                          <p className="rounded bg-destructive/10 px-2 py-1 text-destructive font-mono">
                            {rec.error}
                          </p>
                        )}
                        {rec.messages.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="font-medium text-muted-foreground">
                              Prompt messages ({rec.messages.length})
                            </p>
                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                              {rec.messages.map((m, mIdx) => (
                                <div
                                  key={mIdx}
                                  className="rounded border border-border bg-background px-2.5 py-1.5"
                                >
                                  <span className="font-mono font-medium text-muted-foreground uppercase">
                                    {m.role}
                                  </span>
                                  <p className="mt-0.5 whitespace-pre-wrap break-words text-foreground/90 font-mono text-11">
                                    {m.content}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {rec.outputPreview && (
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">
                              Output preview
                            </p>
                            <p className="rounded border border-border bg-background px-2.5 py-1.5 whitespace-pre-wrap break-words font-mono text-foreground/90">
                              {rec.outputPreview}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
