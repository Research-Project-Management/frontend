'use client';

import React from 'react';
import { MoreVertical, Trash2 } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useTokensCoordinator } from '../core/token.coordinator';
import { formatShortDate } from '../core/token.vm';

import { Button } from '@/shared/components/ui/button';
interface TokenViewProps {
  spaceId: string | null;
  canEdit: boolean;
}

export function TokenView({ spaceId, canEdit }: TokenViewProps) {
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const { visibleTokens, isLoading, isError, error } = useTokensCoordinator(spaceId);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={6} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load SDK tokens"
        description="An error occurred while fetching ingestion tokens."
        error={error instanceof Error ? error : new Error('Failed to load tokens')}
      />
    );
  }

  if (visibleTokens.length === 0) {
    if (searchQuery.trim()) {
      return (
        <WorkspaceEmptyState
          variant="search"
          title="No matching SDK tokens"
          description="No ingestion tokens match your current search query."
        />
      );
    }
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No active SDK tokens"
        description="Issue a scoped ingestion token to push runs, step metrics, and console logs from external Python scripts."
      />
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[560px] border-collapse text-left text-13">
        <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
          <tr className="h-8">
            <th scope="col" className="px-3 font-medium">Token Label</th>
            <th scope="col" className="px-3 font-medium">Prefix</th>
            <th scope="col" className="px-3 font-medium">Last Used</th>
            <th scope="col" className="px-3 text-right font-medium">Created</th>
            {canEdit && <th scope="col" className="w-11 px-1" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {visibleTokens.map((t) => (
            <tr key={t.id} className="group h-8 hover:bg-muted">
              <td title={t.name} className="px-3 font-medium text-foreground truncate max-w-[240px]">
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
              {canEdit && (
                <td className="w-11 px-1.5 text-right">
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs"
                        type="button"
                        aria-label={`Actions for ${t.name}`}
                        className="relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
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
                        variant="destructive"
                        onClick={() =>
                          openModal('revoke-token', {
                            tokenId: t.id,
                            tokenName: t.name,
                          })
                        }
                        className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer rounded-md outline-none"
                      >
                        <Trash2 className="size-3.5 shrink-0" strokeWidth={1.5} />
                        <span>Revoke token</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
