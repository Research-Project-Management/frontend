'use client';

import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Textarea } from '@/shared/components/ui/textarea';
import { cn } from '@/shared/lib/utils';
import { useCapsuleAttestationCoordinator } from '../core/repro.coordinator';
import type { CapsuleItem } from '../types/repro.types';

interface CapsuleAttestationBarProps {
  spaceId: string | null;
  capsule: CapsuleItem;
  canEdit?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function CapsuleAttestationBar({
  spaceId,
  capsule,
  canEdit = false,
  open,
  onOpenChange,
}: CapsuleAttestationBarProps) {
  const { attestCapsule, isAttesting, auditChainValid, auditEntries } =
    useCapsuleAttestationCoordinator(spaceId, capsule.id);
  const [internalOpen, setInternalOpen] = useState(false);
  const showForm = open ?? internalOpen;
  const setShowForm = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };

  const defaultClaimed =
    capsule.manifest?.metrics ??
    capsule.manifest?.run?.summaryMetrics ??
    {};

  const [metricsText, setMetricsText] = useState(() =>
    JSON.stringify(defaultClaimed, null, 2),
  );
  const [tolerance, setTolerance] = useState('0.02');
  const [parseError, setParseError] = useState<string | null>(null);

  const status = capsule.verificationStatus ?? 'unverified';

  const handleSubmit = async () => {
    setParseError(null);
    let raw: unknown;
    try {
      raw = JSON.parse(metricsText);
    } catch (_err) {
      // Surface malformed JSON inline without firing a network request
      setParseError('Invalid JSON payload.');
      return;
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      setParseError('Enter a JSON object of reproduced scalar metrics.');
      return;
    }
    const parsed: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        parsed[k] = v;
      }
    }

    const tolRaw = tolerance.trim();
    const parsedTolerance = Number(tolRaw);
    if (tolRaw === '' || !Number.isFinite(parsedTolerance) || parsedTolerance < 0) {
      setParseError('Tolerance must be a non-negative finite number.');
      return;
    }

    try {
      await attestCapsule({
        capsuleId: capsule.id,
        body: {
          observedMetrics: parsed,
          checksumsPassed: true,
          tolerance: parsedTolerance,
        },
      });
    } catch (_err) {
      // Mutation error toast is surfaced via sdkNotifyError in repro.queries
      return;
    }
    setShowForm(false);
  };

  if (status === 'unverified' && !showForm && auditEntries.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0 border-b border-border bg-muted/20 px-3 py-2 space-y-2.5">
      <div className="flex items-center justify-between flex-wrap gap-2 text-11">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge
            variant={status === 'verified' ? 'completed' : 'outline'}
            className={cn(
              'h-5 gap-1 text-11',
              status === 'failed' &&
                'border-destructive/40 bg-destructive/10 text-destructive',
              status === 'unverified' && 'bg-background text-muted-foreground',
            )}
          >
            {status === 'verified' ? (
              <ShieldCheck className="size-3 shrink-0" strokeWidth={1.5} />
            ) : (
              <ShieldAlert className="size-3 shrink-0" strokeWidth={1.5} />
            )}
            <span>
              {status === 'verified'
                ? 'Verified'
                : status === 'failed'
                  ? 'Attestation failed'
                  : 'Unverified'}
            </span>
          </Badge>

          {capsule.attestationHash && (
            <ArchivalTag value={capsule.attestationHash} borderless={false}>
              {capsule.attestationHash.slice(0, 10)}
            </ArchivalTag>
          )}

          <span className="font-mono text-11 text-muted-foreground tabular-nums">
            {auditChainValid
              ? `Audit log: ${auditEntries.length} ${auditEntries.length === 1 ? 'event' : 'events'}`
              : 'Audit chain mismatch'}
          </span>
        </div>

        {canEdit && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setParseError(null);
              setShowForm(!showForm);
            }}
            className="text-11 cursor-pointer"
          >
            {showForm ? 'Cancel' : 'Verify reproduction'}
          </Button>
        )}
      </div>

      {showForm && (
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_148px_auto] gap-2.5 items-end pt-0.5">
          <div className="space-y-1 min-w-0">
            <Label
              htmlFor={`cap-attest-metrics-${capsule.id}`}
              className="text-11 font-medium text-foreground"
            >
              Observed metrics (JSON)
            </Label>
            <Textarea
              id={`cap-attest-metrics-${capsule.id}`}
              rows={2}
              value={metricsText}
              onChange={(e) => setMetricsText(e.target.value)}
              className="font-mono text-11 bg-background border-border rounded-md resize-y min-h-[56px]"
            />
          </div>

          <div className="space-y-1">
            <Label
              htmlFor={`cap-attest-tol-${capsule.id}`}
              className="text-11 font-medium text-foreground"
            >
              Relative tolerance
            </Label>
            <Input
              id={`cap-attest-tol-${capsule.id}`}
              type="text"
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              placeholder="0.02"
              className="h-8 font-mono text-12 bg-background border-border rounded-md"
            />
          </div>

          <Button
            type="button"
            size="sm"
            disabled={isAttesting}
            onClick={() => void handleSubmit()}
            className="h-8 px-3 text-12 font-medium rounded-md cursor-pointer shadow-none shrink-0"
          >
            {isAttesting ? 'Verifying...' : 'Verify'}
          </Button>

          {parseError && (
            <p role="alert" className="col-span-full text-11 text-destructive">
              {parseError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
