'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Plus,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { useTokensCoordinator } from '@/features/experiments/subsystems/telemetry/core/token.coordinator';
import { formatShortDate } from '@/features/experiments/subsystems/telemetry/core/token.vm';
import type { IssuedTokenResponse } from '@/features/experiments/subsystems/telemetry/types/token.types';

export function ExperimentSdkIntegrationSection() {
  const [expanded, setExpanded] = useState(false);
  const [tokenLabel, setTokenLabel] = useState('');
  const [newlyIssued, setNewlyIssued] = useState<IssuedTokenResponse | null>(null);

  const {
    visibleTokens,
    isLoading,
    issueToken,
    isIssuing,
    revokeToken,
    isRevoking,
    copyWithToast,
    downloadSdkBundle,
  } = useTokensCoordinator('personal');

  const activeCount = visibleTokens.length;

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tokenLabel.trim() || 'Personal Training Runner';
    const created = await issueToken(trimmed);
    setNewlyIssued(created);
    setTokenLabel('');
  };

  return (
    <div
      data-testid="experiment-sdk-integration-card"
      className="rounded-lg border border-border bg-background transition-colors"
    >
      <div className="flex flex-col items-stretch sm:flex-row sm:items-center justify-between p-4 py-3.5 gap-3 sm:gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          <div className="size-10 sm:size-11 rounded-md border border-border bg-muted/40 flex items-center justify-center shrink-0">
            <FlaskConical className="size-5 text-primary" strokeWidth={1.6} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-14 font-semibold text-foreground truncate">
                Flux Experiment Tracking SDK
              </h3>
              {activeCount > 0 ? (
                <Badge
                  variant="outline"
                  className="bg-success/10 text-success border-success/20 gap-1.5 shrink-0 font-mono tabular-nums"
                >
                  <span className="size-1.5 rounded-full bg-success" />
                  {activeCount} active {activeCount === 1 ? 'token' : 'tokens'}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="bg-muted text-muted-foreground border-border shrink-0"
                >
                  Built-in SDK
                </Badge>
              )}
            </div>
            <p className="text-13 text-muted-foreground font-normal mt-0.5 sm:truncate">
              Stream training runs, chunked step metrics, sweep trials, and reproducibility capsules from Python or TypeScript.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-12 font-medium text-muted-foreground hover:text-foreground"
          >
            <Link href="/experiments">
              <span>Open</span>
              <ExternalLink className="size-3" />
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="h-8 px-2.5 text-13 font-medium text-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <span>{expanded ? 'Hide' : 'Configure'}</span>
            {expanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border/70 px-4 py-3.5 space-y-3.5 bg-muted/20">
          <form onSubmit={handleIssue} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Input
              value={tokenLabel}
              onChange={(e) => setTokenLabel(e.target.value)}
              placeholder="Personal Space token label (e.g. A100 Workstation)"
              aria-label="Personal Space SDK token label"
              className="h-8 text-12 bg-background flex-1"
            />
            <Button
              type="submit"
              size="sm"
              disabled={isIssuing}
              className="h-8 px-3 text-12 font-medium shrink-0 cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>{isIssuing ? 'Issuing...' : 'Issue Personal Token'}</span>
            </Button>
          </form>

          {newlyIssued && (
            <div className="rounded-md border border-success/30 bg-success/10 p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-11 font-medium text-success">
                  Copy your new token now — it will not be shown again:
                </div>
                <code className="block truncate font-mono text-12 text-foreground mt-0.5 select-all">
                  {newlyIssued.token}
                </code>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyWithToast(newlyIssued.token, 'Copied SDK token')}
                className="h-7 px-2.5 text-11 shrink-0 bg-background cursor-pointer"
              >
                <Copy className="size-3" />
                <span>Copy</span>
              </Button>
            </div>
          )}

          <div className="rounded-md border border-border bg-background divide-y divide-border/60">
            {isLoading ? (
              <div className="px-3 py-2.5 text-12 text-muted-foreground">
                Loading personal SDK tokens...
              </div>
            ) : visibleTokens.length === 0 ? (
              <div className="px-3 py-2.5 text-12 text-muted-foreground flex items-center gap-2">
                <KeyRound className="size-3.5 shrink-0" />
                <span>No Personal Space SDK tokens issued yet. Project-scoped tokens are managed inside each project&apos;s Experiments tab.</span>
              </div>
            ) : (
              visibleTokens.map((token) => (
                <div
                  key={token.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-12"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-medium text-foreground truncate max-w-[180px]">
                      {token.name}
                    </span>
                    <ArchivalTag value={`${token.prefix}...`} borderless={false} copyable={false} />
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-11 text-muted-foreground tabular-nums hidden sm:inline">
                      {token.lastUsedAt
                        ? `Used ${formatShortDate(token.lastUsedAt)}`
                        : `Created ${formatShortDate(token.createdAt)}`}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRevoking}
                      onClick={() => void revokeToken(token.id)}
                      aria-label={`Revoke ${token.name}`}
                      className="h-7 px-2 text-11 text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                      <span>Revoke</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-11 text-muted-foreground">
              Zero-dependency client packages (offline spooling, PyTorch / Lightning callbacks, CLI runner):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadSdkBundle('flux-exp-pkg.zip')}
                className="h-7 px-2.5 text-11 font-mono bg-background cursor-pointer"
              >
                <Download className="size-3" />
                <span>flux-exp-pkg.zip</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadSdkBundle('flux_exp.py')}
                className="h-7 px-2.5 text-11 font-mono bg-background cursor-pointer"
              >
                <Download className="size-3" />
                <span>flux_exp.py</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadSdkBundle('flux_exp.ts')}
                className="h-7 px-2.5 text-11 font-mono bg-background cursor-pointer"
              >
                <Download className="size-3" />
                <span>flux_exp.ts</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
