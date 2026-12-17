'use client';

import React, { useState } from 'react';
import { ArrowRight, ChevronLeft, MoreVertical, Trash2 } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ExperimentSdkIcon } from '@/shared/components/icons';
import { useTokensCoordinator } from '@/features/experiments/subsystems/telemetry/core/token.coordinator';
import { formatShortDate } from '@/features/experiments/subsystems/telemetry/core/token.vm';
import { IssueTokenModal } from '@/features/experiments/subsystems/telemetry/ui/IssueTokenModal';
import { RevokeTokenModal } from '@/features/experiments/subsystems/telemetry/ui/RevokeTokenModal';
import { TokenQuickstartPopover } from '@/features/experiments/subsystems/telemetry/ui/TokenQuickstartPopover';

interface ExperimentSdkCardProps {
  onConfigure: () => void;
}

export const ExperimentSdkIntegrationCard = React.memo(function ExperimentSdkIntegrationCard({
  onConfigure,
}: ExperimentSdkCardProps) {
  const { visibleTokens } = useTokensCoordinator('personal');
  const isConnected = visibleTokens.length > 0;

  return (
    <div
      data-testid="experiment-sdk-integration-card"
      className="flex flex-col items-stretch sm:flex-row sm:items-center justify-between p-4 py-3.5 gap-3 sm:gap-4 rounded-lg border border-border bg-background hover:bg-muted/30 transition-colors"
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        <ExperimentSdkIcon className="size-10 sm:size-11 shrink-0" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-14 font-semibold text-foreground truncate">
              Experiment Tracking SDK
            </h3>
            {isConnected && (
              <Badge
                variant="outline"
                className="bg-success/10 text-success border-success/20 gap-1.5 shrink-0"
              >
                <span className="size-1.5 rounded-full bg-success" />
                Connected
              </Badge>
            )}
          </div>
          <p className="text-13 text-muted-foreground font-normal mt-0.5 sm:truncate">
            Stream training runs, step metrics, and console logs from external Python or TypeScript scripts.
          </p>
        </div>
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={onConfigure}
        className="h-8 px-2.5 text-13 font-medium text-foreground hover:text-foreground hover:bg-muted shrink-0 self-end sm:self-center cursor-pointer relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
      >
        <span>Configure</span>
        <ArrowRight className="size-3.5" />
      </Button>
    </div>
  );
});

interface ExperimentSdkDetailViewProps {
  onBack: () => void;
}

export function ExperimentSdkDetailView({ onBack }: ExperimentSdkDetailViewProps) {
  const [issueOpen, setIssueOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<{
    tokenId: string;
    tokenName: string;
  } | null>(null);

  const { visibleTokens, isLoading } = useTokensCoordinator('personal');

  return (
    <div className="w-full max-w-5xl mx-auto p-6 md:p-8 space-y-5">
      <Button
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="h-8 px-2 text-13 font-medium text-muted-foreground hover:text-foreground hover:bg-muted -ml-2 gap-1.5 cursor-pointer relative before:absolute before:-inset-1.5 md:before:hidden"
      >
        <ChevronLeft className="size-4" />
        <span>Back to integrations</span>
      </Button>

      <div className="rounded-lg bg-background border border-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="size-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <ExperimentSdkIcon className="size-7 shrink-0" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-16 font-semibold text-foreground">
              Experiment Tracking SDK
            </h2>
            <p className="text-13 font-normal text-muted-foreground mt-0.5">
              Personal Space ingestion tokens for streaming runs, step metrics, and console logs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <TokenQuickstartPopover spaceId="personal" groups={[]} />
          <Button
            type="button"
            size="sm"
            onClick={() => setIssueOpen(true)}
            className="h-8 px-3.5 text-12 font-medium shadow-none cursor-pointer"
          >
            Issue Token
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-background overflow-hidden">
        {isLoading ? (
          <WorkspaceRowListSkeleton rows={4} variant="work-items" />
        ) : visibleTokens.length === 0 ? (
          <WorkspaceEmptyState
            variant="experiments"
            title="No active SDK tokens"
            description="Issue a scoped ingestion token to push runs, step metrics, and console logs from external Python scripts."
            isCompact
            className="py-10"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-13">
              <thead className="border-b border-border bg-background text-12 font-medium text-foreground select-none">
                <tr className="h-8">
                  <th scope="col" className="px-4 font-medium">Token Label</th>
                  <th scope="col" className="px-3 font-medium">Prefix</th>
                  <th scope="col" className="px-3 font-medium">Last Used</th>
                  <th scope="col" className="px-3 text-right font-medium">Created</th>
                  <th scope="col" className="w-11 px-2" aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {visibleTokens.map((t) => (
                  <tr key={t.id} className="group h-9 hover:bg-muted/50">
                    <td title={t.name} className="px-4 font-medium text-foreground truncate max-w-[240px]">
                      {t.name}
                    </td>
                    <td className="px-3">
                      <ArchivalTag value={`${t.prefix}...`} borderless={false} copyable={false} />
                    </td>
                    <td className="px-3 tabular-nums text-12 text-muted-foreground">
                      {t.lastUsedAt ? formatShortDate(t.lastUsedAt) : 'Never'}
                    </td>
                    <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                      {formatShortDate(t.createdAt)}
                    </td>
                    <td className="w-11 px-2 text-right">
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"
                            type="button"
                            aria-label={`Actions for ${t.name}`}
                            className="p-0 relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                          >
                            <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          sideOffset={4}
                          collisionPadding={12}
                          onCloseAutoFocus={(e) => e.preventDefault()}
                          className="min-w-[11rem] w-max p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none"
                        >
                          <DropdownMenuItem
                            onClick={() =>
                              setRevokeTarget({ tokenId: t.id, tokenName: t.name })
                            }
                            className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none"
                          >
                            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                            <span>Revoke token</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <IssueTokenModal
        open={issueOpen}
        onOpenChange={setIssueOpen}
        spaceId="personal"
        groups={[]}
      />
      <RevokeTokenModal
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        spaceId="personal"
        payload={revokeTarget}
      />
    </div>
  );
}
